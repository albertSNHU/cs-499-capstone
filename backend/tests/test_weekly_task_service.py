from datetime import UTC, date, datetime, timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.containers.models import Container
from apps.growing_trials.models import (
    GrowingTrial,
    GrowingTrialStartMethod,
    GrowingTrialStatus,
)
from apps.plants.models import Plant
from apps.tasks.services import (
    INVALID_TIME_ZONE,
    INVALID_TIME_ZONE_MESSAGE,
    WeeklyTaskGenerationError,
    generate_weekly_tasks,
)

REFERENCE = datetime(2026, 8, 19, 12, tzinfo=UTC)


# Create a trial with the requested fixture fields and lifecycle state.
def _create_trial(
    *, actor,
    plant_name='Basil',
    container_name='Bed 1',
    status=GrowingTrialStatus.ACTIVE,
    start_date=date(2026, 8, 1),
    start_method=GrowingTrialStartMethod.SEED,
    care_notes='',
):
    fields = {
        'plant': Plant.objects.create(name=plant_name, care_notes=care_notes, owner=actor),
        'container': Container.objects.create(name=container_name, owner=actor),
        'status': status,
    }
    if status in [GrowingTrialStatus.ACTIVE, GrowingTrialStatus.COMPLETED]:
        fields.update(start_date=start_date, start_method=start_method)
    if status in [GrowingTrialStatus.COMPLETED, GrowingTrialStatus.ABANDONED]:
        fields['end_date'] = date(2026, 8, 18)
    return GrowingTrial.objects.create(**fields, owner=actor)


# Return the scheduled tasks for the requested date from a generated week.
def _tasks(week, scheduled_date):
    day = next(day for day in week.days if day.date == scheduled_date)
    return day.tasks


@pytest.mark.django_db
@pytest.mark.parametrize('weekday', range(7))
def test_week_contains_current_monday_through_sunday_for_every_weekday(weekday, *, actor):
    reference = datetime(2026, 8, 17 + weekday, 12, tzinfo=UTC)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=reference, actor=actor)

    assert week.start_date == date(2026, 8, 17)
    assert week.end_date == date(2026, 8, 23)


@pytest.mark.django_db
@pytest.mark.parametrize(
    ('reference', 'time_zone', 'expected_start', 'expected_end'),
    [
        (
            datetime(2025, 12, 31, 23, 30, tzinfo=UTC),
            'Pacific/Kiritimati',
            date(2025, 12, 29),
            date(2026, 1, 4),
        ),
        (
            datetime(2024, 2, 25, 12, tzinfo=UTC),
            'UTC',
            date(2024, 2, 19),
            date(2024, 2, 25),
        ),
        (
            datetime(2026, 3, 8, 7, 30, tzinfo=UTC),
            'America/Los_Angeles',
            date(2026, 3, 2),
            date(2026, 3, 8),
        ),
        (
            datetime(2026, 11, 1, 8, 30, tzinfo=UTC),
            'America/Los_Angeles',
            date(2026, 10, 26),
            date(2026, 11, 1),
        ),
    ],
)
def test_week_boundaries_follow_browser_calendar_across_calendar_and_dst_edges(
    reference,
    time_zone,
    expected_start,
    expected_end,
*, actor):
    week = generate_weekly_tasks(
        time_zone=time_zone,
        reference_datetime=reference,
     actor=actor)

    assert (week.start_date, week.end_date) == (expected_start, expected_end)


@pytest.mark.django_db
def test_browser_local_date_can_differ_from_server_utc_date(actor):
    reference = datetime(2026, 8, 17, 0, 30, tzinfo=UTC)

    los_angeles = generate_weekly_tasks(
        time_zone='America/Los_Angeles', reference_datetime=reference
    , actor=actor)
    utc = generate_weekly_tasks(time_zone='UTC', reference_datetime=reference, actor=actor)

    assert los_angeles.start_date == date(2026, 8, 10)
    assert utc.start_date == date(2026, 8, 17)


