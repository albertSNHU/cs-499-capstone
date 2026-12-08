import { replaceSession, sessionFetch } from "./session";

test("late private responses are rejected after logout", async () => {
  let finish!: (value: Response) => void;
  global.fetch = jest.fn(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  const pending = sessionFetch("/graphql", { method: "POST" });
  replaceSession("");
  finish({ status: 200 } as Response);
  await expect(pending).rejects.toThrow("Session changed");
});
