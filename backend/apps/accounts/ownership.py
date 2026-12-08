"""Shared ownership invariants for supported model writes."""

from django.core.exceptions import ValidationError


# Don't let a save move an existing record to another account.
def validate_root_owner(instance):

    # Queryset updates and bulk writes skip this check. Supported write paths
    # must validate ownership themselves before using those operations.
    if instance.pk:
        previous = type(instance).objects.filter(pk=instance.pk).values_list('owner_id', flat=True).first()
        if previous is not None and previous != instance.owner_id:
            raise ValidationError('Record ownership cannot be changed.')


# Check that all the linked records belong to the same gardener.
def validate_related_owner(owner_id, *records):

    # Foreign keys enforce existence, not matching owners across tables.
    if not owner_id or any(record.owner_id != owner_id for record in records):
        raise ValidationError('Related records must belong to the same account.')
