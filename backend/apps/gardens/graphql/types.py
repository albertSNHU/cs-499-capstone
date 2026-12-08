# Define the garden values exchanged through GraphQL.

from uuid import UUID

import strawberry
import strawberry_django

from apps.gardens.models import Garden, GardenPlacement
from apps.plants.graphql.Plant.types import PlantType


# Expose a saved plant cell with optional correlation for a newly submitted placement.
@strawberry_django.type(GardenPlacement)
class GardenPlacementType:
    id: strawberry.auto
    plant: PlantType
    x: strawberry.auto
    y: strawberry.auto

    # Return temporary browser correlation when this row came from a save.
    @strawberry.field
    def client_id(self) -> str | None:
        return getattr(self, 'client_id', None)


# Expose saved garden dimensions and its placement collection.
@strawberry_django.type(Garden)
class GardenType:
    id: strawberry.auto
    name: strawberry.auto
    width_cells: strawberry.auto
    height_cells: strawberry.auto

    # Return saved placements with correlation IDs, or stored rows for a read.
    @strawberry.field
    def placements(self) -> list[GardenPlacementType]:

        # Saved rows carry response-only client IDs that a fresh database query
        # would lose. Ordinary reads use the garden's related placements.
        if hasattr(self, '_saved_placements'):
            return sorted(self._saved_placements, key=lambda p: (p.y, p.x))
        return self.placements.all()


# Describe one submitted plant cell; a missing persistent ID requests a new row.
@strawberry.input
class GardenPlacementInput:
    plant_id: strawberry.ID
    x: int
    y: int
    id: UUID | None = None
    client_id: str | None = None


# Describe the complete layout to replace when saving a garden, including an empty placement list.
@strawberry.input
class GardenInput:
    name: str
    width_cells: int
    height_cells: int
    placements: list[GardenPlacementInput]
