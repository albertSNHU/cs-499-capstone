# Expose condition validation and the account-scoped recommendation service through GraphQL.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry
from graphql import GraphQLError

from apps.growing_trials.recommendation_service import recommend_plant
from apps.growing_trials.recommendations import Conditions, RecommendationStatus
from apps.plants.graphql.Plant.types import PlantType
from apps.plants.models import Plant

RecommendationStatusType = strawberry.enum(RecommendationStatus, name='RecommendationStatus')


# Expose a winning plant, weighted mean, and evidence breakdown to the browser.
@strawberry.type
class PlantRecommendation:
    plant: PlantType
    score: float
    trial_count: int
    full_matches: int
    different_soil_matches: int
    different_sunlight_matches: int


# Return a recommendation status with an optional winning plant payload.
@strawberry.type
class RecommendationOutcome:
    status: RecommendationStatusType
    recommendation: PlantRecommendation | None


@strawberry.type
class RecommendationQueries:

    # Validate requested conditions and return the account's best qualifying plant with evidence
    # counts, or a no-winner status.
    @strawberry.field
    def plant_recommendation(self, info: Info, sunlight: str, soil: str, growing_zone: int) -> RecommendationOutcome:
        try:
            conditions = Conditions(sunlight, soil, growing_zone)
        except ValueError as exc:
            raise GraphQLError(str(exc), extensions={'code': 'INVALID_CONDITIONS'}) from exc
        result = recommend_plant(conditions, actor=actor_from_info(info))
        winner = result.winner
        payload = None
        if winner is not None:

            # Scoring returns an ID, not permission to read a plant. Keep the
            # final lookup scoped as well as the history used for scoring.
            payload = PlantRecommendation(
                plant=Plant.objects.filter(owner=actor_from_info(info)).get(pk=winner.plant_id),
                score=winner.weighted_total / winner.total_weight,
                trial_count=winner.trial_count,
                full_matches=winner.full_matches,
                different_soil_matches=winner.different_soil_matches,
                different_sunlight_matches=winner.different_sunlight_matches,
            )
        return RecommendationOutcome(status=result.status, recommendation=payload)
