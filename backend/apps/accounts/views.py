"""Django owns password validation, password hashing, and session rotation."""

import json

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.forms import UserCreationForm
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST


# Tell the browser who's signed in and give it the token needed to submit changes.
def session_data(request):
    return {
        'user': {'id': str(request.user.pk), 'username': request.user.username}
        if request.user.is_authenticated else None,
        'csrfToken': get_token(request),
    }


def csrf_failure(request, reason=''):
    return JsonResponse({'error': 'Security token expired. Refresh and try again.'}, status=403)


@never_cache
@require_GET
def current_session(request):
    return JsonResponse(session_data(request))


# Handle signup, login, and logout. Creating an account also signs the gardener in.
@never_cache
@require_POST
def account_action(request, action):
    if action not in ('signup', 'login', 'logout'):
        return JsonResponse({'error': 'Not found.'}, status=404)
    if action == 'logout':
        logout(request)
        return JsonResponse(session_data(request))
    try:
        values = json.loads(request.body)
        username, password = values.get('username'), values.get('password')
        if not isinstance(username, str) or not isinstance(password, str):
            raise ValueError
    except (ValueError, AttributeError):
        return JsonResponse({'error': 'Username and password are required.'}, status=400)
    if action == 'signup':
        form = UserCreationForm(data={'username': username, 'password1': password, 'password2': password})
        if not form.is_valid():
            return JsonResponse({'error': ' '.join(message for errors in form.errors.values() for message in errors)}, status=400)

        # A concurrent registration still gets the same useful duplicate-name error.
        from django.db import IntegrityError, transaction
        try:
            with transaction.atomic():
                user = form.save()
        except IntegrityError:
            return JsonResponse({'error': 'A user with that username already exists.'}, status=400)
    else:
        user = authenticate(request, username=username, password=password)
        if user is None:
            return JsonResponse({'error': 'Username or password is incorrect.'}, status=400)
    login(request, user)

    # Login rotates the token; return the replacement for the next unsafe request.
    return JsonResponse(session_data(request))
