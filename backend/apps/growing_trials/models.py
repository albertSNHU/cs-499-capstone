# Define persisted growing trial records and their model-level validation and database
# constraints.

from django.db import models
from django.conf import settings
from apps.accounts.access import require_actor
from apps.accounts.ownership import validate_root_owner, validate_related_owner
from django.core.exceptions import ValidationError

from .conditions import SUNLIGHT_CHOICES, SOIL_CHOICES, validate_conditions, validate_rating

from apps.containers.models import Container
from apps.plants.models import Plant


# Define the stored planned, active, completed, and abandoned lifecycle values.
class GrowingTrialStatus(models.TextChoices):
    PLANNED = 'planned', 'Planned'
    ACTIVE = 'active', 'Active'
    COMPLETED = 'completed', 'Completed'
    ABANDONED = 'abandoned', 'Abandoned'


# Distinguish starting from seed from starting with a seedling or transplant.
class GrowingTrialStartMethod(models.TextChoices):
    SEED = 'seed', 'Seed'
    SEEDLING_TRANSPLANT = 'seedling_transplant', 'Seedling/transplant'


class GrowingTrialQuerySet(models.QuerySet):
    """Keep account-scoped trial queries reusable across reads and services."""

    # Limit trials to the authenticated account without granting staff a bypass.
    def for_actor(self, actor):
        return self.filter(owner=require_actor(actor))


# Provide the explicit planned-trial creation path alongside ordinary model queries.
class GrowingTrialManager(models.Manager.from_queryset(GrowingTrialQuerySet)):

    # Create a planned trial whose plant and container share the actor's owner.
    def create_planned(
        self, plant: Plant, container: Container, *, actor,
        sunlight=None, soil=None, growing_zone=None,
    ):
        trial = self.model(
            owner=require_actor(actor),
            plant=plant,
            container=container,
            status=GrowingTrialStatus.PLANNED,
            sunlight=sunlight,
            soil=soil,
            growing_zone=growing_zone,
        )
        trial.save(using=self._db)
        return trial


# Track a plant in a container through its lifecycle, with database constraints on state and
# active container use.
class GrowingTrial(models.Model):

    # The trial is a private root; its journal entries and photos inherit this
    # owner. Plant and container owners must match during model validation.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    plant = models.ForeignKey(
        Plant,
        on_delete=models.PROTECT,
        related_name='growing_trials',
    )
    container = models.ForeignKey(
        Container,
        on_delete=models.PROTECT,
        related_name='growing_trials',
    )
    status = models.CharField(
        max_length=20,
        choices=GrowingTrialStatus,
        default=GrowingTrialStatus.PLANNED,
    )
    start_date = models.DateField(null=True, blank=True)
    start_method = models.CharField(
        max_length=20,
        choices=GrowingTrialStartMethod,
        null=True,
        blank=True,
    )
    end_date = models.DateField(null=True, blank=True)
    result_summary = models.TextField(max_length=5000, blank=True, default='')
    sunlight = models.CharField(max_length=20, choices=SUNLIGHT_CHOICES, null=True, blank=True)
    soil = models.CharField(max_length=20, choices=SOIL_CHOICES, null=True, blank=True)
    growing_zone = models.IntegerField(null=True, blank=True)
    outcome_rating = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    objects = GrowingTrialManager()

    # Enforce lifecycle field combinations and active-container uniqueness at the database
    # boundary.
    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(sunlight__isnull=True) | models.Q(sunlight__in=SUNLIGHT_CHOICES),
                name='growing_trial_valid_sunlight',
            ),
            models.CheckConstraint(
                condition=models.Q(soil__isnull=True) | models.Q(soil__in=SOIL_CHOICES),
                name='growing_trial_valid_soil',
            ),
            models.CheckConstraint(
                condition=models.Q(growing_zone__isnull=True) | models.Q(growing_zone__in=list(range(1, 14))),
                name='growing_trial_valid_zone',
            ),
            models.CheckConstraint(
                condition=models.Q(outcome_rating__isnull=True) | models.Q(outcome_rating__in=list(range(1, 6)), status='completed'),
                name='growing_trial_valid_rating',
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=GrowingTrialStatus.values),
                name='growing_trial_valid_status',
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(start_date__isnull=True, start_method__isnull=True)
                    | models.Q(start_date__isnull=False, start_method__isnull=False)
                ),
                name='growing_trial_start_fields_together',
            ),
            models.CheckConstraint(
                condition=(
                    ~models.Q(status=GrowingTrialStatus.PLANNED)
                    | models.Q(start_date__isnull=True, start_method__isnull=True)
                ),
                name='growing_trial_planned_without_start',
            ),
            models.CheckConstraint(
                condition=(
                    ~models.Q(status=GrowingTrialStatus.ACTIVE)
                    | models.Q(start_date__isnull=False, start_method__isnull=False)
                ),
                name='growing_trial_active_has_start',
            ),
            models.CheckConstraint(
                condition=(
                    ~models.Q(status=GrowingTrialStatus.COMPLETED)
                    | models.Q(start_date__isnull=False, start_method__isnull=False)
                ),
                name='growing_trial_completed_has_start',
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(
                        status__in=[
                            GrowingTrialStatus.COMPLETED,
                            GrowingTrialStatus.ABANDONED,
                        ],
                        end_date__isnull=False,
                    )
                    | models.Q(
                        status__in=[
                            GrowingTrialStatus.PLANNED,
                            GrowingTrialStatus.ACTIVE,
                        ],
                        end_date__isnull=True,
                        result_summary='',
                    )
                ),
                name='growing_trial_terminal_fields_match_status',
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(start_method__isnull=True)
                    | models.Q(start_method__in=GrowingTrialStartMethod.values)
                ),
                name='growing_trial_valid_start_method',
            ),
            models.UniqueConstraint(
                fields=['container'],
                condition=models.Q(status=GrowingTrialStatus.ACTIVE),
                name='one_active_growing_trial_per_container',
            ),
        ]

    # Validate root and related ownership together with growing conditions and completed-trial
    # ratings.
    def clean(self):
        super().clean()
        validate_root_owner(self)
        if self.plant_id and self.container_id:
            validate_related_owner(self.owner_id, self.plant, self.container)
        try:
            validate_conditions(self.sunlight, self.soil, self.growing_zone)
            validate_rating(self.outcome_rating, self.status)
        except ValueError as exc:
            raise ValidationError(str(exc)) from exc

    # Reject fractional, boolean, and out-of-range zone or rating values before Django coerces
    # them.
    def clean_fields(self, exclude=None):

        # Check whole numbers before Django converts field values.
        for field, low, high in [('growing_zone', 1, 13), ('outcome_rating', 1, 5)]:
            value = getattr(self, field)
            if field not in (exclude or ()) and value is not None and (
                type(value) is not int or not low <= value <= high
            ):
                raise ValidationError({field: f'Must be a whole number from {low} through {high}.'})
        super().clean_fields(exclude=exclude)

    # Run model field and constraint validation before saving the trial.
    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)

    # Describe the trial by its plant and container names.
    def __str__(self):
        return f'{self.plant} in {self.container}'
