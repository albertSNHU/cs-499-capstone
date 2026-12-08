"""Save one account's complete garden layout and validate its private references."""

from django.db import connection, models, transaction, OperationalError

from apps.gardens.models import Garden, GardenPlacement
from apps.gardens.validation import GardenData, PlacementData, normalize_garden
from apps.plants.models import Plant
from apps.accounts.access import require_actor


# Lock the account first so two simultaneous first saves can't create two gardens.
def acquire_garden_for_write(data: GardenData, actor) -> Garden:
    from django.contrib.auth import get_user_model
    if connection.vendor == 'sqlite':

        # SQLite has no row locks. A no-op write takes its writer lock before
        # either request can read and decide that this account has no garden.
        get_user_model().objects.filter(pk=actor.pk).update(username=models.F('username'))
    get_user_model().objects.select_for_update().get(pk=actor.pk)
    garden, _ = Garden.objects.get_or_create(
        owner=actor,
        defaults={'name': data.name, 'width_cells': data.width_cells, 'height_cells': data.height_cells},
    )
    return Garden.objects.select_for_update().get(pk=garden.pk)


# Save the whole garden, retrying briefly if another SQLite write holds the lock.
def save_garden(*, actor, name: str, width_cells: int, height_cells: int,
                placements: list[PlacementData]) -> Garden:
    import time
    for attempt in range(5):
        try:
            return _save_garden(actor=actor, name=name, width_cells=width_cells,
                                height_cells=height_cells, placements=placements)
        except OperationalError as exc:
            if connection.vendor != 'sqlite' or 'locked' not in str(exc).lower() or attempt == 4:
                raise
            time.sleep(0.05 * (attempt + 1))


# Save this gardener's whole layout together, or leave the previous layout untouched on failure.
def _save_garden(*, actor, name: str, width_cells: int, height_cells: int,
                 placements: list[PlacementData]) -> Garden:
    require_actor(actor)
    data = normalize_garden(name=name, width_cells=width_cells, height_cells=height_cells, placements=placements)
    plant_ids = {p.plant_id for p in data.placements}
    if set(Plant.objects.filter(owner=actor, pk__in=plant_ids).values_list('pk', flat=True)) != plant_ids:
        raise ValueError('A selected plant no longer exists. Reload the plant catalog and try again.')

    with transaction.atomic():
        garden = acquire_garden_for_write(data, actor)
        ids = {p.id for p in data.placements if p.id is not None}

        # An existing ID must belong to this garden. Foreign and missing IDs
        # get the same error, before any saved layout is removed.
        if set(garden.placements.filter(pk__in=ids).values_list('pk', flat=True)) != ids:
            raise ValueError('Placement not found.')
        garden.name, garden.width_cells, garden.height_cells = data.name, data.width_cells, data.height_cells
        garden.save(update_fields=['name', 'width_cells', 'height_cells', 'updated_at'])

        # Replace all placements together so plants can swap cells.
        garden.placements.all().delete()

        # bulk_create skips model validation; the complete plant set was scoped above.
        rows = []
        for p in data.placements:
            values = {'id': p.id} if p.id is not None else {}
            row = GardenPlacement(garden=garden, plant_id=p.plant_id, x=p.x, y=p.y, **values)
            row.client_id = p.client_id
            rows.append(row)
        GardenPlacement.objects.bulk_create(rows)

        # Client IDs let the browser match new rows to its temporary selections.
        # They belong only to this response, never to authorization or storage.
        garden._saved_placements = rows
        return garden
