"""Two-account security boundaries, with real middleware and enforced CSRF."""
import io
import uuid
from datetime import date
from unittest.mock import Mock, patch

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import Client
from PIL import Image

from apps.containers.models import Container
from apps.gardens.models import Garden, GardenPlacement
from apps.gardens.services import save_garden, PlacementData
from apps.growing_trials.models import GrowingTrial
from apps.growing_trials.recommendation_service import recommend_plant
from apps.growing_trials.recommendations import Conditions
from apps.journal.models import JournalEvent, JournalPhoto
from apps.journal.photo_services import create_journal_photo
from apps.plants.models import Plant

pytestmark = pytest.mark.django_db
PASSWORD = 'Private-gardening-729!'


# Create a second account for cross-account privacy checks.
@pytest.fixture
def other(django_user_model):
    return django_user_model.objects.create_user(username='other', password=PASSWORD)


# Send a GraphQL operation through Django's HTTP middleware.
def graphql(client, query, variables=None, **headers):
    return client.post('/graphql/', {'query': query, 'variables': variables or {}}, content_type='application/json', **headers)


# Initialize CSRF and submit an account action with its current token.
def auth(client, action, **values):
    token = client.get('/api/session/').json()['csrfToken']
    return client.post(f'/api/accounts/{action}/', values, content_type='application/json', HTTP_X_CSRFTOKEN=token)


# Create a trial with plant and container records owned by the same account.
def make_trial(owner, **values):
    return GrowingTrial.objects.create(owner=owner,
        plant=Plant.objects.create(owner=owner, name='Private basil'),
        container=Container.objects.create(owner=owner, name='Private pot'), **values)


# Create a small stored photo under an active trial for the chosen account.
def photo(owner):
    trial = make_trial(owner, status='active', start_date=date(2020, 1, 1), start_method='seed')
    event = JournalEvent.objects.create(growing_trial=trial, event_type='photo_taken', event_date=date(2020, 1, 2), note='Private note')
    data = io.BytesIO()
    Image.new('RGB', (8, 8)).save(data, 'PNG')
    return create_journal_photo(actor=owner, event_id=event.pk,
        upload=SimpleUploadedFile('garden.png', data.getvalue()), client_upload_id=uuid.uuid4(), position=0)[0]


# Check password handling, session rotation, and CSRF on account and API writes.
def test_registration_validation_sessions_and_csrf():
    browser = Client(enforce_csrf_checks=True)
    assert browser.post('/api/accounts/signup/', {}).status_code == 403
    assert auth(browser, 'signup', username='gardener', password='123').status_code == 400
    before = browser.cookies['csrftoken'].value
    response = auth(browser, 'signup', username='gardener', password=PASSWORD)
    assert response.status_code == 200
    assert response.json()['user']['username'] == 'gardener'
    assert browser.cookies['csrftoken'].value != before
    user = get_user_model().objects.get(username='gardener')
    assert user.check_password(PASSWORD) and user.password != PASSWORD
    assert not Plant.objects.filter(owner=user).exists()
    assert auth(browser, 'signup', username='gardener', password=PASSWORD).status_code == 400
    assert graphql(browser, 'mutation { createPlant(name:"Basil") { id } }').status_code == 403
    token = browser.get('/api/session/').json()['csrfToken']
    assert not graphql(browser, 'mutation { createPlant(name:"Basil") { id } }', HTTP_X_CSRFTOKEN=token).json().get('errors')
    assert browser.post('/api/accounts/logout/').status_code == 403
    assert auth(browser, 'logout').json()['user'] is None
    assert browser.get('/api/session/').json()['user'] is None
    assert auth(browser, 'login', username='gardener', password='wrong').status_code == 400
    assert auth(browser, 'login', username='gardener', password=PASSWORD).status_code == 200
    assert browser.get('/api/accounts/logout/').status_code == 405
    assert browser.get('/graphql/', {'query': 'mutation { createPlant(name:"GET") { id } }'}).status_code == 400


# Keep private operations closed to anonymous browsers while health stays public.
def test_anonymous_reads_and_uploads_are_denied():
    browser = Client()
    assert graphql(browser, '{ health }').json()['data']['health'] == 'ok'
    for query in ('{ plants { items { id } } }', '{ containers { id } }', '{ garden { id } }', '{ growingTrials { items { id } } }', '{ growingTrialPlantOptions { id } }', '{ weeklyTasks(timeZone:"UTC") { startDate } }', '{ plantRecommendation(sunlight:"full_sun",soil:"loamy",growingZone:7) { status } }'):
        assert graphql(browser, query).json().get('errors')
    assert browser.post('/api/journal-events/1/photos/').status_code == 401


