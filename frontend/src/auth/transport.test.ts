/** @jest-environment node */
import { GraphQLClient } from "graphql-request";
import { graphqlSessionFetch } from "@/graphql/sessionFetch";
import { replaceSession, sessionFetch, sessionGeneration } from "./session";

beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { origin: "http://localhost" },
      dispatchEvent: jest.fn(),
    },
  });
  replaceSession("csrf");

  // An auth-like word in private content must not be mistaken for an error code.
  global.fetch = jest.fn(
    async () =>
      new Response(
        JSON.stringify({ data: { plant: { name: "UNAUTHENTICATED" } } }),
        { headers: { "Content-Type": "application/json", "X-Trace": "kept" } },
      ),
  );
});

test("real GraphQL client keeps JSON, Accept and CSRF through the proxy", async () => {
  const started = sessionGeneration();
  const client = new GraphQLClient("http://localhost/graphql", {
    fetch: graphqlSessionFetch,
  });
  await expect(client.request("{ plant { name } }")).resolves.toEqual({
    plant: { name: "UNAUTHENTICATED" },
  });
  const init = jest.mocked(fetch).mock.calls[0][1]!;
  const headers = new Headers(init.headers);
  expect(headers.get("Content-Type")).toBe("application/json");
  expect(headers.get("Accept")).toContain("application/graphql-response+json");
  expect(headers.get("X-CSRFToken")).toBe("csrf");
  expect(sessionGeneration()).toBe(started);
});

test.each([
  new Headers({ Accept: "application/json" }),
  { Accept: "application/json" },
  [["Accept", "application/json"]] as [string, string][],
])(
  "preserves HeadersInit and Request headers with overrides",
  async (headers) => {
    await sessionFetch(
      new Request("http://localhost/graphql", {
        headers: { "X-Original": "yes", Accept: "old" },
      }),
      { headers },
    );
    const sent = new Headers(jest.mocked(fetch).mock.calls[0][1]!.headers);
    expect(sent.get("X-Original")).toBe("yes");
    expect(sent.get("Accept")).toBe("application/json");
  },
);

test("rejects external destinations before sending CSRF", async () => {
  await expect(
    sessionFetch("https://external.example/graphql"),
  ).rejects.toThrow("same-origin");
  expect(fetch).not.toHaveBeenCalled();
});

test.each([401, 403])(
  "HTTP %s has a distinct expiration contract",
  async (status) => {
    jest.mocked(fetch).mockResolvedValue(new Response("denied", { status }));
    const started = sessionGeneration();
    if (status === 401)
      await expect(sessionFetch("/api/upload")).rejects.toThrow("expired");
    else expect((await sessionFetch("/api/upload")).status).toBe(403);
    expect(sessionGeneration()).toBe(started + (status === 401 ? 1 : 0));
  },
);

test.each(["UNAUTHENTICATED", "OTHER"])(
  "only structured auth errors expire: %s",
  async (code) => {
    jest
      .mocked(fetch)
      .mockResolvedValue(
        new Response(JSON.stringify({ errors: [{ extensions: { code } }] })),
      );
    const started = sessionGeneration();
    if (code === "UNAUTHENTICATED")
      await expect(graphqlSessionFetch("/graphql")).rejects.toThrow("expired");
    else expect((await graphqlSessionFetch("/graphql")).status).toBe(200);
    expect(sessionGeneration()).toBe(
      started + (code === "UNAUTHENTICATED" ? 1 : 0),
    );
  },
);

test("session change during body consumption rejects the old response", async () => {
  let finish!: (value: string) => void;
  jest.mocked(fetch).mockResolvedValue({
    status: 200,

    // Delay body consumption until the test has replaced the active session.
    text: () =>
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
  } as Response);
  const pending = sessionFetch("/graphql");
  await Promise.resolve();
  replaceSession("replacement");
  finish("private");
  await expect(pending).rejects.toThrow("Session changed");
});

test.each(["not JSON", ""])(
  "malformed bodies preserve downstream behavior",
  async (body) => {
    jest
      .mocked(fetch)
      .mockResolvedValue(
        new Response(body, { status: 502, headers: { "X-Trace": "kept" } }),
      );
    const response = await graphqlSessionFetch("/graphql");
    expect(response.status).toBe(502);
    expect(response.headers.get("X-Trace")).toBe("kept");
    expect(await response.text()).toBe(body);
  },
);

test("bodyless responses remain bodyless", async () => {
  jest.mocked(fetch).mockResolvedValue(new Response(null, { status: 204 }));
  expect((await sessionFetch("/api/upload")).body).toBeNull();
});
