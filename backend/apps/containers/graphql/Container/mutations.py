# Expose container writes through the GraphQL boundary.

from strawberry.types import Info
from apps.accounts.graphql import actor_from_info
import strawberry

from apps.containers.graphql.Container.types import ContainerType
from apps.containers.models import Container


@strawberry.type
class ContainerMutations:

    # Create a named container and return its persisted fields. Restrict records to the signed-in
    # account.
    @strawberry.mutation
    def create_container(self, info: Info, name: str) -> ContainerType:
        return Container.objects.create(owner=actor_from_info(info), name=name)

    # Rename an existing container and refresh its modification time; a missing record raises a
    # not-found error. Restrict records to the signed-in account.
    @strawberry.mutation
    def edit_container(self, info: Info, id: strawberry.ID, name: str) -> ContainerType:
        try:
            container = Container.objects.filter(owner=actor_from_info(info)).get(pk=id)
        except Container.DoesNotExist as exc:
            raise ValueError('Container not found') from exc

        container.name = name
        container.save(update_fields=['name', 'updated_at'])
        return container
