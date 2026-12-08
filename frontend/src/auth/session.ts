// Each session change invalidates requests started under the previous account.
// Checking this counter works even when a transport ignores cancellation.
let generation = 0;
let token = "";

// Read the session version used to detect requests from an earlier account.
export const sessionGeneration = () => generation;

// Read Django's latest token for the next state-changing request.
export const csrfToken = () => token;

// Refresh the CSRF token without invalidating requests for the same account.
export function updateCsrfToken(csrf: string) {
  token = csrf;
}

// Invalidate old requests and install the token for the replacement session.
export function replaceSession(csrf: string) {
  generation += 1;
  token = csrf;
}

// Invalidate private requests and tell the account boundary to recheck the session.
export function expireSession() {
  generation += 1;
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("session-expired"));
}

// Reject work that began before the current session version.
export function assertCurrentSession(started: number) {
  if (started !== generation)
    throw new DOMException("Session changed", "AbortError");
}

// Send a same-origin, uncached request with CSRF and reject stale private responses.
export async function sessionFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
) {
  const started = generation;
  const request =
    typeof Request !== "undefined" && input instanceof Request ? input : null;
  const destination = new URL(
    request ? request.url : String(input),
    window.location.origin,
  );

  // Reject external endpoints before attaching the session's CSRF token.
  if (destination.origin !== window.location.origin)
    throw new Error("Session requests must use the same-origin proxy.");
  const headers = new Headers(request?.headers);
  new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
  headers.set("X-CSRFToken", token);
  const response = await fetch(input, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
    headers,
  });
  assertCurrentSession(started);

  // A forbidden request may be a CSRF failure, not a lost login. Only 401
  // triggers expiration here; GraphQL auth errors are handled separately.
  if (response.status === 401) {
    expireSession();
    throw new Error("Your session expired. Sign in again.");
  }

  // Consume the body before the final generation check, not just the headers.
  const body = await response.text();
  assertCurrentSession(started);
  return new Response([204, 205, 304].includes(response.status) ? null : body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
