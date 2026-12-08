import pytest
from django.core.exceptions import ValidationError

from apps.plants.models import PLANT_CARE_NOTES_MAX_LENGTH, Plant


@pytest.mark.django_db
def test_plant_can_be_created_with_name_and_care_notes(actor):
    plant = Plant.objects.create(
        name='Radish',
        care_notes='Keep soil evenly moist.',
     owner=actor)

    assert plant.name == 'Radish'
    assert plant.care_notes == 'Keep soil evenly moist.'
    assert plant.created_at is not None
    assert plant.updated_at is not None


@pytest.mark.django_db
def test_plant_can_be_created_without_care_notes(actor):
    plant = Plant.objects.create(name='Lettuce', owner=actor)

    assert plant.care_notes == ''


@pytest.mark.django_db
def test_plant_string_representation_is_name(actor):
    plant = Plant.objects.create(name='Basil', owner=actor)

    assert str(plant) == 'Basil'


@pytest.mark.django_db
def test_plant_save_normalizes_name_and_care_notes(actor):
    plant = Plant.objects.create(
        name='  Basil  ',
        care_notes='  Keep moist  ',
     owner=actor)

    assert plant.name == 'Basil'
    assert plant.care_notes == 'Keep moist'


@pytest.mark.django_db
def test_plant_save_rejects_blank_name(actor):
    plant = Plant(name='   ', owner=actor)

    with pytest.raises(ValidationError):
        plant.save()

    assert Plant.objects.count() == 0


@pytest.mark.django_db
def test_plant_save_rejects_oversized_care_notes(actor):
    plant = Plant(name='Tomato', care_notes='x' * (PLANT_CARE_NOTES_MAX_LENGTH + 1), owner=actor)

    with pytest.raises(ValidationError):
        plant.save()

    assert Plant.objects.count() == 0