@pytest.mark.django_db
def test_invalid_time_zone_has_stable_error(actor):
    with pytest.raises(WeeklyTaskGenerationError) as error:
        generate_weekly_tasks(time_zone='Not/A_Time_Zone', reference_datetime=REFERENCE, actor=actor)

    assert error.value.code == INVALID_TIME_ZONE
    assert str(error.value) == INVALID_TIME_ZONE_MESSAGE


@pytest.mark.django_db
def test_reference_datetime_must_be_aware(actor):
    with pytest.raises(ValueError, match='timezone-aware'):
        generate_weekly_tasks(
            time_zone='UTC', reference_datetime=datetime(2026, 8, 19, 12)
        , actor=actor)


@pytest.mark.django_db
def test_empty_week_retains_calculated_boundaries_and_omits_all_days(actor):
    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)

    assert week.start_date == date(2026, 8, 17)
    assert week.end_date == date(2026, 8, 23)
    assert week.days == ()


@pytest.mark.django_db
def test_only_active_trials_generate_tasks_and_global_tasks_are_deduplicated(actor):
    active_trials = [_create_trial(container_name=f'Bed {index}', actor=actor) for index in range(2)]
    for index, status in enumerate(
        [
            GrowingTrialStatus.PLANNED,
            GrowingTrialStatus.COMPLETED,
            GrowingTrialStatus.ABANDONED,
        ],
        start=2,
    ):
        _create_trial(container_name=f'Bed {index}', status=status, actor=actor)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)

    assert len(_tasks(week, date(2026, 8, 17))) == len(active_trials)
    assert len(_tasks(week, date(2026, 8, 19))) == 1
    assert len(_tasks(week, date(2026, 8, 22))) == len(active_trials)
    assert len(_tasks(week, date(2026, 8, 23))) == 1
    assert all('Bed 2' not in task.text for day in week.days for task in day.tasks)


@pytest.mark.django_db
@pytest.mark.parametrize(
    ('method', 'age', 'expected_rule'),
    [
        (GrowingTrialStartMethod.SEED, -1, None),
        (GrowingTrialStartMethod.SEED, 0, 'seed-sprouts'),
        (GrowingTrialStartMethod.SEED, 20, 'seed-sprouts'),
        (GrowingTrialStartMethod.SEED, 21, 'seed-sprouts'),
        (GrowingTrialStartMethod.SEED, 22, None),
        (GrowingTrialStartMethod.SEEDLING_TRANSPLANT, -1, None),
        (GrowingTrialStartMethod.SEEDLING_TRANSPLANT, 0, 'transplant-adjustment'),
        (GrowingTrialStartMethod.SEEDLING_TRANSPLANT, 13, 'transplant-adjustment'),
        (GrowingTrialStartMethod.SEEDLING_TRANSPLANT, 14, 'transplant-adjustment'),
        (GrowingTrialStartMethod.SEEDLING_TRANSPLANT, 15, None),
    ],
)
def test_tuesday_age_rules_include_exact_boundary_and_exclude_after_it(
    method,
    age,
    expected_rule,
*, actor):
    tuesday = date(2026, 8, 18)
    _create_trial(start_date=tuesday - timedelta(days=age), start_method=method, actor=actor)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)
    tuesday_days = [day for day in week.days if day.date == tuesday]

    if expected_rule is None:
        assert tuesday_days == []
    else:
        assert len(tuesday_days[0].tasks) == 1
        assert f':{expected_rule}:' in tuesday_days[0].tasks[0].key


