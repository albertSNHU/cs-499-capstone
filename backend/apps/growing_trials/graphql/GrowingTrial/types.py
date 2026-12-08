# Define the growing trial values exchanged through GraphQL.

from enum import Enum

import strawberry
import strawberry_django

from apps.containers.graphql.Container.types import ContainerType
from apps.growing_trials.models import GrowingTrial
from apps.plants.graphql.Plant.types import PlantType


# Expose lifecycle states as GraphQL enum values matching the stored trial statuses.
@strawberry.enum
class GrowingTrialStatusType(Enum):
    PLANNED = 'planned'
    ACTIVE = 'active'
    COMPLETED = 'completed'
    ABANDONED = 'abandoned'


# Distinguish starting from seed from starting with a seedling or transplant.
@strawberry.enum
class GrowingTrialStartMethod(Enum):
    SEED = 'seed'
    SEEDLING_TRANSPLANT = 'seedling_transplant'


# Expose persisted growing trial fields and related values through GraphQL.
@strawberry_django.type(GrowingTrial)
class GrowingTrialType:
    id: strawberry.auto
    plant: PlantType
    container: ContainerType
    start_date: strawberry.auto
    end_date: strawberry.auto
    result_summary: strawberry.auto
    sunlight: strawberry.auto
    soil: strawberry.auto
    growing_zone: strawberry.auto
    outcome_rating: strawberry.auto
    created_at: strawberry.auto
    updated_at: strawberry.auto

    # Convert the stored lifecycle value into the GraphQL status enum.
    @strawberry.field
    def status(self) -> GrowingTrialStatusType:
        return GrowingTrialStatusType(self.status)

    # Convert the stored start method into its GraphQL enum, preserving None for unstarted trials.
    @strawberry.field
    def start_method(self) -> GrowingTrialStartMethod | None:
        if self.start_method is None:
            return None
        return GrowingTrialStartMethod(self.start_method)
