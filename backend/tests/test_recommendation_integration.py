from datetime import date
from io import StringIO

import pytest
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import IntegrityError, transaction

from apps.containers.models import Container
from apps.growing_trials.models import GrowingTrial
from apps.growing_trials.services import (
    complete_growing_trial, update_growing_trial_conditions, update_growing_trial_result,
)
from apps.growing_trials.recommendation_service import recommend_plant
from apps.growing_trials.recommendations import Conditions
from apps.plants.models import Plant
from gardening.schema import schema


pytestmark = pytest.mark.django_db
CONDITIONS = Conditions('full_sun', 'loamy', 7)
QUERY = '''query($sun: String!, $soil: String!, $zone: Int!) {
  plantRecommendation(sunlight: $sun, soil: $soil, growingZone: $zone) {
    status recommendation { plant { id name } score trialCount fullMatches differentSoilMatches differentSunlightMatches }
  }
}'''


# Create the trial fixture used by these lifecycle or journal checks.
@pytest.fixture
def trial(actor):
    return GrowingTrial.objects.create(
        plant=Plant.objects.create(name='Basil', owner=actor), container=Container.objects.create(name='Pot', owner=actor),
        status='active', start_date=date(2020, 1, 1), start_method='seed',
     owner=actor)


# Partial conditions must save, omitted edits must survive, and explicit null must clear.
@pytest.mark.parametrize('zone', [1, 13], ids=['lowest-zone', 'highest-zone'])
def test_conditions_creation_and_graphql_omission_and_null(trial, zone, *, graphql_context):
    result = schema.execute_sync('''mutation($plant: ID!, $pot: ID!, $zone: Int!) {
      createGrowingTrial(plantId: $plant, containerId: $pot, sunlight: "full_sun", growingZone: $zone) {
        id sunlight soil growingZone outcomeRating
      }
    }''', variable_values={'plant': str(trial.plant_id), 'pot': str(trial.container_id), 'zone': zone}, context_value=graphql_context)
    assert not result.errors
    created = result.data['createGrowingTrial']
    assert created['soil'] is None and created['outcomeRating'] is None
    mutation = '''mutation($id: ID!, $soil: String, $zone: Int) {
      updateGrowingTrialConditions(id: $id, soil: $soil, growingZone: $zone) { sunlight soil growingZone }
    }'''
    updated = schema.execute_sync(mutation, variable_values={'id': created['id'], 'soil': 'loamy'}, context_value=graphql_context)
    assert not updated.errors
    assert updated.data['updateGrowingTrialConditions'] == {'sunlight': 'full_sun', 'soil': 'loamy', 'growingZone': zone}
    cleared = schema.execute_sync(mutation, variable_values={'id': created['id'], 'zone': None}, context_value=graphql_context)
    assert not cleared.errors
    assert cleared.data['updateGrowingTrialConditions']['growingZone'] is None
    assert cleared.data['updateGrowingTrialConditions']['soil'] == 'loamy'


# Completion accepts no rating and both valid rating endpoints without changing lifecycle behavior.
@pytest.mark.parametrize('rating', [None, 1, 5], ids=['unrated', 'lowest-rating', 'highest-rating'])
def test_graphql_completion_with_optional_rating(trial, rating, *, graphql_context):
    result = schema.execute_sync('''mutation($id: ID!, $rating: Int) {
      completeGrowingTrial(id: $id, endDate: "2020-02-01", resultSummary: null, timeZone: "UTC", outcomeRating: $rating) {
        status outcomeRating
      }
    }''', variable_values={'id': str(trial.id), 'rating': rating}, context_value=graphql_context)
    assert not result.errors
    assert result.data['completeGrowingTrial'] == {'status': 'COMPLETED', 'outcomeRating': rating}
    trial.refresh_from_db()
    assert trial.status == 'completed' and trial.outcome_rating == rating


# Invalid API writes must explain the failure and leave all saved trial values unchanged.
def test_validation_errors_are_useful_and_leave_records_unchanged(trial, *, graphql_context):
    original = GrowingTrial.objects.values().get(pk=trial.pk)
    result = schema.execute_sync('''mutation($id: ID!) {
      updateGrowingTrialConditions(id: $id, sunlight: "shade", growingZone: 14) { id }
    }''', variable_values={'id': str(trial.id)}, context_value=graphql_context)
    assert result.errors[0].extensions['code'] == 'INVALID_TRIAL_VALUES'
    assert GrowingTrial.objects.values().get(pk=trial.pk) == original
    result = schema.execute_sync('''mutation($id: ID!) {
      completeGrowingTrial(id: $id, endDate: "2020-02-01", resultSummary: "Changed", timeZone: "UTC", outcomeRating: 6) { id }
    }''', variable_values={'id': str(trial.pk)}, context_value=graphql_context)
    assert result.errors[0].extensions['code'] == 'INVALID_TRIAL_VALUES'
    assert GrowingTrial.objects.values().get(pk=trial.pk) == original
    result = schema.execute_sync(QUERY, variable_values={'sun': 'wrong', 'soil': 'loamy', 'zone': 7}, context_value=graphql_context)
    assert result.errors[0].extensions['code'] == 'INVALID_CONDITIONS'
    result = schema.execute_sync(QUERY, variable_values={'sun': 'full_sun', 'soil': 'loamy', 'zone': 7.5}, context_value=graphql_context)
    assert result.errors and result.data is None
    result = schema.execute_sync(QUERY, variable_values={'sun': 'full_sun', 'soil': 'loamy', 'zone': 7}, context_value=graphql_context)
    assert not result.errors
    assert result.data['plantRecommendation'] == {'status': 'NO_MATCHING_HISTORY', 'recommendation': None}


