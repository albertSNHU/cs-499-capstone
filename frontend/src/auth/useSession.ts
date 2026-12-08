"use client";

/** Synchronize account actions and cross-tab identity changes with the private-page lifecycle. */


import { useEffect, useRef, useState } from "react";
import { notifications } from "@mantine/notifications";
import { csrfToken, replaceSession, updateCsrfToken } from "./session";

/** Carry the confirmed account ID and display username. */
type User = { id: string; username: string };

/** Distinguish checking and account transitions from anonymous or authenticated state. */
type Session =
  | { status: "checking" | "transitioning"; user: null }
  | { status: "anonymous"; user: null }
  | { status: "authenticated"; user: User };

/** Carry the server-confirmed identity and CSRF token from a session response. */
type Snapshot = { user: User | null; csrfToken: string };

// Coordinate account actions, session checks, and invalidation of private page state.
export function useSession() {
  const [state, setState] = useState<Session>({
    status: "checking",
    user: null,
  });
  const [error, setError] = useState("");

  // The boundary uses this value to remount private pages after identity changes.
  const [epoch, setEpoch] = useState(0);
  const identity = useRef<string | null>(null);

  // Session checks have their own ordering so an older check cannot overwrite
  // the result of a newer check or an explicit login/logout action.
  const revision = useRef(0);
  const transitioning = useRef(false);
  const mounted = useRef(false);

  // Hide private content and invalidate work tied to the previous session.
  function invalidate() {

    // Reject pending private requests and hide the private tree immediately,
    // rather than waiting for Django to finish the account operation.
    replaceSession(csrfToken());
    identity.current = null;
    notifications.clean();
    setState({ status: "checking", user: null });
  }

  // Apply Django's confirmed identity and reset private state when it changes.
  function apply(body: Snapshot) {

    // A routine check for the same account keeps its drafts. A changed identity
    // gets a fresh private tree and the CSRF token returned by Django.
    if (identity.current !== (body.user?.id ?? null)) {
      replaceSession(body.csrfToken);
      notifications.clean();
      setEpoch((value) => value + 1);
    } else updateCsrfToken(body.csrfToken);
    identity.current = body.user?.id ?? null;
    setState(
      body.user
        ? { status: "authenticated", user: body.user }
        : { status: "anonymous", user: null },
    );
  }

  // Reconcile browser state with Django while ignoring outdated session checks.
  async function refresh() {

    // Background checks never compete with an account action's result.
    if (transitioning.current) return;
    const current = ++revision.current;
    try {
      const response = await fetch("/api/session/", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok)
        throw new Error("Could not check your session. Refresh to retry.");
      const body: Snapshot = await response.json();
      if (!mounted.current || current !== revision.current) return;
      apply(body);
    } catch (cause) {
      if (mounted.current && current === revision.current)
        setError((cause as Error).message);
    }
  }

  useEffect(() => {
    mounted.current = true;

    // Hide expired private state and fetch a fresh session before allowing access.
    const expired = () => {
      invalidate();
      setError("Your session expired. Sign in again.");
      void refresh();
    };

    // Recheck when returning to a tab or history entry. Another tab may have
    // changed the shared session cookie while this page was inactive.
    const visible = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    // Reconcile shared cookies after another tab reports an account change.
    const changed = (event: StorageEvent) => {
      if (event.key !== "gardening-session-change") return;
      invalidate();
      void refresh();
    };
    window.addEventListener("session-expired", expired);
    window.addEventListener("pageshow", visible);
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", visible);
    void Promise.resolve().then(refresh);
    return () => {
      mounted.current = false;
      revision.current += 1;
      window.removeEventListener("session-expired", expired);
      window.removeEventListener("pageshow", visible);
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", visible);
    };

    // Event handlers use refs so background checks see pending transitions immediately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Submit signup, login, or logout and recover the confirmed server session.
  async function act(
    action: "login" | "signup" | "logout",
    username: string,
    password: string,
  ) {
    if (transitioning.current) return;
    transitioning.current = true;
    const current = ++revision.current;
    invalidate();
    setState({ status: "transitioning", user: null });
    setError("");
    try {

      // Account requests bypass generic expiration recovery so their own result
      // and the final server check decide which account, if any, is signed in.
      const response = await fetch(`/api/accounts/${action}/`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken(),
        },
        body: JSON.stringify({ username, password }),
      });
      const body = await response.json();
      if (!mounted.current || current !== revision.current) return;
      if (!response.ok)
        throw new Error(body.error || "Request failed. Try again.");
      apply(body);

      // Storage can be disabled independently of a successful server operation.
      try {
        localStorage.setItem("gardening-session-change", crypto.randomUUID());
      } catch {

        /* Cross-tab storage is optional. */
      }
    } catch (cause) {
      if (mounted.current && current === revision.current) {
        setError((cause as Error).message);
        setState({ status: "checking", user: null });
      }
    } finally {
      transitioning.current = false;

      // A failed/ambiguous operation must recover from Django, not assume logout.
      if (mounted.current && current === revision.current) await refresh();
    }
  }

  return { ...state, error, epoch, act, setError, refresh };
}
