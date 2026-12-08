from unittest.mock import patch
from uuid import uuid4

import pytest
from django.db import IntegrityError
from django.db.models.deletion import ProtectedError

from apps.gardens.models import Garden, GardenPlacement
from apps.growing_trials.models import GrowingTrial
from apps.plants.models import Plant

pytestmark = pytest.mark.django_db
FIELDS = 'id name widthCells heightCells placements { id plant { id name } x y }'
QUERY = '{ garden { ' + FIELDS + ' } }'
SAVE = 'mutation($input: GardenInput!) { saveGarden(input: $input) { ' + FIELDS + ' } }'


# Submit the test GraphQL operation and variables through Django's HTTP client.
def post(client, query=QUERY, **variables):
    return client.post('/graphql/', {'query': query, 'variables': variables}, content_type='application/json').json()


# Creates a plant and a small garden layout for persistence tests.
@pytest.fixture
def draft(actor):
    plant = Plant.objects.create(name='Basil', owner=actor)
    return {
        'name': ' Kitchen garden ', 'widthCells': 3, 'heightCells': 2,
        'placements': [
            {'clientId': str(uuid4()), 'plantId': str(plant.pk), 'x': x, 'y': 0} for x in range(2)
        ],
    }


def test_unsaved_garden_is_absent(client):
    assert post(client)['data']['garden'] is None


def test_save_reload_preserves_layout_and_distinct_ids(client, draft):
    saved = post(client, SAVE, input=draft)['data']['saveGarden']
    assert saved['name'] == 'Kitchen garden'
    assert post(client)['data']['garden'] == saved
    assert len({p['id'] for p in saved['placements']}) == 2
    assert not {p['id'] for p in saved['placements']} & {p['clientId'] for p in draft['placements']}
    assert len({p['plant']['id'] for p in saved['placements']}) == 1


def test_rearrangement_preserves_placement_ids(client, draft):
    saved = post(client, SAVE, input=draft)['data']['saveGarden']
    for row, persisted in zip(draft['placements'], saved['placements']):
        row['id'] = persisted['id']
    draft['placements'][0]['x'], draft['placements'][1]['x'] = 1, 0
    moved = post(client, SAVE, input=draft)['data']['saveGarden']
    assert {p['id'] for p in moved['placements']} == {p['id'] for p in saved['placements']}
    assert moved['placements'][0]['id'] == draft['placements'][1]['id']


def test_repeated_save_does_not_duplicate_records(client, draft):
    saved = post(client, SAVE, input=draft)['data']['saveGarden']
    for row, persisted in zip(draft['placements'], saved['placements']):
        row['id'] = persisted['id']
    assert post(client, SAVE, input=draft)['data']['saveGarden'] == saved
    assert Garden.objects.count() == 1
    assert GardenPlacement.objects.count() == 2


def test_placed_plant_is_protected_from_deletion(client, draft):
    post(client, SAVE, input=draft)
    with pytest.raises(ProtectedError):
        Plant.objects.get().delete()


def test_empty_layout_removes_saved_placements(client, draft):
    post(client, SAVE, input=draft)
    draft['placements'] = []
    assert post(client, SAVE, input=draft)['data']['saveGarden']['placements'] == []
    assert post(client)['data']['garden']['placements'] == []


def test_garden_save_does_not_create_trials(client, draft):
    post(client, SAVE, input=draft)
    assert GrowingTrial.objects.count() == 0


@pytest.mark.parametrize('invalid', [
    {'name': ' '}, {'placement': {'plantId': '999999'}},
])
def test_invalid_payload_preserves_saved_layout(client, draft, invalid):
    saved = post(client, SAVE, input=draft)['data']['saveGarden']
    if 'placement' in invalid:
        draft['placements'][0].update(invalid['placement'])
    else:
        draft.update(invalid)
    assert post(client, SAVE, input=draft)['errors']
    assert post(client)['data']['garden'] == saved


# Verify that the minimum and maximum supported garden dimensions can be saved.
@pytest.mark.parametrize('size', [1, 20])
def test_dimension_boundaries(client, size):
    result = post(client, SAVE, input={
        'name': 'Boundary', 'widthCells': size, 'heightCells': size, 'placements': [],
    })
    assert result['data']['saveGarden']['widthCells'] == size


def test_write_failure_rolls_back_metadata_and_deleted_placements(client, draft):
    saved = post(client, SAVE, input=draft)['data']['saveGarden']
    draft['name'] = 'Must roll back'
    with patch('apps.gardens.services.GardenPlacement.objects.bulk_create', side_effect=IntegrityError('write failed')):
        assert post(client, SAVE, input=draft)['errors']
    assert post(client)['data']['garden'] == saved
