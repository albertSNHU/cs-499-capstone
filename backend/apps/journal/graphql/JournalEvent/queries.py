# Expose journal reads and their pagination or input validation through GraphQL.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import base64
import binascii
import json
import logging
from datetime import date, datetime

import strawberry
from django.core.exceptions import ValidationError
from django.db.models import Q
from graphql import GraphQLError

from apps.growing_trials.models import GrowingTrial
from apps.journal.graphql.JournalEvent.types import JournalEventPage
from apps.journal.models import JournalEvent

# Use this many observations when the caller omits a page limit.
DEFAULT_JOURNAL_EVENTS_QUERY_LIMIT = 20

# Reject journal pages above this per-request record limit.
MAX_JOURNAL_EVENTS_QUERY_LIMIT = 50

# Version timeline cursors containing event date, creation timestamp, and ID.
JOURNAL_EVENT_CURSOR_PREFIX = 'journal-event:v1:'
INVALID_JOURNAL_EVENT_CURSOR_MESSAGE = 'Invalid Journal Event cursor'
logger = logging.getLogger(__name__)


# Identify expected timeline pagination failures that may be exposed to the caller.
class JournalEventQueryError(ValueError):
    pass


# Encode the event date, creation timestamp, and ID into a versioned base64 timeline cursor.
def _encode_cursor(event: JournalEvent) -> str:
    keys = json.dumps(
        [event.event_date.isoformat(), event.created_at.isoformat(), event.pk],
        separators=(',', ':'),
    )
    value = f'{JOURNAL_EVENT_CURSOR_PREFIX}{keys}'.encode()
    return base64.b64encode(value).decode()


# Validate a versioned timeline cursor and recover its date, timezone-aware timestamp, and
# positive ID.
def _decode_cursor(cursor: str) -> tuple[date, datetime, int]:
    try:
        value = base64.b64decode(cursor, validate=True).decode()
        if not value.startswith(JOURNAL_EVENT_CURSOR_PREFIX):
            raise ValueError
        keys = json.loads(value.removeprefix(JOURNAL_EVENT_CURSOR_PREFIX))
        if not isinstance(keys, list) or len(keys) != 3:
            raise ValueError
        event_date_value, created_at_value, event_id_value = keys
        event_date = date.fromisoformat(event_date_value)
        created_at = datetime.fromisoformat(created_at_value)
        if type(event_id_value) is not int:
            raise ValueError
        event_id = event_id_value
        if (
            event_date.isoformat() != event_date_value
            or created_at.isoformat() != created_at_value
            or created_at.tzinfo is None
            or event_id <= 0
        ):
            raise ValueError
    except (
        binascii.Error,
        json.JSONDecodeError,
        TypeError,
        UnicodeDecodeError,
        ValueError,
    ) as exc:
        raise JournalEventQueryError(INVALID_JOURNAL_EVENT_CURSOR_MESSAGE) from exc
    return event_date, created_at, event_id


# Resolve the timeline's parent trial, reporting malformed or missing IDs as a GraphQL not-found
# error.
def _get_trial(trial_id: object, actor) -> GrowingTrial:
    try:
        return GrowingTrial.objects.for_actor(actor).get(pk=trial_id)
    except (
        GrowingTrial.DoesNotExist,
        TypeError,
        ValueError,
        ValidationError,
    ) as exc:
        raise GraphQLError(
            'Growing Trial not found.',
            extensions={'code': 'GROWING_TRIAL_NOT_FOUND'},
        ) from exc


@strawberry.type
class JournalEventQueries:

    # Read a trial's cursor-paginated timeline while logging and masking unexpected query
    # failures.
    @strawberry.field
    def journal_events(
        self, info: Info,
        growing_trial_id: strawberry.ID,
        limit: int = DEFAULT_JOURNAL_EVENTS_QUERY_LIMIT,
        after: str | None = None,
    ) -> JournalEventPage:
        actor = actor_from_info(info)
        try:
            return _journal_event_page(growing_trial_id, limit, after, actor=actor)
        except (GraphQLError, JournalEventQueryError):
            raise
        except Exception as exc:
            logger.exception(
                'Unexpected error while listing Journal Events for Growing Trial %s',
                growing_trial_id,
            )
            raise GraphQLError(
                'Internal server error.',
                extensions={'code': 'INTERNAL_ERROR'},
            ) from exc


# Return entries newest-first by event date, creation time, and ID with prefetched photos. Fetch
# one extra row to determine whether another page exists.
def _journal_event_page(
    growing_trial_id: object,
    limit: int,
    after: str | None,
    *, actor,
) -> JournalEventPage:
    if limit < 1 or limit > MAX_JOURNAL_EVENTS_QUERY_LIMIT:
        raise JournalEventQueryError(
            'Journal Event query limit must be between 1 and 50'
        )

    # Authorize the parent first; its entries and prefetched photos inherit
    # that account scope rather than trusting a browser-supplied trial ID.
    trial = _get_trial(growing_trial_id, actor)
    queryset = (
        JournalEvent.objects.filter(growing_trial=trial)
        .prefetch_related('photos')
        .order_by('-event_date', '-created_at', '-id')
    )
    if after is not None:
        event_date, created_at, event_id = _decode_cursor(after)
        queryset = queryset.filter(
            Q(event_date__lt=event_date)
            | Q(event_date=event_date, created_at__lt=created_at)
            | Q(
                event_date=event_date,
                created_at=created_at,
                id__lt=event_id,
            )
        )

    rows = list(queryset[: limit + 1])
    items = rows[:limit]
    return JournalEventPage(
        items=items,
        has_next_page=len(rows) > limit,
        end_cursor=_encode_cursor(items[-1]) if items else None,
    )
