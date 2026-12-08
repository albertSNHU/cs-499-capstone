# Expose garden writes through the GraphQL boundary.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry

from apps.gardens.graphql.types import GardenInput, GardenType
from apps.gardens.services import PlacementData, save_garden


@strawberry.type
class GardenMutations:

    # Convert the submitted layout into placement values and delegate its atomic replacement to
    # the garden service.
    @strawberry.mutation
    def save_garden(self, info: Info, input: GardenInput) -> GardenType:
        return save_garden(
            actor=actor_from_info(info),
            name=input.name,
            width_cells=input.width_cells,
            height_cells=input.height_cells,
            placements=[PlacementData(id=p.id, plant_id=p.plant_id, x=p.x, y=p.y, client_id=p.client_id) for p in input.placements],
        )
