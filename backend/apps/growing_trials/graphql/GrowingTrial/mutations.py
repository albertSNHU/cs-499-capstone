# Expose growing trial writes through the GraphQL boundary.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import datetime
import logging

import strawberry
from django.core.exceptions import ValidationError
from graphql import GraphQLError

from apps.containers.models import Container
from apps.growing_trials.graphql.GrowingTrial.types import (
    GrowingTrialStartMethod,
    GrowingTrialType,
)
from apps.growing_trials.models import GrowingTrial
from apps.growing_trials.conditions import UNSET
from apps.growing_trials.services import (
    GrowingTrialTransitionError,
    abandon_growing_trial,
    complete_growing_trial,
    start_growing_trial,
    update_growing_trial_result,
    update_growing_trial_conditions,
)
from apps.plants.models import Plant

PLANT_NOT_FOUND_MESSAGE = 'Plant not found'
CONTAINER_NOT_FOUND_MESSAGE = 'Container not found'
logger = logging.getLogger(__name__)


# Translate expected lifecycle failures into GraphQL errors and log unexpected failures without
# exposing their details.
def _run_lifecycle_mutation(operation, action: str, trial_id: strawberry.ID, **values):
    try:
        return operation(trial_id=trial_id, **values)
    except GrowingTrialTransitionError as exc:
        raise GraphQLError(str(exc), extensions={'code': exc.code}) from exc
    except (ValidationError, ValueError) as exc:
        message = '; '.join(exc.messages) if isinstance(exc, ValidationError) else str(exc)
        raise GraphQLError(message, extensions={'code': 'INVALID_TRIAL_VALUES'}) from exc
    except Exception as exc:
        logger.exception('Unexpected error while %s Growing Trial %s', action, trial_id)
        raise GraphQLError(
            'Internal server error.',
            extensions={'code': 'INTERNAL_ERROR'},
        ) from exc


# Resolve the selected plant or raise the same not-found error for missing and malformed IDs.
# Restrict records to the signed-in account.
def _get_plant(plant_id: strawberry.ID, actor) -> Plant:

    # Resolve related IDs inside the actor's scope so foreign records cannot
    # be attached or distinguished from records that do not exist.
    try:
        return Plant.objects.filter(owner=actor).get(pk=plant_id)
    except (Plant.DoesNotExist, TypeError, ValueError, ValidationError) as exc:
        raise ValueError(PLANT_NOT_FOUND_MESSAGE) from exc


# Resolve the selected container or raise the same not-found error for missing and malformed IDs.
# Restrict records to the signed-in account.
def _get_container(container_id: strawberry.ID, actor) -> Container:
    try:
        return Container.objects.filter(owner=actor).get(pk=container_id)
    except (Container.DoesNotExist, TypeError, ValueError, ValidationError) as exc:
        raise ValueError(CONTAINER_NOT_FOUND_MESSAGE) from exc


@strawberry.type
class GrowingTrialMutations:

    # Create a planned trial from the selected plant and container without starting it.
    @strawberry.mutation
    def create_growing_trial(
        self, info: Info,
        plant_id: strawberry.ID,
        container_id: strawberry.ID,
        sunlight: str | None = None,
        soil: str | None = None,
        growing_zone: int | None = None,
    ) -> GrowingTrialType:
        try:
            return GrowingTrial.objects.create_planned(
                actor=actor_from_info(info),
                plant=_get_plant(plant_id, actor_from_info(info)),
                container=_get_container(container_id, actor_from_info(info)),
                sunlight=sunlight, soil=soil, growing_zone=growing_zone,
            )
        except (ValidationError, ValueError) as exc:
            message = '; '.join(exc.messages) if isinstance(exc, ValidationError) else str(exc)
            raise GraphQLError(message, extensions={'code': 'INVALID_TRIAL_VALUES'}) from exc

    # Update supplied growing conditions; omitted fields stay unchanged and explicit null values
    # clear them.
    @strawberry.mutation
    def update_growing_trial_conditions(
        self, info: Info,
        id: strawberry.ID,
        sunlight: str | None = strawberry.UNSET,
        soil: str | None = strawberry.UNSET,
        growing_zone: int | None = strawberry.UNSET,
    ) -> GrowingTrialType:
        return _run_lifecycle_mutation(
            update_growing_trial_conditions, 'updating conditions for', id, actor=actor_from_info(info),
            **{key: value for key, value in dict(
                sunlight=sunlight, soil=soil, growing_zone=growing_zone,
            ).items() if value is not strawberry.UNSET},
        )

    # Start a planned trial with its local date and method, rejecting unavailable containers and
    # invalid lifecycle states.
    @strawberry.mutation
    def start_growing_trial(
        self, info: Info,
        id: strawberry.ID,
        start_date: datetime.date,
        start_method: GrowingTrialStartMethod,
        time_zone: str,
    ) -> GrowingTrialType:
        return _run_lifecycle_mutation(
            start_growing_trial,
            'starting',
            id,
            actor=actor_from_info(info),
            start_date=start_date,
            start_method=start_method.value,
            time_zone=time_zone,
        )

    # Complete an active trial after validating its end date and result summary.
    @strawberry.mutation
    def complete_growing_trial(
        self, info: Info,
        id: strawberry.ID,
        end_date: datetime.date,
        result_summary: str | None,
        time_zone: str,
        outcome_rating: int | None = None,
    ) -> GrowingTrialType:
        return _run_lifecycle_mutation(
            complete_growing_trial,
            'completing',
            id,
            actor=actor_from_info(info),
            end_date=end_date,
            result_summary=result_summary,
            time_zone=time_zone,
            outcome_rating=outcome_rating,
        )

    # End a planned or active trial as abandoned after validating its end date and summary.
    @strawberry.mutation
    def abandon_growing_trial(
        self, info: Info,
        id: strawberry.ID,
        end_date: datetime.date,
        result_summary: str | None,
        time_zone: str,
    ) -> GrowingTrialType:
        return _run_lifecycle_mutation(
            abandon_growing_trial,
            'abandoning',
            id,
            actor=actor_from_info(info),
            end_date=end_date,
            result_summary=result_summary,
            time_zone=time_zone,
        )

    # Edit the end date and summary of a terminal trial without changing its lifecycle status.
    @strawberry.mutation
    def update_growing_trial_result(
        self, info: Info,
        id: strawberry.ID,
        end_date: datetime.date,
        result_summary: str | None,
        time_zone: str,
        outcome_rating: int | None = strawberry.UNSET,
    ) -> GrowingTrialType:
        return _run_lifecycle_mutation(
            update_growing_trial_result,
            'updating result for',
            id,
            actor=actor_from_info(info),
            end_date=end_date,
            result_summary=result_summary,
            time_zone=time_zone,
            outcome_rating=UNSET if outcome_rating is strawberry.UNSET else outcome_rating,
        )
