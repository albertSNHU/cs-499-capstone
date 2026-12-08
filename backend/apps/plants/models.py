# Define persisted plant records and their model-level validation and database constraints.

from django.core.exceptions import ValidationError
from django.db import models
from django.conf import settings
from apps.accounts.ownership import validate_root_owner

# Limit the normalized plant name to this many characters.
PLANT_NAME_MAX_LENGTH = 255

# Limit normalized care notes to this many characters.
PLANT_CARE_NOTES_MAX_LENGTH = 5000

PLANT_NAME_REQUIRED_MESSAGE = 'Plant name is required'
PLANT_NAME_MAX_LENGTH_MESSAGE = (
    f'Plant name must be {PLANT_NAME_MAX_LENGTH} characters or fewer'
)
PLANT_CARE_NOTES_MAX_LENGTH_MESSAGE = (
    f'Plant care notes must be {PLANT_CARE_NOTES_MAX_LENGTH} characters or fewer'
)


# Store a catalog plant and care notes, normalizing and validating text on ordinary saves.
class Plant(models.Model):

    # Protect accounts from deletion while private root records still exist.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    name = models.CharField(max_length=PLANT_NAME_MAX_LENGTH)
    care_notes = models.TextField(blank=True, max_length=PLANT_CARE_NOTES_MAX_LENGTH)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Trim the plant name and care notes before validating or saving them.
    def _normalize_fields(self):
        self.name = self.name.strip()
        self.care_notes = self.care_notes.strip()

    # Normalize plant text and reject blank or oversized fields and ownership transfers.
    def clean(self):
        super().clean()
        validate_root_owner(self)

        self._normalize_fields()

        errors = {}

        if not self.name:
            errors['name'] = PLANT_NAME_REQUIRED_MESSAGE
        elif len(self.name) > PLANT_NAME_MAX_LENGTH:
            errors['name'] = PLANT_NAME_MAX_LENGTH_MESSAGE

        if len(self.care_notes) > PLANT_CARE_NOTES_MAX_LENGTH:
            errors['care_notes'] = PLANT_CARE_NOTES_MAX_LENGTH_MESSAGE

        if errors:
            raise ValidationError(errors)

    # Normalize and validate the plant before saving, including normalized text fields in partial
    # updates.
    def save(self, *args, **kwargs):
        self._normalize_fields()
        self.full_clean()

        update_fields = kwargs.get('update_fields')
        if update_fields is not None:
            kwargs['update_fields'] = set(update_fields) | {'name', 'care_notes'}

        return super().save(*args, **kwargs)

    # Return the display name used when this record appears in text.
    def __str__(self):
        return self.name