# Ensure foreign records cannot affect lists, related data, tasks, or scoring.
def test_lists_options_nested_data_and_recommendations_are_private(client, actor, other):

    # Give the other account enough qualifying history to produce a winner.
    # The signed-in account must still see the ordinary no-history result.
    foreign = make_trial(other, status='completed', start_date=date(2020, 1, 1), start_method='seed', end_date=date(2020, 2, 1), sunlight='full_sun', soil='loamy', growing_zone=7, outcome_rating=5)
    for _ in range(2):
        foreign.pk = None
        foreign.save()
    own = make_trial(actor)
    result = graphql(client, '''{ plants { items { id } hasNextPage } containers { id }
      growingTrials { items { id plant { id } container { id } } hasNextPage }
      growingTrialPlantOptions { id } growingTrialContainerOptions { id }
      weeklyTasks(timeZone:"UTC") { days { tasks { text } } }
      plantRecommendation(sunlight:"full_sun",soil:"loamy",growingZone:7) { status recommendation { trialCount } } }''').json()
    assert not result.get('errors')
    data = result['data']
    assert data['plants']['items'] == [{'id': str(own.plant_id)}]
    assert data['containers'] == [{'id': str(own.container_id)}]
    assert data['growingTrials']['items'] == [{'id': str(own.pk), 'plant': {'id': str(own.plant_id)}, 'container': {'id': str(own.container_id)}}]
    assert data['growingTrialPlantOptions'] == [{'id': str(own.plant_id)}]
    assert data['growingTrialContainerOptions'] == [{'id': str(own.container_id)}]
    assert data['weeklyTasks']['days'] == []
    assert data['plantRecommendation'] == {'status': 'NO_MATCHING_HISTORY', 'recommendation': None}
    assert recommend_plant(Conditions('full_sun', 'loamy', 7), actor=other).winner.trial_count == 3


# Require the same public error for foreign and missing mutation targets.
@pytest.mark.parametrize('operation', [
    'editPlant(id:"%s",name:"changed") { id }',
    'editContainer(id:"%s",name:"changed") { id }',
    'startGrowingTrial(id:"%s",startDate:"2020-01-01",startMethod:SEED,timeZone:"UTC") { id }',
    'completeGrowingTrial(id:"%s",endDate:"2020-01-02",resultSummary:null,timeZone:"UTC") { id }',
    'abandonGrowingTrial(id:"%s",endDate:"2020-01-02",resultSummary:null,timeZone:"UTC") { id }',
    'updateGrowingTrialResult(id:"%s",endDate:"2020-01-02",resultSummary:null,timeZone:"UTC") { id }',
    'updateGrowingTrialConditions(id:"%s",soil:"loamy") { id }',
    'createJournalEvent(growingTrialId:"%s",eventType:WATERED,eventDate:"2020-01-01",note:"note",timeZone:"UTC") { id }',
    'updateJournalEvent(id:"%s",eventType:WATERED,eventDate:"2020-01-01",note:"note",timeZone:"UTC") { id }',
    'deleteJournalEvent(id:"%s")',
    'deleteJournalPhoto(id:"%s")',
])
def test_foreign_mutations_match_missing_ids(client, other, operation, settings):
    settings.STORAGES = {'default': {'BACKEND': 'django.core.files.storage.InMemoryStorage'}}
    foreign_photo = photo(other)
    event = foreign_photo.journal_event
    trial = event.growing_trial
    target = trial.plant_id if operation.startswith('editPlant') else trial.container_id if operation.startswith('editContainer') else foreign_photo.pk if operation.startswith('deleteJournalPhoto') else event.pk if operation.startswith(('updateJournalEvent', 'deleteJournalEvent')) else trial.pk
    foreign = graphql(client, 'mutation { ' + operation % target + ' }').json()
    missing = graphql(client, 'mutation { ' + operation % 999999 + ' }').json()
    assert foreign['errors'] == missing['errors']
    assert GrowingTrial.objects.get(pk=trial.pk).status == 'active'
    assert JournalEvent.objects.get(pk=event.pk).note == 'Private note'


# Reject cross-account relationships and attempts to supply or transfer owners.
def test_relationships_and_owners_cannot_be_changed(client, actor, other):
    own, foreign = make_trial(actor), make_trial(other)
    for plant, container in ((foreign.plant_id, own.container_id), (own.plant_id, foreign.container_id)):
        assert graphql(client, f'mutation {{ createGrowingTrial(plantId:"{plant}",containerId:"{container}") {{ id }} }}').json()['errors']
    with pytest.raises(ValidationError):
        GrowingTrial.objects.create(owner=actor, plant=foreign.plant, container=own.container)
    own.plant.owner = other
    with pytest.raises(ValidationError):
        own.plant.save()
    assert graphql(client, f'mutation {{ createPlant(name:"Basil",ownerId:"{other.pk}") {{ id }} }}').json()['errors']


