"""Breaking clean-install schema; populated legacy databases are unsupported."""
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    """Require an account for every plant without assigning a default owner."""
    dependencies = [('plants', '0002_plant_care_notes_max_length'), migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [migrations.AddField(model_name='plant', name='owner', field=models.ForeignKey(to=settings.AUTH_USER_MODEL, on_delete=django.db.models.deletion.PROTECT))]
