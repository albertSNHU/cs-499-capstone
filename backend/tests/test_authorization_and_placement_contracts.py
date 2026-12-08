"""Regression checks for public authorization and placement identity contracts."""

from uuid import uuid4
import pytest
from django.test import Client
from apps.accounts.access import AuthenticationRequired, require_actor
from apps.gardens.models import GardenPlacement
from apps.gardens.services import PlacementData, save_garden
from apps.plants.models import Plant

pytestmark = pytest.mark.django_db


# Preserve the public authentication error at both service and GraphQL boundaries.
def test_anonymous_photo_delete_keeps_authentication_code():
    response = Client().post('/graphql/', {'query': 'mutation { deleteJournalPhoto(id:"123") }'}, content_type='application/json').json()
    assert response['errors'][0]['extensions']['code'] == 'UNAUTHENTICATED'
    with pytest.raises(AuthenticationRequired):
        require_actor(None)


# Separate temporary client IDs from persistent IDs and reject foreign placements.
def test_existing_foreign_and_missing_placements_are_equivalent(actor, django_user_model):
    other = django_user_model.objects.create_user(username='placement-other')
    plant = Plant.objects.create(owner=actor, name='Basil')
    foreign_plant = Plant.objects.create(owner=other, name='Mint')
    settings = dict(name='Garden', width_cells=2, height_cells=2)
    foreign = save_garden(actor=other, placements=[PlacementData(None, foreign_plant.pk, 0, 0)], **settings)
    foreign_id = foreign.placements.get().pk

    # Even a client ID equal to a foreign persistent ID is only correlation.
    # Creating an owned placement must allocate a different persistent ID.
    own = save_garden(actor=actor, placements=[PlacementData(None, plant.pk, 0, 0, str(foreign_id))], **settings)
    saved_id = own.placements.get().pk
    assert saved_id != foreign_id
    for identifier in (foreign_id, uuid4()):
        with pytest.raises(ValueError, match='^Placement not found.$'):
            save_garden(actor=actor, placements=[PlacementData(identifier, plant.pk, 1, 0)], **settings)
        assert own.placements.get().pk == saved_id
    save_garden(actor=actor, placements=[PlacementData(saved_id, plant.pk, 1, 0)], **settings)
    assert GardenPlacement.objects.get(pk=saved_id).x == 1