# Check garden isolation, all-or-nothing saves, and database ownership constraints.
def test_gardens_are_account_specific_atomic_and_unique(actor, other):
    plant = Plant.objects.create(owner=actor, name='Basil')
    foreign_plant = Plant.objects.create(owner=other, name='Mint')
    identifier = uuid.uuid4()
    kwargs = dict(name='Garden', width_cells=2, height_cells=2)
    own = save_garden(actor=actor, placements=[PlacementData(id=None, client_id=str(identifier), plant_id=plant.pk, x=0, y=0)], **kwargs)
    identifier = own.placements.get().pk
    foreign = save_garden(actor=other, placements=[], **kwargs)
    assert own.pk != foreign.pk
    with pytest.raises(ValueError):
        save_garden(actor=other, placements=[PlacementData(id=identifier, plant_id=foreign_plant.pk, x=0, y=0)], **kwargs)
    with pytest.raises(ValueError):
        save_garden(actor=actor, placements=[PlacementData(id=uuid.uuid4(), plant_id=foreign_plant.pk, x=0, y=0)], **kwargs)
    assert own.placements.count() == 1 and foreign.placements.count() == 0
    with pytest.raises(ValidationError):
        GardenPlacement.objects.create(garden=foreign, plant=plant, x=0, y=0)

    # Bulk writes bypass model validation, so these failures specifically prove
    # database enforcement of one garden per account and required root owners.
    with pytest.raises(IntegrityError), transaction.atomic():
        Garden.objects.bulk_create([Garden(owner=actor, **kwargs)])
    for model, fields in ((Plant, {'name': 'none'}), (Container, {'name': 'none'}), (Garden, kwargs), (GrowingTrial, {'plant': plant, 'container': Container.objects.create(owner=actor, name='Pot')})):
        with pytest.raises(IntegrityError), transaction.atomic():
            model.objects.bulk_create([model(**fields)])


# Authorize each photo variant before local delivery or mocked R2 link issuance.
@pytest.mark.parametrize('variant', ['full', 'thumbnail'])
def test_private_photo_delivery_and_r2_issuance(client, actor, other, settings, variant):
    settings.STORAGES = {'default': {'BACKEND': 'django.core.files.storage.InMemoryStorage'}}
    own, foreign = photo(actor), photo(other)
    url = f'/api/photos/{own.pk}/{variant}/'
    response = client.get(url)
    assert response.status_code == 200
    assert 'no-store' in response['Cache-Control']
    response.close()
    assert client.get(f'/api/photos/{foreign.pk}/{variant}/').status_code == 404
    assert Client().get(url).status_code == 401
    assert client.get('/media/' + own.full_object_key).status_code == 404
    settings.STORAGE_BACKEND = 'r2'

    # This verifies authorization before link issuance, not live bucket privacy
    # or a real R2 upload/download. Foreign requests must never ask for a URL.
    storage = Mock()
    storage.url.return_value = 'https://private-bucket.example/signed?expires=300'
    with patch('apps.journal.views.get_photo_storage', return_value=storage):
        assert client.get(f'/api/photos/{foreign.pk}/{variant}/').status_code == 404
        storage.url.assert_not_called()
        assert client.get(url).status_code == 302
        storage.url.assert_called_once_with(own.full_object_key if variant == 'full' else own.thumbnail_object_key)


# Check upload CSRF enforcement and repeatable demo loading for one account.
def test_multipart_csrf_and_account_aware_demo(actor, other, settings):
    settings.STORAGES = {'default': {'BACKEND': 'django.core.files.storage.InMemoryStorage'}}
    own = photo(actor)
    browser = Client(enforce_csrf_checks=True)
    browser.force_login(actor)
    url = f'/api/journal-events/{own.journal_event_id}/photos/'
    assert browser.post(url, {}).status_code == 403
    token = browser.get('/api/session/').json()['csrfToken']
    assert browser.post(url, {}, HTTP_X_CSRFTOKEN=token).status_code == 400
    call_command('seed_demo', username=other.username, recommendations=True, stdout=io.StringIO())
    count = GrowingTrial.objects.filter(owner=other).count()
    call_command('seed_demo', username=other.username, recommendations=True, stdout=io.StringIO())
    assert GrowingTrial.objects.filter(owner=other).count() == count == 12
    assert GrowingTrial.objects.filter(owner=actor).count() == 1


# Race two first saves and confirm they resolve to the same account garden.
@pytest.mark.django_db(transaction=True)
def test_concurrent_initial_garden_saves_keep_one_garden(actor):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from django.db import connections
    barrier = Barrier(2)

    # Submit one racing save using a separate thread's database connection.
    def save(name):

        # Separate connections and a shared start expose the first-save race;
        # sequential saves would not exercise creation under contention.
        connections.close_all()
        try:
            barrier.wait(timeout=10)
            return save_garden(actor=actor, name=name, width_cells=2, height_cells=2, placements=[]).pk
        finally:
            connections.close_all()

    # Lock the account row (or SQLite's writer) before looking for an absent garden.
    with ThreadPoolExecutor(max_workers=2) as workers:
        ids = list(workers.map(save, ['First', 'Second']))
    assert ids[0] == ids[1]
    assert Garden.objects.filter(owner=actor).count() == 1
