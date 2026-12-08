# Rank plants from completed trial history using weighted condition matches and deterministic tie-
# breaking.

from dataclasses import dataclass
from enum import Enum
from typing import Iterable

from .conditions import validate_conditions, validate_rating


# Hold validated, immutable sunlight, soil, and growing-zone inputs for a recommendation.
@dataclass(frozen=True)
class Conditions:
    sunlight: str
    soil: str
    growing_zone: int

    # Reject incomplete or unsupported recommendation conditions at construction time.
    def __post_init__(self):
        validate_conditions(self.sunlight, self.soil, self.growing_zone, required=True)


# Carry the history fields needed by the scorer without depending on Django models.
@dataclass(frozen=True)
class TrialRecord:
    plant_id: int
    status: str
    sunlight: str | None
    soil: str | None
    growing_zone: int | None
    outcome_rating: int | None


# Distinguish a winner from absent, insufficient, or below-threshold historical evidence.
class RecommendationStatus(Enum):
    RECOMMENDED = 'recommended'
    NO_MATCHING_HISTORY = 'no_matching_history'
    INSUFFICIENT_HISTORY = 'insufficient_history'
    POOR_RESULTS = 'poor_results'


# Accumulate weighted ratings and match counts for one plant without rounding the score.
@dataclass
class PlantScore:
    plant_id: int
    weighted_total: int = 0
    total_weight: int = 0
    trial_count: int = 0
    full_matches: int = 0
    different_soil_matches: int = 0
    different_sunlight_matches: int = 0

    # Require at least three matching trials and an unrounded weighted mean of at least three.
    @property
    def qualifies(self):
        return self.trial_count >= 3 and self.weighted_total >= 3 * self.total_weight


# Pair the selection status with a winning score, or None when no plant qualifies.
@dataclass(frozen=True)
class RecommendationResult:
    status: RecommendationStatus
    winner: PlantScore | None = None


# Accumulate completed, valid, rated trials by plant within the requested zone. Exact sunlight-
# and-soil matches weigh three; single-condition matches weigh two.
def aggregate_trials(trials: Iterable[TrialRecord], conditions: Conditions) -> dict[int, PlantScore]:
    groups: dict[int, PlantScore] = {}
    for trial in trials:
        if trial.status != 'completed' or any(value is None for value in (
            trial.sunlight, trial.soil, trial.growing_zone, trial.outcome_rating,
        )):
            continue
        try:
            validate_conditions(trial.sunlight, trial.soil, trial.growing_zone)
            validate_rating(trial.outcome_rating, trial.status)
        except ValueError:
            continue
        same_sunlight = trial.sunlight == conditions.sunlight
        same_soil = trial.soil == conditions.soil
        if trial.growing_zone != conditions.growing_zone or not (same_sunlight or same_soil):
            continue
        score = groups.get(trial.plant_id)
        if score is None:
            score = groups[trial.plant_id] = PlantScore(trial.plant_id)
        weight = 3 if same_sunlight and same_soil else 2
        score.weighted_total += trial.outcome_rating * weight
        score.total_weight += weight
        score.trial_count += 1
        score.full_matches += int(same_sunlight and same_soil)
        score.different_soil_matches += int(same_sunlight and not same_soil)
        score.different_sunlight_matches += int(same_soil and not same_sunlight)
    return groups


# Return a positive value when the left score wins, comparing exact weighted means before trial
# counts and lower numeric plant IDs.
def compare_scores(left: PlantScore, right: PlantScore) -> int:

    # Compare scores before rounding so close results stay in the right order.
    difference = left.weighted_total * right.total_weight - right.weighted_total * left.total_weight
    return difference or left.trial_count - right.trial_count or right.plant_id - left.plant_id


# Choose the highest qualifying score or distinguish absent, insufficient, and poor history. Three
# or more matches for any plant take precedence over insufficient history.
def select_recommendation(groups: dict[int, PlantScore]) -> RecommendationResult:
    if not groups:
        return RecommendationResult(RecommendationStatus.NO_MATCHING_HISTORY)
    winner = None
    has_history = False
    for score in groups.values():
        has_history |= score.trial_count >= 3
        if score.qualifies and (winner is None or compare_scores(score, winner) > 0):
            winner = score
    if winner is not None:
        return RecommendationResult(RecommendationStatus.RECOMMENDED, winner)
    return RecommendationResult(
        RecommendationStatus.POOR_RESULTS if has_history else RecommendationStatus.INSUFFICIENT_HISTORY,
    )


# Score the supplied history against the requested conditions and return the winning plant or an
# explanatory status.
def recommend(trials: Iterable[TrialRecord], conditions: Conditions) -> RecommendationResult:
    return select_recommendation(aggregate_trials(trials, conditions))
