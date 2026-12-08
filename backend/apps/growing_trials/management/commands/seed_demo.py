# Provide the management command and fictional records used to demonstrate trial lifecycles and
# journals.

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.containers.models import Container
from apps.growing_trials.models import GrowingTrial, GrowingTrialStatus
from apps.growing_trials.services import (
    abandon_growing_trial,
    complete_growing_trial,
    start_growing_trial,
)
from apps.journal.services import create_journal_event
from apps.plants.models import Plant


# Describe repeatable fictional trial scenarios; day offsets are measured backward from the seed
# command reference date.
DEMO_TRIALS = [
    {
        'plant': 'Genovese Basil',
        'container': 'Kitchen Windowsill Pot',
        'care_notes': (
            'Provide 6 hours of bright light daily. Keep soil lightly moist, not '
            'waterlogged. Thin seedlings after true leaves appear and pinch '
            'growing tips once plants are established. Protect from cold drafts.'
        ),
        'status': 'active',
        'start_days_ago': 12,
        'start_method': 'seed',
        'events': [
            ('planted', 12, 'Sowed basil seeds 1/4 inch deep in fresh seed-starting mix. Placed the pot in the sunny kitchen window.'),
            ('germinated', 7, 'Eight seedlings have emerged. Removed the humidity cover and rotated the pot toward the light.'),
            ('watered', 4, 'Top layer of soil felt dry. Watered gently at the base until excess water drained into the saucer.'),
            ('general_observation', 2, 'First true leaves are appearing. Seedlings are green and upright; no signs of damping off.'),
            ('general_observation', 1, 'Tallest seedling measures 3 cm. Planning to thin crowded seedlings after the next set of leaves.'),
        ],
    },
    {
        'plant': 'Cherry Tomato',
        'container': 'Patio Grow Bag',
        'care_notes': (
            'Grow in full sun with a support cage. Check moisture daily and water '
            'deeply when the top inch is dry. Feed according to the fertilizer '
            'label after establishment. Inspect leaf undersides for pests.'
        ),
        'status': 'active',
        'start_days_ago': 10,
        'start_method': 'seedling_transplant',
        'events': [
            ('planted', 10, 'Transplanted a healthy nursery seedling into a 10-gallon grow bag. Installed a tomato cage and watered thoroughly.'),
            ('watered', 8, 'Soil was dry an inch below the surface. Watered slowly at the base; foliage stayed dry.'),
            ('fertilized', 5, 'Applied a diluted vegetable fertilizer according to label directions after confirming new growth.'),
            ('pruned', 2, 'Removed two lower leaves touching the soil and secured the main stem loosely to the cage.'),
            ('general_observation', 0, 'Plant is 28 cm tall with healthy new growth. No wilting or visible pests; first flower buds are forming.'),
        ],
    },
    {
        'plant': 'Buttercrunch Lettuce',
        'container': 'Raised Bed A',
        'care_notes': (
            'Choose a cool location with morning sun and afternoon shade. Sow '
            'shallowly and maintain even moisture. Thin to 8 inches apart. '
            'Harvest outer leaves early and watch for slugs.'
        ),
        'status': 'planned',
        'events': [],
    },
    {
        'plant': 'French Breakfast Radish',
        'container': 'Balcony Planter',
        'care_notes': (
            'Direct sow in loose soil about 1/2 inch deep. Thin to 2 inches '
            'apart and keep moisture consistent. Avoid excess nitrogen. '
            'Check roots frequently as they approach harvest size.'
        ),
        'status': 'completed',
        'start_days_ago': 45,
        'start_method': 'seed',
        'end_days_ago': 3,
        'result_summary': (
            'Harvested 14 crisp radishes from 18 seeds. Consistent watering '
            'produced the best roots; two crowded plants stayed undersized. '
            'Next trial: thin earlier and sow a second batch two weeks later.'
        ),
        'events': [
            ('planted', 45, 'Direct sowed 18 radish seeds in two short rows. Labeled the planter and watered with a fine spray.'),
            ('germinated', 40, 'Sixteen seedlings emerged. Germination was even across both rows.'),
            ('general_observation', 34, 'Thinned crowded seedlings to roughly 2 inches apart. Roots are beginning to swell.'),
            ('watered', 15, 'Watered thoroughly after a dry afternoon. Added a light mulch to reduce moisture swings.'),
            ('harvested', 3, 'Harvested 14 radishes. Most roots were 4-5 cm long, crisp, and mildly peppery; two remained undersized.'),
        ],
    },
    {
        'plant': 'Cilantro',
        'container': 'Terracotta Herb Pot',
        'care_notes': (
            'Prefer cool weather and morning sun. Use a deep pot with good '
            'drainage and keep soil evenly moist. Provide afternoon shade '
            'in warm conditions. Sow successive batches for a steady harvest.'
        ),
        'status': 'abandoned',
        'start_days_ago': 30,
        'start_method': 'seed',
        'end_days_ago': 6,
        'result_summary': (
            'Ended the trial after heat stress caused premature bolting. '
            'The terracotta pot dried too quickly in afternoon sun. '
            'Retry in a deeper container with afternoon shade and closer '
            'moisture monitoring.'
        ),
        'events': [
            ('planted', 30, 'Sowed cilantro seeds in a terracotta pot. Set the pot near the patio railing for morning light.'),
            ('germinated', 22, 'Ten seedlings emerged. Growth is slower than the basil but leaves look healthy.'),
            ('watered', 17, 'Pot dried faster than expected during warm weather. Watered at the base and checked drainage.'),
            ('problem_noticed', 10, 'Several plants developed tall central stems and narrow leaves after hot afternoons; likely early bolting.'),
            ('general_observation', 6, 'Most plants are bolting despite moving the pot into shade. Ending this trial and recording lessons for the next sowing.'),
        ],
    },
]


