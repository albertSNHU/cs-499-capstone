# Define persisted container records and their model-level validation and database constraints.

from django.db import models
from django.conf import settings
from apps.accounts.ownership import validate_root_owner

# Limit container names to this many characters in the database field.
CONTAINER_NAME_MAX_LENGTH = 255


# Store a named growing location and its creation and modification timestamps.
class Container(models.Model):

    # Keep required ownership on the root and block deletion of its account.
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    name = models.CharField(max_length=CONTAINER_NAME_MAX_LENGTH)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Return the display name used when this record appears in text.
    def __str__(self):
        return self.name

    # Validate the container without allowing an existing owner to change.
    def clean(self):
        super().clean()
        validate_root_owner(self)

    # Run field and ownership validation before saving the container.
    def save(self, *args, **kwargs):
        self.full_clean()
        return super().save(*args, **kwargs)
