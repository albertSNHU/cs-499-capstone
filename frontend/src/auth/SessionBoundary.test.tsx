import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { MantineProvider } from "@mantine/core";
import SessionBoundary from "./SessionBoundary";
import { expireSession, replaceSession, sessionGeneration } from "./session";

const privateUnmount = jest.fn();

// Represent private page state and record when the session boundary removes it.
function PrivatePage() {
  useEffect(() => () => privateUnmount(), []);
  return <div>Private garden draft</div>;
}

beforeEach(() => {
  privateUnmount.mockClear();
  replaceSession("");
});

test("does not render private content while the session is unknown", () => {
  global.fetch = jest.fn(() => new Promise<Response>(() => {}));
  render(<MantineProvider><SessionBoundary><PrivatePage /></SessionBoundary></MantineProvider>);
  expect(screen.queryByText("Private garden draft")).not.toBeInTheDocument();
});

test("logout unmounts private drafts and invalidates pending work before the request completes", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ user: { id: "1", username: "first" }, csrfToken: "csrf" }) })
    .mockImplementationOnce(() => new Promise<Response>(() => {}));
  render(<MantineProvider><SessionBoundary><PrivatePage /></SessionBoundary></MantineProvider>);
  await screen.findByText("Private garden draft");
  const before = sessionGeneration();
  fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  expect(screen.queryByText("Private garden draft")).not.toBeInTheDocument();
  expect(privateUnmount).toHaveBeenCalled();
  expect(sessionGeneration()).toBeGreaterThan(before);
});

test("expiration clears private content and explains how to continue", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ user: { id: "1", username: "first" }, csrfToken: "csrf" }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ user: null, csrfToken: "replacement" }) });
  render(<MantineProvider><SessionBoundary><PrivatePage /></SessionBoundary></MantineProvider>);
  await screen.findByText("Private garden draft");
  act(() => expireSession());
  await waitFor(() => expect(screen.queryByText("Private garden draft")).not.toBeInTheDocument());
  expect(screen.getByText("Your session expired. Sign in again.")).toBeInTheDocument();
});
