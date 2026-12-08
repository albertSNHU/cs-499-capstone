# Expose the signed-in account's container list through GraphQL.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry

from apps.containers.graphql.Container.types import ContainerType
from apps.containers.models import Container


@strawberry.type
class ContainerQueries:

    # Return containers in ascending ID order, or an empty collection when none exist. Restrict
    # records to the signed-in account.
    @strawberry.field
    def containers(self, info: Info) -> list[ContainerType]:
        return Container.objects.filter(owner=actor_from_info(info)).order_by('id')
