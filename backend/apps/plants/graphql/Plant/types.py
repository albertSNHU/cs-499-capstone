# Define the plant values exchanged through GraphQL.

import strawberry
import strawberry_django

from apps.plants.models import Plant


# Expose persisted plant fields and related values through GraphQL.
@strawberry_django.type(Plant)
class PlantType:
    id: strawberry.auto
    name: strawberry.auto
    care_notes: strawberry.auto
    created_at: strawberry.auto
    updated_at: strawberry.auto
