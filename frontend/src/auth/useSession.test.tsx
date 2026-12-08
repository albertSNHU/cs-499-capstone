import { act, renderHook, waitFor } from "@testing-library/react";
import { useSession } from "./useSession";
import { sessionGeneration } from "./session";

jest.mock("@mantine/notifications", () => ({
  notifications: { clean: jest.fn() },
}));
const user = { id: "one", username: "gardener" };

// Build a session response for a confirmed identity or failed account action.
const snapshot = (identity: typeof user | null, ok = true) =>
  ({
    ok,
    json: async () => ({
      user: identity,
      csrfToken: "csrf",
      error: "Logout failed",
    }),
  }) as Response;

// Let each race test choose exactly when a pending session response resolves.
function deferred() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue(snapshot(user));
});

test.each(["login", "logout"] as const)(
  "background events cannot override pending %s",
  async (action) => {
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    const oldCheck = deferred();

    // Let a background check finish during an explicit account transition.
    // Its older identity must not restore the private page while that is pending.
    jest.mocked(fetch).mockReturnValueOnce(oldCheck.promise);
    act(() => {
      void result.current.refresh();
    });
    const transition = deferred();
    jest.mocked(fetch).mockReturnValueOnce(transition.promise);
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.act(action, "gardener", "secret");
    });
    expect(result.current.status).toBe("transitioning");
    expect(result.current.user).toBeNull();
    const calls = jest.mocked(fetch).mock.calls.length;
    act(() => {
      window.dispatchEvent(new Event("pageshow"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetch).toHaveBeenCalledTimes(calls);
    await act(async () => {
      oldCheck.resolve(snapshot(user));
    });
    expect(result.current.status).toBe("transitioning");
    const finalUser =
      action === "logout" ? null : { id: "two", username: "replacement" };
    jest.mocked(fetch).mockResolvedValue(snapshot(finalUser));
    await act(async () => {
      transition.resolve(snapshot(finalUser));
      await pending;
    });
    expect(result.current.user).toEqual(finalUser);
  },
);

test("late pre-login check cannot overwrite a completed login", async () => {
  const stale = deferred();
  jest.mocked(fetch).mockReturnValueOnce(stale.promise);
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  await act(async () => {
    await result.current.act("login", "gardener", "secret");
  });
  await act(async () => {
    stale.resolve(snapshot(null));
  });
  expect(result.current.user).toEqual(user);
});

test("failed logout reconciles with the server instead of claiming anonymous", async () => {
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current.status).toBe("authenticated"));
  jest.mocked(fetch).mockResolvedValueOnce(snapshot(null, false));
  const started = sessionGeneration();
  await act(async () => {
    await result.current.act("logout", "", "");
  });
  expect(result.current.user).toEqual(user);
  expect(result.current.error).toBe("Logout failed");
  expect(sessionGeneration()).toBeGreaterThan(started);
});

test("same-account checks retain the private tree key; cross-tab changes replace it", async () => {
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current.status).toBe("authenticated"));
  const epoch = result.current.epoch;
  await act(async () => {
    await result.current.refresh();
  });
  expect(result.current.epoch).toBe(epoch);
  jest
    .mocked(fetch)
    .mockResolvedValue(snapshot({ id: "two", username: "other" }));
  await act(async () => {
    window.dispatchEvent(
      new StorageEvent("storage", { key: "gardening-session-change" }),
    );
  });
  expect(result.current.user?.id).toBe("two");
  expect(result.current.epoch).toBeGreaterThan(epoch);
});

test("initialization failure never exposes private pages", async () => {
  jest.mocked(fetch).mockRejectedValue(new Error("Offline"));
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current.error).toBe("Offline"));
  expect(result.current.status).toBe("checking");
  expect(result.current.user).toBeNull();
});

test("expiration hides private state until the anonymous server check completes", async () => {
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current.status).toBe("authenticated"));
  const check = deferred();
  jest.mocked(fetch).mockReturnValueOnce(check.promise);
  act(() => {
    window.dispatchEvent(new Event("session-expired"));
  });
  expect(result.current.status).toBe("checking");
  expect(result.current.user).toBeNull();
  await act(async () => {
    check.resolve(snapshot(null));
  });
  expect(result.current.status).toBe("anonymous");
  expect(result.current.error).toContain("expired");
});

test("unavailable storage does not turn successful login into a failure", async () => {
  const storage = jest
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new Error("disabled");
    });
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current.status).toBe("authenticated"));
  await act(async () => {
    await result.current.act("login", "gardener", "secret");
  });
  expect(result.current.user).toEqual(user);
  expect(result.current.error).toBe("");
  storage.mockRestore();
});