# Load repeatable fictional gardening examples through the domain services.
class Command(BaseCommand):
    help = 'Add fictional demo trials for an existing account without replacing its data.'

    # Require a target account and offer the optional recommendation examples.
    def add_arguments(self, parser):
        parser.add_argument('--username', required=True)
        parser.add_argument('--recommendations', action='store_true')

    # Add examples to an existing account, rolling back database writes on failure.
    @transaction.atomic
    def handle(self, *args, **options):
        from django.contrib.auth import get_user_model
        from django.core.management.base import CommandError
        try:
            actor = get_user_model().objects.get(username=options['username'])
        except get_user_model().DoesNotExist as exc:
            raise CommandError('Account not found. Create the account first.') from exc
        if options['recommendations']:
            return self.seed_recommendations(actor)
        today = timezone.now().date()
        created = 0
        for spec in DEMO_TRIALS:
            plant = Plant.objects.filter(owner=actor, name=spec['plant']).order_by('pk').first()
            if plant is None:
                plant = Plant.objects.create(
                    owner=actor, name=spec['plant'], care_notes=spec['care_notes']
                )
            container = (
                Container.objects.filter(owner=actor, name=spec['container']).order_by('pk').first()
            )
            if container is None:
                container = Container.objects.create(owner=actor, name=spec['container'])

            # Keep trials already used or edited during a recording unchanged.
            if GrowingTrial.objects.filter(plant=plant, container=container).exists():
                self.stdout.write(f'Skipped existing: {plant.name} in {container.name}')
                continue

            trial = GrowingTrial.objects.create_planned(plant, container, actor=actor)
            if spec['status'] != GrowingTrialStatus.PLANNED:
                trial = start_growing_trial(
                    actor=actor,
                    trial_id=trial.pk,
                    start_date=today - timedelta(days=spec['start_days_ago']),
                    start_method=spec['start_method'],
                    time_zone='UTC',
                )
                for event_type, days_ago, note in spec['events']:
                    create_journal_event(
                        actor=actor,
                        trial_id=trial.pk,
                        event_type=event_type,
                        event_date=today - timedelta(days=days_ago),
                        note=note,
                        time_zone='UTC',
                    )
                if spec['status'] in (
                    GrowingTrialStatus.COMPLETED,
                    GrowingTrialStatus.ABANDONED,
                ):
                    end_trial = (
                        complete_growing_trial
                        if spec['status'] == GrowingTrialStatus.COMPLETED
                        else abandon_growing_trial
                    )
                    trial = end_trial(
                        actor=actor,
                        trial_id=trial.pk,
                        end_date=today - timedelta(days=spec['end_days_ago']),
                        result_summary=spec['result_summary'],
                        time_zone='UTC',
                    )
            created += 1
            self.stdout.write(f'Created: {plant.name} in {container.name} ({trial.status})')

        self.stdout.write(self.style.SUCCESS(f'Created {created} demo growing trials.'))

    # Map example IDs to new owned rows instead of loading fixed database IDs.
    def seed_recommendations(self, actor):
        import json
        from pathlib import Path
        if Plant.objects.filter(owner=actor, name__startswith='[Fictional demo]').exists():
            self.stdout.write('Fictional recommendation examples already present; no changes made.')
            return
        examples = json.loads((Path(__file__).resolve().parents[2] / 'demo_recommendations.json').read_text())

        # These maps refer only to this import. Model saves still validate that
        # each trial and its newly created relations belong to the chosen account.
        plants, containers = {}, {}
        for example in examples:
            fields = {key: value for key, value in example['fields'].items() if key not in ('created_at', 'updated_at')}
            if example['model'] == 'plants.plant':
                plants[example['pk']] = Plant.objects.create(owner=actor, **fields)
            elif example['model'] == 'containers.container':
                containers[example['pk']] = Container.objects.create(owner=actor, **fields)
            else:
                fields['plant'] = plants[fields['plant']]
                fields['container'] = containers[fields['container']]
                GrowingTrial.objects.create(owner=actor, **fields)
        self.stdout.write('Created fictional recommendation examples for the selected account.')
