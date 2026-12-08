/** Define container response shapes and catalog read/write requests. */

import { createGraphqlClient } from "./client";
import {
  CONTAINERS_QUERY,
  CREATE_CONTAINER_MUTATION,
  EDIT_CONTAINER_MUTATION,
} from "./containers.documents";

/** Represent a saved container with its ID, name, and audit timestamps. */
export type GardenContainer = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

type ContainersResponse = {
  containers: GardenContainer[];
};

type CreateContainerResponse = {
  createContainer: GardenContainer;
};

type EditContainerResponse = {
  editContainer: GardenContainer;
};

/** Return the container collection from the GraphQL response. */
export async function listContainers() {
  const client = createGraphqlClient();
  const data = await client.request<ContainersResponse>(CONTAINERS_QUERY);

  return data.containers;
}

/** Save a named container through GraphQL and return its persisted fields. */
export async function createContainer(name: string) {
  const client = createGraphqlClient();
  const data = await client.request<CreateContainerResponse>(
    CREATE_CONTAINER_MUTATION,
    { name },
  );

  return data.createContainer;
}

/** Rename the identified container through GraphQL and return the saved record. */
export async function editContainer(id: string, name: string) {
  const client = createGraphqlClient();
  const data = await client.request<EditContainerResponse>(
    EDIT_CONTAINER_MUTATION,
    { id, name },
  );

  return data.editContainer;
}
