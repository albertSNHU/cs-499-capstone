# Expose browser-local weekly care tasks and translate scheduling failures through GraphQL.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import logging

import strawberry
from graphql import GraphQLError

from apps.tasks.graphql.WeeklyTask.types import WeeklyTaskWeek
from apps.tasks.services import WeeklyTaskGenerationError, generate_weekly_tasks

logger = logging.getLogger(__name__)


@strawberry.type
class WeeklyTaskQueries:

    # Generate the browser-local week and translate domain failures into GraphQL errors while
    # masking unexpected exceptions.
    @strawberry.field
    def weekly_tasks(self, info: Info, time_zone: str) -> WeeklyTaskWeek:
        actor = actor_from_info(info)
        try:
            week = generate_weekly_tasks(actor=actor, time_zone=time_zone)
        except WeeklyTaskGenerationError as exc:
            raise GraphQLError(str(exc), extensions={'code': exc.code}) from exc
        except Exception as exc:
            logger.exception('Unexpected error while generating weekly tasks')
            raise GraphQLError(
                'Internal server error.',
                extensions={'code': 'INTERNAL_ERROR'},
            ) from exc
        return WeeklyTaskWeek.from_value(week)