# Direct database writes must not bypass category, zone, or completed-rating safeguards.
@pytest.mark.parametrize('changes', [
    {'sunlight': 'wrong'}, {'soil': 'wrong'}, {'growing_zone': 0}, {'growing_zone': 14},
    {'outcome_rating': 3},
    {'status': 'completed', 'outcome_rating': 0},
    {'status': 'completed', 'outcome_rating': 6},
], ids=['unsupported-sunlight', 'unsupported-soil', 'zone-too-low', 'zone-too-high',
        'rating-on-active-trial', 'rating-too-low', 'rating-too-high'])
def test_database_constraints_reject_invalid_values(trial, changes, *, actor):
    if changes.get('status') == 'completed':
        complete_growing_trial(trial_id=trial.pk, end_date=date(2020, 2, 1), result_summary='', time_zone='UTC', actor=actor)
    with pytest.raises(IntegrityError), transaction.atomic():
        GrowingTrial.objects.filter(pk=trial.pk).update(**changes)


# Fractional inputs must be rejected before Django can coerce them into valid-looking integers.
@pytest.mark.parametrize('field,value', [('growing_zone', 7.5), ('outcome_rating', 3.5)],
                         ids=['fractional-zone', 'fractional-rating'])
def test_model_rejects_fractions_before_integer_conversion(trial, field, value, *, actor):
    if field == 'outcome_rating':
        complete_growing_trial(trial_id=trial.pk, end_date=date(2020, 2, 1), result_summary='', time_zone='UTC', actor=actor)
        trial.refresh_from_db()
    setattr(trial, field, value)
    with pytest.raises(ValidationError, match='whole number'):
        trial.save()


# Older evidence beyond page one must still count, and subsequent corrections must take effect.
def test_history_beyond_first_page_reflects_corrections(trial, *, actor, graphql_context):
    complete_growing_trial(trial_id=trial.id, end_date=date(2020, 2, 1), result_summary='', time_zone='UTC', outcome_rating=5, actor=actor)
    update_growing_trial_conditions(trial_id=trial.id, sunlight='full_sun', soil='loamy', growing_zone=7, actor=actor)
    trial.refresh_from_db()
    history_ids = {str(trial.pk)}
    for _ in range(2):
        trial.pk = None
        trial.save()
        history_ids.add(str(trial.pk))
    for _ in range(25):
        GrowingTrial.objects.create(plant=trial.plant, container=trial.container, owner=actor)
    first_page = schema.execute_sync('{ growingTrials { items { id } hasNextPage } }', context_value=graphql_context)
    assert not first_page.errors
    page = first_page.data['growingTrials']
    assert page['hasNextPage']
    assert history_ids.isdisjoint(item['id'] for item in page['items'])
    variables = {'sun': 'full_sun', 'soil': 'loamy', 'zone': 7}
    result = schema.execute_sync(QUERY, variable_values=variables, context_value=graphql_context)
    assert not result.errors
    payload = result.data['plantRecommendation']
    assert payload['status'] == 'RECOMMENDED'
    assert payload['recommendation']['trialCount'] == 3
    assert payload['recommendation']['score'] == 5
    update_growing_trial_result(trial_id=trial.pk, end_date=date(2020, 2, 1), result_summary='', time_zone='UTC', outcome_rating=1, actor=actor)
    corrected = schema.execute_sync(QUERY, variable_values=variables, context_value=graphql_context)
    assert not corrected.errors
    assert corrected.data['plantRecommendation']['recommendation']['score'] == pytest.approx(11 / 3)
    update_growing_trial_conditions(trial_id=trial.pk, soil=None, actor=actor)
    cleared = schema.execute_sync(QUERY, variable_values=variables, context_value=graphql_context)
    assert not cleared.errors
    assert cleared.data['plantRecommendation'] == {'status': 'INSUFFICIENT_HISTORY', 'recommendation': None}


