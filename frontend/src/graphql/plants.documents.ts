/** Define the plants GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Define the plants query and its response selection for the typed request helpers. */
export const PLANTS_QUERY = gql`
  query Plants($limit: Int!, $offset: Int!) {
    plants(limit: $limit, offset: $offset) {
      items {
        id
        name
        careNotes
        createdAt
        updatedAt
      }
      hasNextPage
      hasPreviousPage
    }
  }
`;

/** Define the create plant mutation and its response selection for the typed request helpers. */
export const CREATE_PLANT_MUTATION = gql`
  mutation CreatePlant($name: String!, $careNotes: String!) {
    createPlant(name: $name, careNotes: $careNotes) {
      id
      name
      careNotes
      createdAt
      updatedAt
    }
  }
`;

/** Define the edit plant mutation and its response selection for the typed request helpers. */
export const EDIT_PLANT_MUTATION = gql`
  mutation EditPlant($id: ID!, $name: String!, $careNotes: String!) {
    editPlant(id: $id, name: $name, careNotes: $careNotes) {
      id
      name
      careNotes
      createdAt
      updatedAt
    }
  }
`;
