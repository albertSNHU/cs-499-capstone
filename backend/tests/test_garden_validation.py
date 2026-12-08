from uuid import uuid4

import pytest

from apps.gardens.validation import PlacementData, normalize_garden


# Verify that malformed metadata and placements are rejected before persistence.
@pytest.mark.parametrize('invalid', [
    {'name': ' '}, {'name': 'a' * 256}, {'width_cells': 0}, {'width_cells': -1},
    {'height_cells': 21}, {'width_cells': 1.5}, {'width_cells': 1},
    {'placement': {'x': -1}}, {'placement': {'y': 2}}, {'placement': {'x': 0.5}},
    {'placement': {'plant_id': 'invalid'}}, {'placement': {'id': 'invalid'}},
    {'duplicate': 'id'}, {'duplicate': 'cell'}, {'capacity': True},
])
def test_invalid_layout(invalid):
    data = {
        'name': 'Kitchen', 'width_cells': 3, 'height_cells': 2,
        'placements': [dict(id=uuid4(), plant_id='1', x=x, y=0) for x in range(2)],
    }
    if 'placement' in invalid:
        data['placements'][0].update(invalid['placement'])
    elif invalid.get('duplicate') == 'id':
        data['placements'][1]['id'] = data['placements'][0]['id']
    elif invalid.get('duplicate') == 'cell':
        data['placements'][1]['x'] = 0
    elif 'capacity' in invalid:
        data['placements'] *= 201
    else:
        data.update(invalid)
    data['placements'] = [PlacementData(**p) for p in data['placements']]
    with pytest.raises(ValueError):
        normalize_garden(**data)


def test_normalization_preserves_ids_and_accepts_dimension_boundaries():
    placement_id = uuid4()
    for size in (1, 20):
        data = normalize_garden(
            name=' Kitchen ', width_cells=size, height_cells=size,
            placements=[PlacementData(str(placement_id), '1', size - 1, size - 1)],
        )
        assert data.name == 'Kitchen'
        assert data.placements == [PlacementData(placement_id, 1, size - 1, size - 1)]
