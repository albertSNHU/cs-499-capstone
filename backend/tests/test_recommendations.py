from dataclasses import replace

import pytest

from apps.growing_trials.recommendations import (
    Conditions, TrialRecord, RecommendationStatus as Status, recommend,
)


CONDITIONS = Conditions('full_sun', 'loamy', 7)
TRIAL = TrialRecord(1, 'completed', 'full_sun', 'loamy', 7, 4)


# Weighted evidence must produce the worked Basil score and count each trial once.
def test_basil_weighted_example_and_breakdown():
    trials = [replace(TRIAL, outcome_rating=5), TRIAL, replace(TRIAL, soil='sandy', outcome_rating=3)]
    result = recommend(iter(trials), CONDITIONS)
    assert result.status == Status.RECOMMENDED
    assert result.winner.weighted_total == 33
    assert result.winner.total_weight == 8
    assert result.winner.trial_count == 3
    assert result.winner.full_matches == 2
    assert result.winner.different_soil_matches == 1
    assert result.winner.different_sunlight_matches == 0


# Unfinished, incomplete, or unrelated history must not influence a suggestion.
@pytest.mark.parametrize('changes', [
    {'status': 'planned'}, {'status': 'active'}, {'status': 'abandoned'},
    {'sunlight': None}, {'soil': None}, {'growing_zone': None}, {'outcome_rating': None},
    {'growing_zone': 8}, {'sunlight': 'shade', 'soil': 'clay'},
], ids=['planned', 'active', 'abandoned', 'missing-sunlight', 'missing-soil',
        'missing-zone', 'missing-rating', 'wrong-zone', 'neither-category-matches'])
def test_ineligible_records_are_excluded(changes):
    result = recommend([replace(TRIAL, **changes)] * 3, CONDITIONS)
    assert result.status == Status.NO_MATCHING_HISTORY


# Both partial-match directions count as one trial with the correct evidence weight.
@pytest.mark.parametrize(('changes', 'field', 'weight'), [
    ({}, 'full_matches', 3),
    ({'soil': 'clay'}, 'different_soil_matches', 2),
    ({'sunlight': 'shade'}, 'different_sunlight_matches', 2),
], ids=['full-match', 'different-soil', 'different-sunlight'])
def test_partial_matches_count_as_trials(changes, field, weight):
    result = recommend([replace(TRIAL, **changes)] * 3, CONDITIONS)
    assert result.winner.trial_count == 3
    assert result.winner.total_weight == weight * 3
    assert getattr(result.winner, field) == 3


# A suggestion needs three trials and an exact score of at least three, not just good sparse history.
@pytest.mark.parametrize(('ratings', 'status'), [
    ([5, 5], Status.INSUFFICIENT_HISTORY),
    ([3, 3, 3], Status.RECOMMENDED), ([1, 2, 5], Status.POOR_RESULTS),
], ids=['below-minimum', 'exact-minimum-and-threshold', 'poor-results'])
def test_minimum_evidence_and_threshold(ratings, status):
    assert recommend([replace(TRIAL, outcome_rating=rating) for rating in ratings], CONDITIONS).status == status


# Display rounding must never promote poor evidence into a qualifying result.
def test_below_threshold_is_not_rounded_into_qualification():
    trials = [replace(TRIAL, outcome_rating=3)] * 99 + [replace(TRIAL, outcome_rating=2)]
    assert recommend(trials, CONDITIONS).status == Status.POOR_RESULTS


# Enough poor evidence takes precedence over a different plant's sparse good history.
def test_mixed_history_precedence():
    trials = [replace(TRIAL, outcome_rating=1)] * 3 + [replace(TRIAL, plant_id=2, outcome_rating=5)]
    assert recommend(trials, CONDITIONS).status == Status.POOR_RESULTS
    assert recommend([], CONDITIONS).status == Status.NO_MATCHING_HISTORY


# Score, evidence count, then numeric ID select the same winner regardless of input direction.
@pytest.mark.parametrize(('left', 'right', 'winner'), [
    ([5, 5, 4], [4, 4, 4, 4], 10),
    ([4, 4, 4], [4, 4, 4, 4], 2),
    ([4, 4, 4], [4, 4, 4], 2),
], ids=['higher-score', 'more-evidence', 'smaller-numeric-id'])
def test_score_count_and_numeric_id_ties(left, right, winner):
    trials = [replace(TRIAL, plant_id=10, outcome_rating=rating) for rating in left]
    trials += [replace(TRIAL, plant_id=2, outcome_rating=rating) for rating in right]
    for ordered in (trials, list(reversed(trials))):
        assert recommend(ordered, CONDITIONS).winner.plant_id == winner


# Visually identical rounded scores must still select the genuinely better history.
def test_close_scores_are_compared_before_rounding():
    trials = [replace(TRIAL, plant_id=1)] * 100
    trials += [replace(TRIAL, plant_id=2)] * 99 + [replace(TRIAL, plant_id=2, outcome_rating=5)]
    assert recommend(trials, CONDITIONS).winner.plant_id == 2


# Invalid or incomplete requests must fail rather than look like a valid empty history.
@pytest.mark.parametrize('sunlight,soil,zone', [
    ('full_sun', 'loamy', 0), ('full_sun', 'loamy', 14),
    ('full_sun', 'loamy', 7.5), ('full_sun', 'loamy', None),
    ('sun', 'loamy', 7), ('full_sun', 'dirt', 7),
    (None, 'loamy', 7), ('full_sun', None, 7),
], ids=['zone-too-low', 'zone-too-high', 'fractional-zone', 'missing-zone',
        'unsupported-sunlight', 'unsupported-soil', 'missing-sunlight', 'missing-soil'])
def test_request_requires_valid_conditions(sunlight, soil, zone):
    with pytest.raises(ValueError):
        Conditions(sunlight, soil, zone)
