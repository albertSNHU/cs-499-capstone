/** Define the containers GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Define the containers query and its response selection for the typed request helpers. */
export const CONTAINERS_QUERY = gql`
  query Containers {
    containers {
      id
      name
      createdAt
      updatedAt
    }
  }
`;

/** Define the create container mutation and its response selection for the typed request helpers. */
export const CREATE_CONTAINER_MUTATION = gql`
  mutation CreateContainer($name: String!) {
    createContainer(name: $name) {
      id
      name
      createdAt
      updatedAt
    }
  }
`;

/** Define the edit container mutation and its response selection for the typed request helpers. */
export const EDIT_CONTAINER_MUTATION = gql`
  mutation EditContainer($id: ID!, $name: String!) {
    editContainer(id: $id, name: $name) {
      id
      name
      createdAt
      updatedAt
    }
  }
`;
