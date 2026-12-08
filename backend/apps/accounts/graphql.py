"""Translate request authentication at the GraphQL boundary."""

from graphql import GraphQLError
from .access import AuthenticationRequired, require_actor


# Get the signed-in gardener, or tell the browser it needs to ask them to sign in.
def actor_from_info(info):
    request = info.context.request if hasattr(info.context, 'request') else info.context['request']
    try:
        return require_actor(request.user)
    except AuthenticationRequired as exc:
        raise GraphQLError(str(exc), extensions={'code': exc.code}) from exc
