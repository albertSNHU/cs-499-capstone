# Define persisted journal records and their model-level validation and database constraints.

from django.core.exceptions import ValidationError
from django.db import models

from apps.growing_trials.models import GrowingTrial
from apps.accounts.access import require_actor


class JournalEventQuerySet(models.QuerySet):
    """Scope journal entries through their parent trial's account."""

    # Limit entries by trial owner while allowing callers to add write locks.
    def for_actor(self, actor):
        return self.filter(growing_trial__owner=require_actor(actor))


class JournalPhotoQuerySet(models.QuerySet):
    """Scope photos through their journal entry and trial instead of a second owner."""

    # Photos use the same trial ownership path as their journal event.
    def for_actor(self, actor):
        return self.filter(journal_event__growing_trial__owner=require_actor(actor))

# Limit a trimmed journal note to this many characters.
JOURNAL_NOTE_MAX_LENGTH = 5000
INVALID_JOURNAL_NOTE_MESSAGE = 'Note is required and cannot exceed 5,000 characters.'


# Define the supported observation categories shared by model validation and the API.
class JournalEventEventType(models.TextChoices):
    PLANTED = 'planted', 'Planted'
    WATERED = 'watered', 'Watered'
    GERMINATED = 'germinated', 'Germinated'
    FERTILIZED = 'fertilized', 'Fertilized'
    PRUNED = 'pruned', 'Pruned'
    HARVESTED = 'harvested', 'Harvested'
    PROBLEM_NOTICED = 'problem_noticed', 'Problem noticed'
    PHOTO_TAKEN = 'photo_taken', 'Photo taken'
    GENERAL_OBSERVATION = 'general_observation', 'General observation'


# Store a dated, categorized observation with a required trimmed note for one trial.
class JournalEvent(models.Model):
    objects = JournalEventQuerySet.as_manager()

    # Journals and photos inherit their account through the trial, not a second owner.
    growing_trial = models.ForeignKey(
        GrowingTrial,
        on_delete=models.CASCADE,
        related_name='journal_events',
    )
    event_type = models.CharField(max_length=20, choices=JournalEventEventType)
    event_date = models.DateField()
    note = models.TextField(max_length=JOURNAL_NOTE_MAX_LENGTH)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Constrain event categories and index the trial's newest-first timeline.
    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(event_type__in=JournalEventEventType.values),
                name='journal_event_valid_event_type',
            ),
        ]
        indexes = [
            models.Index(
                fields=['growing_trial', '-event_date', '-created_at', '-id'],
                name='journal_event_timeline_idx',
            ),
        ]

    # Trim the required journal note and reject nontext, empty, or oversized values.
    def clean(self):
        super().clean()
        if not isinstance(self.note, str):
            raise ValidationError({'note': INVALID_JOURNAL_NOTE_MESSAGE})
        self.note = self.note.strip()
        if not self.note or len(self.note) > JOURNAL_NOTE_MAX_LENGTH:
            raise ValidationError({'note': INVALID_JOURNAL_NOTE_MESSAGE})

    # Validate the event through its custom note checks before writing the row.
    def save(self, *args, **kwargs):

        # JournalEvent.clean() owns note coercion, normalization, and validation.
        self.full_clean(exclude={'note'})
        return super().save(*args, **kwargs)


# Store image metadata and object keys for an event, with unique upload IDs and positions per
# event.
class JournalPhoto(models.Model):
    objects = JournalPhotoQuerySet.as_manager()
    journal_event = models.ForeignKey(
        JournalEvent,
        on_delete=models.CASCADE,
        related_name='photos',
    )
    full_object_key = models.CharField(max_length=500)
    thumbnail_object_key = models.CharField(max_length=500)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=20)
    file_size = models.PositiveBigIntegerField()
    original_upload_size = models.PositiveBigIntegerField()
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    position = models.PositiveIntegerField()
    client_upload_id = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Order photos by position and prevent duplicate positions or upload IDs within an event.
    class Meta:
        ordering = ['position', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['journal_event', 'client_upload_id'],
                name='journal_photo_event_client_upload_unique',
            ),
            models.UniqueConstraint(
                fields=['journal_event', 'position'],
                name='journal_photo_event_position_unique',
            ),
            models.CheckConstraint(
                condition=models.Q(position__gte=0),
                name='journal_photo_position_nonnegative',
            ),
        ]
