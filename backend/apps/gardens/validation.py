# Normalize garden layouts and reject invalid dimensions, identifiers, and occupied or out-of-
# bounds cells before persistence.

from dataclasses import dataclass
from uuid import UUID


# Carry one proposed plant cell, its optional persistent UUID, and response-only client
# correlation.
@dataclass(frozen=True)
class PlacementData:
    id: UUID | None
    plant_id: str | int
    x: int
    y: int
    client_id: str | None = None


# Carry normalized garden metadata and the complete proposed placement list.
@dataclass(frozen=True)
class GardenData:
    name: str
    width_cells: int
    height_cells: int
    placements: list[PlacementData]


# Validate layout values; absent persistent IDs explicitly mean new rows.
def normalize_garden(*, name: str, width_cells: int, height_cells: int,
                     placements: list[PlacementData]) -> GardenData:
    name = name.strip()
    if not name or len(name) > 255:
        raise ValueError('Garden name must contain 1 to 255 characters.')
    if any(type(size) is not int or not 1 <= size <= 20 for size in (width_cells, height_cells)):
        raise ValueError('Width and height must be whole numbers from 1 to 20.')
    if len(placements) > width_cells * height_cells:
        raise ValueError('Too many placements for this garden.')

    ids, cells, client_ids = set(), set(), set()
    rows = []
    for placement in placements:
        try:
            placement_id = UUID(str(placement.id)) if placement.id is not None else None
            plant_id = int(placement.plant_id)
        except (TypeError, ValueError) as exc:
            raise ValueError('Each placement needs a valid UUID and existing plant ID.') from exc
        if placement_id is not None and placement_id in ids:
            raise ValueError('Placement IDs must be unique.')
        if placement.client_id is not None:
            if not placement.client_id or len(placement.client_id) > 100 or placement.client_id in client_ids:
                raise ValueError('Client placement IDs must be nonempty and unique.')
            client_ids.add(placement.client_id)
        if any(type(value) is not int for value in (placement.x, placement.y)) or not (
            0 <= placement.x < width_cells and 0 <= placement.y < height_cells
        ):
            raise ValueError('Placements must be inside the garden. Move or remove them before resizing.')
        if (placement.x, placement.y) in cells:
            raise ValueError('A cell can contain only one placement.')
        ids.add(placement_id)
        cells.add((placement.x, placement.y))
        rows.append(PlacementData(id=placement_id, plant_id=plant_id, x=placement.x, y=placement.y, client_id=placement.client_id))

    return GardenData(name, width_cells, height_cells, rows)
