# Assemble the feature queries and mutations into the Strawberry GraphQL schema.

import strawberry
from apps.growing_trials.graphql.recommendations import RecommendationQueries
from apps.gardens.graphql.mutations import GardenMutations
from apps.gardens.graphql.queries import GardenQueries

from apps.containers.graphql.Container.mutations import ContainerMutations
from apps.containers.graphql.Container.queries import ContainerQueries
from apps.growing_trials.graphql.GrowingTrial.mutations import GrowingTrialMutations
from apps.growing_trials.graphql.GrowingTrial.queries import GrowingTrialQueries
from apps.journal.graphql.JournalEvent.mutations import JournalEventMutations
from apps.journal.graphql.JournalEvent.queries import JournalEventQueries
from apps.plants.graphql.Plant.mutations import PlantMutations
from apps.plants.graphql.Plant.queries import PlantQueries
from apps.tasks.graphql.WeeklyTask.queries import WeeklyTaskQueries


# Compose the application's read fields and public health marker into the GraphQL root.
@strawberry.type
class Query(
    RecommendationQueries,
    GardenQueries,
    ContainerQueries,
    GrowingTrialQueries,
    JournalEventQueries,
    PlantQueries,
    WeeklyTaskQueries,
):

    # Return the public readiness marker without querying application records.
    @strawberry.field
    def health(self) -> str:
        return 'ok'


# Compose application write fields into the GraphQL mutation root.
@strawberry.type
class Mutation(
    GardenMutations,
    ContainerMutations,
    GrowingTrialMutations,
    JournalEventMutations,
    PlantMutations,
):
    pass


# Compose the registered read and write roots into the application GraphQL schema.
schema = strawberry.Schema(query=Query, mutation=Mutation)
