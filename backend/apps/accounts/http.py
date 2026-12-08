"""HTTP translation for expected application authentication failures."""

from django.http import JsonResponse
from .access import AuthenticationRequired, require_actor


# Return a sign-in error if there's no active account; otherwise let the request continue.
def authentication_error(actor):
    try:
        require_actor(actor)
    except AuthenticationRequired as exc:
        return JsonResponse({'error': {'code': exc.code, 'message': str(exc)}}, status=401)
    return None
