# Expose plant writes through the GraphQL boundary.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry
from django.core.exceptions import ValidationError

from apps.plants.graphql.Plant.types import PlantType
from apps.plants.models import (
    PLANT_CARE_NOTES_MAX_LENGTH_MESSAGE,
    PLANT_NAME_MAX_LENGTH_MESSAGE,
    PLANT_NAME_REQUIRED_MESSAGE,
    Plant,
)

# Prefer these known plant validation messages when translating Django errors for GraphQL.
SAFE_VALIDATION_MESSAGES = {
    PLANT_NAME_REQUIRED_MESSAGE,
    PLANT_NAME_MAX_LENGTH_MESSAGE,
    PLANT_CARE_NOTES_MAX_LENGTH_MESSAGE,
}


# Prefer a recognized plant validation message and otherwise expose the first validation message
# as a ValueError.
def _raise_safe_validation_error(error: ValidationError):
    if hasattr(error, 'message_dict'):
        messages = [
            message for values in error.message_dict.values() for message in values
        ]
    else:
        messages = error.messages

    safe_message = next(
        (message for message in messages if message in SAFE_VALIDATION_MESSAGES),
        messages[0],
    )

    raise ValueError(safe_message) from error


@strawberry.type
class PlantMutations:

    # Save a plant with normalized name and care notes, translating model validation into a
    # caller-facing error. Restrict records to the signed-in account.
    @strawberry.mutation
    def create_plant(self, info: Info, name: str, care_notes: str = '') -> PlantType:
        plant = Plant(owner=actor_from_info(info), name=name, care_notes=care_notes)

        try:
            plant.save()
        except ValidationError as exc:
            _raise_safe_validation_error(exc)

        return plant

    # Update a plant's normalized name and care notes, reporting missing records and invalid
    # fields to the caller. Restrict records to the signed-in account.
    @strawberry.mutation
    def edit_plant(
        self, info: Info,
        id: strawberry.ID,
        name: str,
        care_notes: str = '',
    ) -> PlantType:
        try:
            plant = Plant.objects.filter(owner=actor_from_info(info)).get(pk=id)
        except Plant.DoesNotExist as exc:
            raise ValueError('Plant not found') from exc

        plant.name = name
        plant.care_notes = care_notes

        try:
            plant.save(update_fields=['name', 'care_notes', 'updated_at'])
        except ValidationError as exc:
            _raise_safe_validation_error(exc)

        return plant
