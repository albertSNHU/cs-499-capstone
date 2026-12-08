# Share the supported growing conditions, rating labels, and validation rules across trial writes
# and scoring.

# Keep stored sunlight keys aligned with the labels accepted by trial validation and
# recommendation inputs.
SUNLIGHT_CHOICES = {
    'full_sun': 'Full sun',
    'partial_sun_shade': 'Partial sun/shade',
    'shade': 'Shade',
}

# Keep stored soil keys aligned with the labels accepted by trial validation and recommendation
# inputs.
SOIL_CHOICES = {
    'sandy': 'Sandy',
    'silty': 'Silty',
    'clay': 'Clay',
    'loamy': 'Loamy',
    'potting_mix': 'Potting mix',
}

# Interpret completed-trial ratings as integers from 1 (failed) through 5 (did very well).
RATING_LABELS = {1: 'Failed', 2: 'Struggled', 3: 'Did okay', 4: 'Did well', 5: 'Did very well'}

# Distinguish an omitted condition patch from an explicit null that clears the field.
UNSET = object()


# Validate supported sunlight and soil values and integer zones from 1 through 13. Missing values
# are allowed unless required is true.
def validate_conditions(sunlight=None, soil=None, growing_zone=None, *, required=False):
    for field, value, choices in (
        ('Sunlight', sunlight, SUNLIGHT_CHOICES),
        ('Soil', soil, SOIL_CHOICES),
    ):
        if value is None and not required:
            continue
        if not isinstance(value, str) or value not in choices:
            raise ValueError(f'{field} must be one of the supported choices.')
    if growing_zone is None and not required:
        return
    if type(growing_zone) is not int or not 1 <= growing_zone <= 13:
        raise ValueError('Growing zone must be a whole number from 1 through 13.')


# Allow an absent rating, or an integer from 1 through 5 only for a completed trial.
def validate_rating(rating, status):
    if rating is None:
        return
    if type(rating) is not int or rating not in RATING_LABELS:
        raise ValueError('Outcome rating must be a whole number from 1 through 5.')
    if status != 'completed':
        raise ValueError('Only completed Growing Trials can have an outcome rating.')