# The real fictional fixture must validate and expose the worked result and all empty reasons via GraphQL.
def test_demo_fixture_loading_and_scenarios(graphql_context, actor):
    call_command('seed_demo', username=actor.username, recommendations=True, stdout=StringIO())
    assert (Plant.objects.count(), Container.objects.count(), GrowingTrial.objects.count()) == (7, 12, 12)
    for model in (Plant, Container):
        assert all(record.name.startswith('[Fictional demo] ') for record in model.objects.all())
    for trial in GrowingTrial.objects.all():
        trial.full_clean()
    response = schema.execute_sync(QUERY, variable_values={'sun': 'full_sun', 'soil': 'loamy', 'zone': 7}, context_value=graphql_context)
    assert not response.errors
    assert response.data['plantRecommendation'] == {
        'status': 'RECOMMENDED',
        'recommendation': {
            'plant': {'id': '1', 'name': '[Fictional demo] Basil'},
            'score': 4.125, 'trialCount': 3, 'fullMatches': 2,
            'differentSoilMatches': 1, 'differentSunlightMatches': 0,
        },
    }
    for conditions, expected in [
        (Conditions('shade', 'silty', 4), 'INSUFFICIENT_HISTORY'),
        (Conditions('partial_sun_shade', 'clay', 9), 'POOR_RESULTS'),
        (Conditions('shade', 'sandy', 13), 'NO_MATCHING_HISTORY'),
    ]:
        response = schema.execute_sync(QUERY, variable_values={
            'sun': conditions.sunlight, 'soil': conditions.soil, 'zone': conditions.growing_zone,
        }, context_value=graphql_context)
        assert not response.errors
        assert response.data['plantRecommendation'] == {'status': expected, 'recommendation': None}


# A failure after writing conditions must roll back rather than leave a partially saved edit.
def test_failed_conditions_persistence_rolls_back(trial, monkeypatch, *, actor):
    original = GrowingTrial.save

    # Raise after a real model write to verify transaction rollback.
    def fail_after_write(self, *args, **kwargs):
        original(self, *args, **kwargs)
        raise RuntimeError('write failed')

    monkeypatch.setattr(GrowingTrial, 'save', fail_after_write)
    with pytest.raises(RuntimeError):
        update_growing_trial_conditions(trial_id=trial.pk, sunlight='shade', soil='clay', growing_zone=8, actor=actor)
    trial.refresh_from_db()
    assert (trial.sunlight, trial.soil, trial.growing_zone) == (None, None, None)


# Editing written results preserves ratings unless the user replaces or explicitly clears them.
def test_graphql_result_preserves_replaces_and_clears_rating(trial, *, actor, graphql_context):
    complete_growing_trial(trial_id=trial.pk, end_date=date(2020, 2, 1), result_summary='', time_zone='UTC', outcome_rating=5, actor=actor)
    mutation = '''mutation($id: ID!, $rating: Int) {
      updateGrowingTrialResult(id: $id, endDate: "2020-02-01", resultSummary: "corrected", timeZone: "UTC", outcomeRating: $rating) {
        outcomeRating resultSummary
      }
    }'''
    omitted = schema.execute_sync(mutation, variable_values={'id': str(trial.pk)}, context_value=graphql_context)
    assert not omitted.errors
    assert omitted.data['updateGrowingTrialResult']['outcomeRating'] == 5
    assert omitted.data['updateGrowingTrialResult']['resultSummary'] == 'corrected'
    replaced = schema.execute_sync(mutation, variable_values={'id': str(trial.pk), 'rating': 4}, context_value=graphql_context)
    assert not replaced.errors
    assert replaced.data['updateGrowingTrialResult']['outcomeRating'] == 4
    trial.refresh_from_db()
    assert trial.outcome_rating == 4
    cleared = schema.execute_sync(mutation, variable_values={'id': str(trial.pk), 'rating': None}, context_value=graphql_context)
    assert not cleared.errors
    assert cleared.data['updateGrowingTrialResult']['outcomeRating'] is None
    trial.refresh_from_db()
    assert trial.outcome_rating is None


# Different plant records sharing a name must not pool sparse histories into a false recommendation.
def test_identical_plant_names_are_not_merged(trial, *, actor):
    other = Plant.objects.create(name=trial.plant.name, owner=actor)
    for plant, count in [(trial.plant, 2), (other, 1)]:
        for _ in range(count):
            GrowingTrial.objects.create(
                plant=plant, container=trial.container, status='completed',
                start_date=date(2020, 1, 1), start_method='seed', end_date=date(2020, 2, 1),
                sunlight='full_sun', soil='loamy', growing_zone=7, outcome_rating=5,
             owner=actor)
    assert recommend_plant(CONDITIONS, actor=actor).status.name == 'INSUFFICIENT_HISTORY'


# Rejecting a rating on an abandoned trial must also preserve its previously saved result.
def test_abandoned_trial_cannot_receive_rating_through_result_edit(trial, *, actor):
    from apps.growing_trials.services import abandon_growing_trial

    abandon_growing_trial(trial_id=trial.pk, end_date=date(2020, 2, 1), result_summary='Ended', time_zone='UTC', actor=actor)
    original = GrowingTrial.objects.values().get(pk=trial.pk)
    with pytest.raises(ValueError, match='Only completed'):
        update_growing_trial_result(trial_id=trial.pk, end_date=date(2020, 2, 1), result_summary='Changed', time_zone='UTC', outcome_rating=1, actor=actor)
    assert GrowingTrial.objects.values().get(pk=trial.pk) == original
