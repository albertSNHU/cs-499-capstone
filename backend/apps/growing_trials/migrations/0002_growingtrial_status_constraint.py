# Restrict the initial trial schema to planned status at this point in migration history.

from django.db import migrations, models


# Restrict the initial trial schema to planned status at this point in migration history.
class Migration(migrations.Migration):
    dependencies = [
        ('growing_trials', '0001_initial'),
    ]

    operations = [
        migrations.AddConstraint(
            model_name='growingtrial',
            constraint=models.CheckConstraint(
                condition=models.Q(status__in=['planned']),
                name='growing_trial_valid_status',
            ),
        ),
    ]
