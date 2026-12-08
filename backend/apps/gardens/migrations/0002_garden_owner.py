"""Replace global uniqueness with one garden per account on a fresh database."""
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    """Replace the shared garden limit with one required owner per garden."""
    dependencies = [('gardens', '0001_initial'), ('plants', '0003_plant_owner'), migrations.swappable_dependency(settings.AUTH_USER_MODEL)]

    # This is a clean-install change, not a backfill of the former shared garden.
    # Required one-to-one ownership replaces the database's global singleton rule.
    operations = [
        migrations.RemoveConstraint(model_name='garden', name='garden_singleton'),
        migrations.RemoveField(model_name='garden', name='singleton_key'),
        migrations.AddField(model_name='garden', name='owner', field=models.OneToOneField(to=settings.AUTH_USER_MODEL, on_delete=django.db.models.deletion.PROTECT)),
    ]
