from datetime import timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.containers.models import Container
from apps.growing_trials.models import GrowingTrial
from apps.growing_trials.services import GrowingTrialTransitionError
from apps.journal.models import JournalEvent
from apps.plants.models import Plant
from apps.tasks.services import generate_weekly_tasks


# Run the demonstration data command with captured console output.
def seed(actor):
    call_command('seed_demo', username=actor.username, stdout=StringIO())


@pytest.mark.django_db
def test_seed_demo_creates_valid_video_dataset(actor):
    seed(actor)

    assert Plant.objects.count() == 5
    assert Container.objects.count() == 5
    assert GrowingTrial.objects.count() == 5
    assert JournalEvent.objects.count() == 20
    assert GrowingTrial.objects.filter(status='active').count() == 2
    assert GrowingTrial.objects.filter(status='planned').count() == 1
    assert GrowingTrial.objects.filter(status='completed').count() == 1
    assert GrowingTrial.objects.filter(status='abandoned').count() == 1
    assert all(plant.care_notes for plant in Plant.objects.all())

    today = timezone.now().date()
    for trial in GrowingTrial.objects.all():
        trial.full_clean()
        for event in trial.journal_events.all():
            event.full_clean()
            assert trial.start_date <= event.event_date <= today
            if trial.end_date:
                assert event.event_date <= trial.end_date
        if trial.end_date:
            assert trial.result_summary

    tasks = [task for day in generate_weekly_tasks(time_zone='UTC', actor=actor).days for task in day.tasks]
    assert any('sprouts' in task.text for task in tasks)
    assert any('transplanting' in task.text for task in tasks)
    assert any('care notes' in task.text for task in tasks)


@pytest.mark.django_db
def test_seed_demo_rerun_preserves_edits_and_does_not_duplicate(actor):
    seed(actor)
    plant = Plant.objects.get(name='Genovese Basil')
    plant.care_notes = 'Updated during the video.'
    plant.save()
    trial = GrowingTrial.objects.get(plant=plant)
    trial.start_date -= timedelta(days=1)
    trial.save()
    event = trial.journal_events.first()
    event.note = 'An observation edited during recording.'
    event.save()
    trial_values = list(GrowingTrial.objects.order_by('pk').values())
    event_values = list(JournalEvent.objects.order_by('pk').values())

    seed(actor)

    plant.refresh_from_db()
    assert plant.care_notes == 'Updated during the video.'
    assert Plant.objects.count() == 5
    assert Container.objects.count() == 5
    assert list(GrowingTrial.objects.order_by('pk').values()) == trial_values
    assert list(JournalEvent.objects.order_by('pk').values()) == event_values


@pytest.mark.django_db
def test_seed_demo_preserves_unrelated_records(actor):
    plant = Plant.objects.create(name='Existing Rosemary', care_notes='Keep these notes.', owner=actor)
    container = Container.objects.create(name='Existing Pot', owner=actor)
    existing = GrowingTrial.objects.create_planned(plant, container, actor=actor)

    seed(actor)

    existing.refresh_from_db()
    assert existing.status == 'planned'
    assert existing.plant.care_notes == 'Keep these notes.'
    assert GrowingTrial.objects.count() == 6


@pytest.mark.django_db
def test_seed_demo_rolls_back_if_demo_container_is_occupied(actor):
    plant = Plant.objects.create(name='Existing Rosemary', owner=actor)
    container = Container.objects.create(name='Patio Grow Bag', owner=actor)
    GrowingTrial.objects.create(
        plant=plant,
        container=container,
        status='active',
        start_date=timezone.now().date(),
        start_method='seed',
     owner=actor)

    with pytest.raises(GrowingTrialTransitionError) as error:
        seed(actor)

    assert error.value.code == 'CONTAINER_OCCUPIED'
    assert Plant.objects.count() == 1
    assert Container.objects.count() == 1
    assert GrowingTrial.objects.count() == 1
    assert JournalEvent.objects.count() == 0
