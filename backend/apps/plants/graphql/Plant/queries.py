# Expose plant reads and their pagination or input validation through GraphQL.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry

from apps.plants.graphql.Plant.types import PlantType
from apps.plants.models import Plant

# Use this many plants when the caller omits a page limit.
DEFAULT_PLANTS_QUERY_LIMIT = 20

# Reject plant pages above this per-request record limit.
MAX_PLANTS_QUERY_LIMIT = 50


# Carry a plant catalog page with forward and backward navigation indicators.
@strawberry.type
class PlantPage:
    items: list[PlantType]
    has_next_page: bool
    has_previous_page: bool


@strawberry.type
class PlantQueries:

    # Return an ID-ordered offset page with next/previous indicators. Reject limits outside 1
    # through 50 and negative offsets. Restrict records to the signed-in account.
    @strawberry.field
    def plants(
        self, info: Info,
        limit: int = DEFAULT_PLANTS_QUERY_LIMIT,
        offset: int = 0,
    ) -> PlantPage:
        if limit < 1 or limit > MAX_PLANTS_QUERY_LIMIT:
            raise ValueError(
                f'Plant query limit must be between 1 and {MAX_PLANTS_QUERY_LIMIT}'
            )

        if offset < 0:
            raise ValueError('Plant query offset must be 0 or greater')

        rows = list(Plant.objects.filter(owner=actor_from_info(info)).order_by('id')[offset : offset + limit + 1])

        return PlantPage(
            items=rows[:limit],
            has_next_page=len(rows) > limit,
            has_previous_page=offset > 0,
        )
