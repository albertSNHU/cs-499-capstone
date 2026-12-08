"""Change an account's trial lifecycle while preserving dates and container use."""

from apps.accounts.access import require_actor
from datetime import date
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from apps.containers.models import Container
from apps.growing_trials.models import (
    GrowingTrial,
    GrowingTrialStartMethod,
    GrowingTrialStatus,
)
from apps.time_zones import InvalidBrowserTimeZone, parse_browser_time_zone
from .conditions import UNSET, validate_conditions, validate_rating

# The API and browser use these codes to decide how to handle a failed change.
GROWING_TRIAL_NOT_FOUND = 'GROWING_TRIAL_NOT_FOUND'
GROWING_TRIAL_NOT_PLANNED = 'GROWING_TRIAL_NOT_PLANNED'
GROWING_TRIAL_NOT_ACTIVE = 'GROWING_TRIAL_NOT_ACTIVE'
GROWING_TRIAL_NOT_ENDABLE = 'GROWING_TRIAL_NOT_ENDABLE'
GROWING_TRIAL_NOT_TERMINAL = 'GROWING_TRIAL_NOT_TERMINAL'
START_DATE_IN_FUTURE = 'START_DATE_IN_FUTURE'
END_DATE_IN_FUTURE = 'END_DATE_IN_FUTURE'
END_DATE_BEFORE_START = 'END_DATE_BEFORE_START'
INVALID_RESULT_SUMMARY = 'INVALID_RESULT_SUMMARY'
CONTAINER_OCCUPIED = 'CONTAINER_OCCUPIED'
INVALID_TIME_ZONE = 'INVALID_TIME_ZONE'
END_DATE_BEFORE_LATEST_JOURNAL_EVENT = 'END_DATE_BEFORE_LATEST_JOURNAL_EVENT'

# Match this database constraint name when translating concurrent active-container conflicts.
ACTIVE_CONTAINER_CONSTRAINT = 'one_active_growing_trial_per_container'


# Give the API an error code and a message it can show to the gardener.
class GrowingTrialTransitionError(Exception):
    def __init__(self, code: str, message: str):
        self.code = code
        super().__init__(message)


def _error(code: str, message: str) -> GrowingTrialTransitionError:
    return GrowingTrialTransitionError(code, message)


# Recognize the active-container uniqueness failure from PostgreSQL diagnostics or SQLite error
# text.
def _is_active_container_violation(error: IntegrityError) -> bool:
    cause = error.__cause__
    if getattr(getattr(cause, 'diag', None), 'constraint_name', None) == (
        ACTIVE_CONTAINER_CONSTRAINT
    ):
        return True

    return connection.vendor == 'sqlite' and (
        'UNIQUE constraint failed: growing_trials_growingtrial.container_id'
        in str(error)
    )


# Resolve the browser zone and translate invalid values into the service's stable time-zone error.
def _browser_time_zone(time_zone: str) -> ZoneInfo:
    try:
        return parse_browser_time_zone(time_zone)
    except InvalidBrowserTimeZone as exc:
        raise _error(
            INVALID_TIME_ZONE,
            'Browser time zone is invalid; refresh and try again.',
        ) from exc


# Trim a text summary, treat None as empty, and reject nontext or more than 5,000 characters.
def _normalized_result_summary(result_summary: str | None) -> str:
    if result_summary is None:
        return ''
    if not isinstance(result_summary, str):
        raise _error(
            INVALID_RESULT_SUMMARY,
            'Result summary must be text.',
        )

    normalized = result_summary.strip()
    if len(normalized) > 5000:
        raise _error(
            INVALID_RESULT_SUMMARY,
            'Result summary cannot exceed 5,000 characters.',
        )
    return normalized


