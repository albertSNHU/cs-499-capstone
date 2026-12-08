"""Transport-independent authentication for application services."""

class AuthenticationRequired(Exception):
    """Signal that a private operation needs a signed-in account."""
    code = 'UNAUTHENTICATED'


# Stop here if no gardener is signed in.
def require_actor(actor):
    if actor is None or not actor.is_authenticated:
        raise AuthenticationRequired('Sign in to continue.')
    return actor