@pytest.mark.django_db
@pytest.mark.parametrize(
    ('start_date', 'expected_dates'),
    [
        (
            date(2026, 8, 17),
            [
                date(2026, 8, 17),
                date(2026, 8, 18),
                date(2026, 8, 19),
                date(2026, 8, 20),
                date(2026, 8, 22),
                date(2026, 8, 23),
            ],
        ),
        (
            date(2026, 8, 18),
            [
                date(2026, 8, 18),
                date(2026, 8, 19),
                date(2026, 8, 20),
                date(2026, 8, 22),
                date(2026, 8, 23),
            ],
        ),
        (
            date(2026, 8, 19),
            [
                date(2026, 8, 19),
                date(2026, 8, 20),
                date(2026, 8, 22),
                date(2026, 8, 23),
            ],
        ),
        (
            date(2026, 8, 20),
            [date(2026, 8, 20), date(2026, 8, 22), date(2026, 8, 23)],
        ),
        (date(2026, 8, 23), [date(2026, 8, 23)]),
    ],
)
def test_tasks_are_never_scheduled_before_the_trial_starts(start_date, expected_dates, *, actor):
    _create_trial(start_date=start_date, care_notes='Full sun', actor=actor)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)

    assert [day.date for day in week.days] == expected_dates


@pytest.mark.django_db
def test_care_notes_rule_requires_nonblank_notes_and_prompts_use_both_names(actor):
    _create_trial(
        plant_name='Thai Basil', container_name='Blue Pot', care_notes='Full sun'
    , actor=actor)
    _create_trial(plant_name='Mint', container_name='Green Pot', care_notes='', actor=actor)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)
    thursday_tasks = _tasks(week, date(2026, 8, 20))

    assert len(thursday_tasks) == 1
    assert thursday_tasks[0].text == (
        'Review the care notes for Thai Basil in Blue Pot before deciding whether '
        'it needs anything.'
    )


@pytest.mark.django_db
def test_days_and_trials_have_deterministic_case_insensitive_order(actor):
    third = _create_trial(plant_name='Chard', container_name='beta', actor=actor)
    first = _create_trial(plant_name='zucchini', container_name='Alpha', actor=actor)
    second = _create_trial(plant_name='Basil', container_name='alpha', actor=actor)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)

    assert [day.date for day in week.days] == sorted(day.date for day in week.days)
    assert [task.key.rsplit(':', 1)[-1] for task in week.days[0].tasks] == [
        str(second.id),
        str(first.id),
        str(third.id),
    ]


@pytest.mark.django_db
def test_keys_and_prompts_follow_the_public_contract(actor):
    trial = _create_trial(
        plant_name='Basil',
        container_name='Patio Pot',
        start_date=date(2026, 8, 10),
        care_notes='Keep warm',
     actor=actor)

    week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)
    tasks = [task for day in week.days for task in day.tasks]

    assert [task.key for task in tasks] == [
        f'weekly-task:v1:2026-08-17:soil-moisture:{trial.id}',
        f'weekly-task:v1:2026-08-18:seed-sprouts:{trial.id}',
        'weekly-task:v1:2026-08-19:garden-health',
        f'weekly-task:v1:2026-08-20:care-notes:{trial.id}',
        f'weekly-task:v1:2026-08-22:growth-observation:{trial.id}',
        'weekly-task:v1:2026-08-23:weekly-review',
    ]
    assert tasks[0].text == (
        'Check soil moisture for Basil in Patio Pot. Water only if the top inch '
        'feels dry.'
    )
    assert tasks[-1].text == (
        'Review the changes you noticed across active Growing Trials this week.'
    )


@pytest.mark.django_db
def test_generation_uses_bounded_reads_and_performs_no_writes(actor):
    for index in range(20):
        _create_trial(container_name=f'Bed {index:02}', actor=actor)

    with CaptureQueriesContext(connection) as queries:
        week = generate_weekly_tasks(time_zone='UTC', reference_datetime=REFERENCE, actor=actor)

    assert len(week.days[0].tasks) == 20
    assert len(queries) <= 2
    assert all(query['sql'].lstrip().upper().startswith('SELECT') for query in queries)
