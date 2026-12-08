/** Provide a signed-in session stub for browser scenarios that exercise private pages. */

import { test as base } from "@playwright/test";

// Existing mocked-page scenarios start with a known authenticated session.
export const test = base.extend<{ authenticatedSession: void }>({
  authenticatedSession: [
    async ({ page }, use) => {
      await page.route("**/api/session/", (route) =>
        route.fulfill({
          json: {
            user: { id: "1", username: "test-gardener" },
            csrfToken: "test-csrf",
          },
        }),
      );
      await use();
    },
    { auto: true },
  ],
});
