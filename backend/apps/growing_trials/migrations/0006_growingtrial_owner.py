"""No backfill: this breaking update requires a fresh application database."""
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    """Require trial owners after the related plants and containers gain owners."""
    dependencies = [('growing_trials', '0005_growingtrial_growing_zone_and_more'), ('plants', '0003_plant_owner'), ('containers', '0002_container_owner'), migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [migrations.AddField(model_name='growingtrial', name='owner', field=models.ForeignKey(to=settings.AUTH_USER_MODEL, on_delete=django.db.models.deletion.PROTECT))]
