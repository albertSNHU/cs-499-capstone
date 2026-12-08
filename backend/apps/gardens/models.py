# Define persisted garden records and their model-level validation and database constraints.

import uuid

from django.db import models
from django.conf import settings
from apps.accounts.ownership import validate_root_owner, validate_related_owner


class Garden(models.Model):
    """Each account may save one garden; placements inherit its ownership."""

    # OneToOne enforces the account limit in the database, including races.
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    name = models.CharField(max_length=255)
    width_cells = models.PositiveSmallIntegerField()
    height_cells = models.PositiveSmallIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Require garden width and height to stay within 1 through 20 cells.
    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(width_cells__gte=1, width_cells__lte=20),
                name='garden_valid_width',
            ),
            models.CheckConstraint(
                condition=models.Q(height_cells__gte=1, height_cells__lte=20),
                name='garden_valid_height',
            ),
        ]


    # Reject ownership transfers when validating an existing garden.
    def clean(self):
        super().clean()
        validate_root_owner(self)

    # Validate garden fields, ownership, and constraints before writing.
    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)


class GardenPlacement(models.Model):
    """Stores one plant in one garden cell with a lasting ID."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    garden = models.ForeignKey(Garden, on_delete=models.CASCADE, related_name='placements')
    plant = models.ForeignKey('plants.Plant', on_delete=models.PROTECT)
    x = models.PositiveSmallIntegerField()
    y = models.PositiveSmallIntegerField()

    # Check that the placement's plant belongs to its garden's account.
    def clean(self):
        super().clean()

        # Ownership comes from the garden, so its plant must share that owner.
        if self.garden_id and self.plant_id:
            validate_related_owner(self.garden.owner_id, self.plant)

    # Validate the placement's fields and ownership relationship before writing.
    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)

    # Order placements by row and column and enforce one nonnegative cell per garden.
    class Meta:
        ordering = ['y', 'x']
        constraints = [
            models.UniqueConstraint(fields=['garden', 'x', 'y'], name='garden_unique_cell'),
            models.CheckConstraint(condition=models.Q(x__gte=0, y__gte=0), name='garden_nonnegative_cell'),
        ]
