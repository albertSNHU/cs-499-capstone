/** Extend session-aware HTTP requests with GraphQL authentication-error detection. */

import {
  assertCurrentSession,
  expireSession,
  sessionFetch,
  sessionGeneration,
} from "@/auth/session";

// GraphQL can report lost authentication with HTTP 200. Only the structured
// error code signals expiration; a plant name or ordinary message must not.
export async function graphqlSessionFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
) {
  const started = sessionGeneration();
  const response = await sessionFetch(input, init);
  let envelope;
  try {
    envelope = await response.clone().json();
  } catch {
    assertCurrentSession(started);
    return response;
  }
  assertCurrentSession(started);
  if (
    Array.isArray(envelope?.errors) &&
    envelope.errors.some(
      (error: { extensions?: { code?: unknown } } | null) =>
        error?.extensions?.code === "UNAUTHENTICATED",
    )
  ) {
    expireSession();
    throw new Error("Your session expired. Sign in again.");
  }
  return response;
}
