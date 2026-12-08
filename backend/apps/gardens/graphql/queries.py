# Expose the signed-in account's saved garden through GraphQL.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry

from apps.gardens.graphql.types import GardenType
from apps.gardens.models import Garden


@strawberry.type
class GardenQueries:

    # Return the account's garden with its plants prefetched, or None before the first save.
    @strawberry.field
    def garden(self, info: Info) -> GardenType | None:
        return Garden.objects.filter(owner=actor_from_info(info)).prefetch_related('placements__plant').first()