# Find this gardener's trial and lock it and its container while the change is saved.
def _locked_trial(trial_id: object, actor) -> GrowingTrial:
    try:

        # Use the same trial-then-container order in every lifecycle operation
        # to avoid competing operations taking these locks in opposite orders.
        # Scoping first also makes foreign and missing IDs indistinguishable.
        trial = GrowingTrial.objects.for_actor(actor).select_for_update().get(pk=trial_id)
    except (
        GrowingTrial.DoesNotExist,
        TypeError,
        ValueError,
        ValidationError,
    ) as exc:
        raise _error(
            GROWING_TRIAL_NOT_FOUND,
            'Growing Trial not found.',
        ) from exc

    Container.objects.select_for_update().get(pk=trial.container_id)
    return trial


# Reject dates after the browser's today or before the trial start or latest journal entry.
# Equality with either earlier boundary is allowed.
def _validate_end_date(
    trial: GrowingTrial,
    end_date: date,
    browser_time_zone: ZoneInfo,
) -> None:
    if end_date > timezone.now().astimezone(browser_time_zone).date():
        raise _error(END_DATE_IN_FUTURE, 'End date cannot be in the future.')
    if trial.start_date is not None and end_date < trial.start_date:
        raise _error(
            END_DATE_BEFORE_START,
            'End date cannot be before the start date.',
        )
    latest_event_date = (
        trial.journal_events.order_by('-event_date')
        .values_list('event_date', flat=True)
        .first()
    )
    if latest_event_date is not None and end_date < latest_event_date:
        raise _error(
            END_DATE_BEFORE_LATEST_JOURNAL_EVENT,
            'End date cannot be before the latest Journal Event.',
        )


# Start a planned trial for this gardener, as long as its container is still free.
def start_growing_trial(
    *, actor,
    trial_id: object,
    start_date: date,
    start_method: str,
    time_zone: str,
) -> GrowingTrial:
    require_actor(actor)
    try:
        parsed_start_method = GrowingTrialStartMethod(start_method)
    except (TypeError, ValueError) as exc:
        raise ValueError('Unsupported Growing Trial start method') from exc

    browser_time_zone = _browser_time_zone(time_zone)

    if start_date > timezone.now().astimezone(browser_time_zone).date():
        raise _error(START_DATE_IN_FUTURE, 'Start date cannot be in the future.')

    try:
        with transaction.atomic():
            trial = _locked_trial(trial_id, actor)

            if trial.status != GrowingTrialStatus.PLANNED:
                raise _error(
                    GROWING_TRIAL_NOT_PLANNED,
                    'Only planned Growing Trials can be started.',
                )

            if (
                GrowingTrial.objects.for_actor(actor).filter(
                    container_id=trial.container_id,
                    status=GrowingTrialStatus.ACTIVE,
                )
                .exclude(pk=trial.pk)
                .exists()
            ):
                raise _error(
                    CONTAINER_OCCUPIED,
                    'This Container already has an active Growing Trial.',
                )

            trial.status = GrowingTrialStatus.ACTIVE
            trial.start_date = start_date
            trial.start_method = parsed_start_method
            trial.save(
                update_fields=['status', 'start_date', 'start_method', 'updated_at']
            )

    # The database constraint is the final guard against competing starts.
    except IntegrityError as exc:
        if _is_active_container_violation(exc):
            raise _error(
                CONTAINER_OCCUPIED,
                'This Container already has an active Growing Trial.',
            ) from exc
        raise

    trial.refresh_from_db()
    return trial


# Finish an active trial for this gardener and save its end date and optional rating.
def complete_growing_trial(
    *, actor,
    trial_id: object,
    end_date: date,
    result_summary: str | None,
    time_zone: str,
    outcome_rating=None,
) -> GrowingTrial:
    return _end_growing_trial(
        actor=actor,
        trial_id=trial_id,
        end_date=end_date,
        result_summary=result_summary,
        time_zone=time_zone,
        target_status=GrowingTrialStatus.COMPLETED,
        outcome_rating=outcome_rating,
        allowed_statuses=[GrowingTrialStatus.ACTIVE],
        invalid_state_code=GROWING_TRIAL_NOT_ACTIVE,
        invalid_state_message='Only active Growing Trials can be completed.',
    )


