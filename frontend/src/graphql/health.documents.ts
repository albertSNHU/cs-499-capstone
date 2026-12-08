/** Define the health GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Define the health query and its response selection for the typed request helpers. */
export const HEALTH_QUERY = gql`
  query Health {
    health
  }
`;
