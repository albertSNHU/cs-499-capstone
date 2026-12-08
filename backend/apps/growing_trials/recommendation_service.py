"""Select private trial history without coupling the scoring algorithm to Django."""

from apps.accounts.access import require_actor
from django.db.models import Q

from .models import GrowingTrial
from .recommendations import Conditions, TrialRecord, recommend


# Read matching completed trials from this gardener's history, keeping their plant records private too.
def recommendation_history(conditions: Conditions, *, actor):

    # Filter before scoring so another account cannot affect counts or results.
    return GrowingTrial.objects.for_actor(actor).filter(
        plant__owner=require_actor(actor),
        status='completed',
        growing_zone=conditions.growing_zone,
        outcome_rating__isnull=False,
        sunlight__isnull=False,
        soil__isnull=False,
    ).filter(Q(sunlight=conditions.sunlight) | Q(soil=conditions.soil)).values_list(
        'plant_id', 'status', 'sunlight', 'soil', 'growing_zone', 'outcome_rating',
    ).iterator(chunk_size=1000)


# Use all of this gardener's matching history, not just the trials shown on the current page.
def recommend_plant(conditions: Conditions, *, actor):
    return recommend((TrialRecord(*row) for row in recommendation_history(conditions, actor=actor)), conditions)