# Let this gardener stop a planned or active trial without giving it a rating.
def abandon_growing_trial(
    *, actor,
    trial_id: object,
    end_date: date,
    result_summary: str | None,
    time_zone: str,
) -> GrowingTrial:
    return _end_growing_trial(
        actor=actor,
        trial_id=trial_id,
        end_date=end_date,
        result_summary=result_summary,
        time_zone=time_zone,
        target_status=GrowingTrialStatus.ABANDONED,
        allowed_statuses=[GrowingTrialStatus.PLANNED, GrowingTrialStatus.ACTIVE],
        invalid_state_code=GROWING_TRIAL_NOT_ENDABLE,
        invalid_state_message='Only planned or active Growing Trials can be abandoned.',
    )


# Check the end date and results, then save them together with the trial's new status.
def _end_growing_trial(
    *, actor,
    trial_id: object,
    end_date: date,
    result_summary: str | None,
    time_zone: str,
    target_status: GrowingTrialStatus,
    allowed_statuses: list[GrowingTrialStatus],
    invalid_state_code: str,
    invalid_state_message: str,
    outcome_rating=None,
) -> GrowingTrial:
    require_actor(actor)
    browser_time_zone = _browser_time_zone(time_zone)
    normalized_summary = _normalized_result_summary(result_summary)
    validate_rating(outcome_rating, target_status)

    with transaction.atomic():
        trial = _locked_trial(trial_id, actor)
        if trial.status not in allowed_statuses:
            raise _error(invalid_state_code, invalid_state_message)

        _validate_end_date(trial, end_date, browser_time_zone)
        trial.status = target_status
        trial.end_date = end_date
        trial.result_summary = normalized_summary
        trial.outcome_rating = outcome_rating
        trial.save(update_fields=['status', 'end_date', 'result_summary', 'outcome_rating', 'updated_at'])

    trial.refresh_from_db()
    return trial


# Edit the results of this gardener's completed or abandoned trial.
# Leave the saved rating alone when no replacement is supplied.
def update_growing_trial_result(
    *, actor,
    trial_id: object,
    end_date: date,
    result_summary: str | None,
    time_zone: str,
    outcome_rating=UNSET,
) -> GrowingTrial:
    require_actor(actor)
    browser_time_zone = _browser_time_zone(time_zone)
    normalized_summary = _normalized_result_summary(result_summary)

    with transaction.atomic():
        trial = _locked_trial(trial_id, actor)
        if trial.status not in [
            GrowingTrialStatus.COMPLETED,
            GrowingTrialStatus.ABANDONED,
        ]:
            raise _error(
                GROWING_TRIAL_NOT_TERMINAL,
                'Only completed or abandoned Growing Trials can be edited.',
            )

        _validate_end_date(trial, end_date, browser_time_zone)
        if outcome_rating is not UNSET:
            validate_rating(outcome_rating, trial.status)
            trial.outcome_rating = outcome_rating
        trial.end_date = end_date
        trial.result_summary = normalized_summary
        trial.save(update_fields=['end_date', 'result_summary', 'outcome_rating', 'updated_at'])

    trial.refresh_from_db()
    return trial


# Change only the conditions this gardener supplied; None clears a saved value.
def update_growing_trial_conditions(*, actor, trial_id, sunlight=UNSET, soil=UNSET, growing_zone=UNSET):
    require_actor(actor)
    with transaction.atomic():
        trial = _locked_trial(trial_id, actor)
        for field, value in (('sunlight', sunlight), ('soil', soil), ('growing_zone', growing_zone)):
            if value is not UNSET:
                setattr(trial, field, value)
        validate_conditions(trial.sunlight, trial.soil, trial.growing_zone)
        trial.save(update_fields=['sunlight', 'soil', 'growing_zone', 'updated_at'])
    trial.refresh_from_db()
    return trial
