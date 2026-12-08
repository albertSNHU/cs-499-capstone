/** Construct GraphQL clients for the configured application endpoint. */

import { GraphQLClient } from "graphql-request";
import { graphqlSessionFetch } from "./sessionFetch";

/** Create a GraphQL client using the configured endpoint, resolving relative browser URLs against the current origin. */
export function createGraphqlClient() {
  const endpoint = process.env.NEXT_PUBLIC_GRAPHQL_ENDPOINT ?? "/graphql";
  const resolvedEndpoint =
    typeof window !== "undefined" && endpoint.startsWith("/")
      ? new URL(endpoint, window.location.origin).toString()
      : endpoint;

  return new GraphQLClient(resolvedEndpoint, { fetch: graphqlSessionFetch });
}
