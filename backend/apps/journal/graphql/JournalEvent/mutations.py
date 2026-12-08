# Expose journal writes through the GraphQL boundary.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import datetime
import logging

import strawberry
from graphql import GraphQLError

from apps.journal.graphql.JournalEvent.types import (
    JournalEventEventType,
    JournalEventType,
)
from apps.journal.photo_services import JournalPhotoError, delete_journal_photo
from apps.journal.services import (
    JournalEventError,
    create_journal_event,
    delete_journal_event,
    update_journal_event,
)

logger = logging.getLogger(__name__)


# Run a journal write and translate domain errors while masking unexpected failures.
def _run_journal_mutation(operation, action: str, record_id: strawberry.ID, **values):
    try:
        return operation(**values)
    except JournalEventError as exc:
        raise GraphQLError(str(exc), extensions={'code': exc.code}) from exc
    except Exception as exc:
        logger.exception(
            'Unexpected error while %s Journal Event %s', action, record_id
        )
        raise GraphQLError(
            'Internal server error.',
            extensions={'code': 'INTERNAL_ERROR'},
        ) from exc


@strawberry.type
class JournalEventMutations:

    # Delete an active-trial photo through the storage-aware service and expose stable failures to
    # the caller.
    @strawberry.mutation
    def delete_journal_photo(self, info: Info, id: strawberry.ID) -> bool:
        actor = actor_from_info(info)
        try:
            return delete_journal_photo(actor=actor, photo_id=id)
        except JournalPhotoError as exc:
            raise GraphQLError(str(exc), extensions={'code': exc.code}) from exc
        except Exception as exc:
            logger.exception('Unexpected error while deleting Journal Photo %s', id)
            raise GraphQLError(
                'Internal server error.', extensions={'code': 'INTERNAL_ERROR'}
            ) from exc

    # Add a dated observation to an active trial after validating its note and browser-local date.
    @strawberry.mutation
    def create_journal_event(
        self, info: Info,
        growing_trial_id: strawberry.ID,
        event_type: JournalEventEventType,
        event_date: datetime.date,
        note: str,
        time_zone: str,
    ) -> JournalEventType:
        return _run_journal_mutation(
            create_journal_event,
            'creating for',
            growing_trial_id,
            trial_id=growing_trial_id,
            actor=actor_from_info(info),
            event_type=event_type,
            event_date=event_date,
            note=note,
            time_zone=time_zone,
        )

    # Replace an active trial's journal entry fields after validating the new date and note.
    @strawberry.mutation
    def update_journal_event(
        self, info: Info,
        id: strawberry.ID,
        event_type: JournalEventEventType,
        event_date: datetime.date,
        note: str,
        time_zone: str,
    ) -> JournalEventType:
        return _run_journal_mutation(
            update_journal_event,
            'updating',
            id,
            event_id=id,
            actor=actor_from_info(info),
            event_type=event_type,
            event_date=event_date,
            note=note,
            time_zone=time_zone,
        )

    # Delete an entry from an active trial and return its former ID.
    @strawberry.mutation
    def delete_journal_event(self, info: Info, id: strawberry.ID) -> strawberry.ID:
        return _run_journal_mutation(
            delete_journal_event,
            'deleting',
            id,
            event_id=id,
            actor=actor_from_info(info),
        )
