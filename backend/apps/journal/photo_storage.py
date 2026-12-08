"""Keep metadata URLs private and share file cleanup across storage backends."""

import logging

from django.core.files.storage import storages

logger = logging.getLogger(__name__)


def get_photo_storage():
    return storages['default']


# Build the application delivery URL; the delivery view authorizes the requested photo before
# accessing storage.
def photo_url(photo_id, variant: str) -> str:

    # Never expose a raw storage URL in cached metadata or GraphQL responses.
    return f'/api/photos/{photo_id}/{variant}/'


# Delete the saved photo files. With raise_errors=False, keep trying after a failure.
def delete_photo_objects(object_keys: list[str], *, raise_errors: bool) -> bool:
    storage = get_photo_storage()
    deleted = True
    for object_key in object_keys:
        if not object_key:
            continue
        try:
            storage.delete(object_key)
        except Exception:
            deleted = False
            logger.exception('Failed to delete journal photo object %s', object_key)
            if raise_errors:
                raise
    return deleted
