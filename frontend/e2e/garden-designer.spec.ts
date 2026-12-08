import { expect, type Page } from "@playwright/test";
import { test } from "./session";

const plant = { id: "1", name: "Basil" };
const layout = {
  name: "Kitchen",
  widthCells: 3,
  heightCells: 2,
  placements: [{ id: "existing", plant, x: 0, y: 0 }],
};

test.beforeEach(async ({ page }) => {
  let saved = layout;
  await page.route("**/graphql", async (route) => {
    const { query, variables } = route.request().postDataJSON();
    let data;
    if (query.includes("SaveGarden")) {
      saved = {
        ...variables.input,
        placements: variables.input.placements.map(
          (p: {
            id: string | null;
            clientId: string;
            x: number;
            y: number;
          }) => ({ ...p, id: p.id ?? `saved-${p.clientId}`, plant }),
        ),
      };
      data = { saveGarden: saved };
    } else if (query.includes("query Garden")) data = { garden: saved };
    else
      data = {
        plants: { items: [plant], hasNextPage: false, hasPreviousPage: false },
      };
    await route.fulfill({ json: { data } });
  });
  await page.goto("/plants");
  await page.getByRole("link", { name: "Garden Designer" }).click();
  await expect(page.getByRole("grid")).toBeVisible();
});

/** Click the named garden control with the delay used by browser interaction tests. */
async function choose(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click({ delay: 100 });
}

/** Move the pointer from the named plant or placement to a destination cell while dragging. */
async function drag(page: Page, sourceName: string, targetName: string) {
  const source = page.getByRole("button", { name: sourceName, exact: true });
  const target = page.getByRole("button", { name: targetName, exact: true });
  await source.hover();
  await page.mouse.down();
  const from = (await source.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2);
  await target.hover();
  await page.mouse.up();
}

/** Drag the fixture placement down one cell and verify its destination. */
async function moveDown(page: Page) {
  await drag(page, "Column 1, row 1: Basil", "Column 1, row 2: empty");
  await expect(
    page.getByRole("button", { name: "Column 1, row 2: Basil" }),
  ).toBeVisible();
}

test("existing placements drag with mouse and retain their identity", async ({
  page,
}) => {
  const source = page.getByRole("button", { name: "Column 1, row 1: Basil" });
  const target = page.getByRole("button", { name: "Column 3, row 2: empty" });
  await target.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const end = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await target.hover();
  await expect(target.locator("..")).toHaveClass(/dropTarget/);
  await page.mouse.up();
  await expect(
    page.getByRole("button", { name: "Column 1, row 1: empty" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Column \d, row \d: Basil/ }),
  ).toHaveCount(1);
  const request = page.waitForRequest(
    (request) =>
      request.url().endsWith("/graphql") &&
      request.postDataJSON().query.includes("SaveGarden"),
  );
  await page.getByRole("button", { name: "Save garden" }).click({ delay: 100 });
  expect((await request).postDataJSON().variables.input.placements).toEqual([
    { id: "existing", clientId: "existing", plantId: "1", x: 2, y: 1 },
  ]);
  await expect(page.getByText("Garden saved.")).toBeVisible();
});

test("mouse movement rejects occupied cells", async ({ page }) => {
  await choose(page, "Basil");
  await choose(page, "Column 2, row 1: empty");
  await drag(page, "Column 1, row 1: Basil", "Column 2, row 1: Basil");
  await expect(
    page.getByText("That cell is occupied. Choose an empty cell."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Column 1, row 1: Basil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Column 2, row 1: Basil" }),
  ).toBeVisible();
});

test("drag places on release, rejects occupied cells, and cancels outside", async ({
  page,
}) => {
  const source = page.getByRole("button", { name: "Basil", exact: true });
  const target = page.getByRole("button", { name: "Column 3, row 2: empty" });
  await target.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 12,
  });
  await target.hover();
  await expect(target).toBeVisible();
  await expect(target.locator("..")).toHaveClass(/dropTarget/);
  await page.mouse.up();
  await expect(
    page.getByRole("button", { name: "Column 3, row 2: Basil" }),
  ).toBeVisible();
  const occupied = page.getByRole("button", { name: "Column 1, row 1: Basil" });
  await source.hover();
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2);
  await occupied.hover();
  await expect(occupied.locator("..")).toHaveClass(/dropBlocked/);
  await page.mouse.up();
  await expect(
    page.getByText("That cell is occupied. Choose an empty cell."),
  ).toBeVisible();
  await source.hover();
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 10, from.y + from.height / 2);
  await page
    .getByRole("heading", { name: "Garden Designer", exact: true })
    .hover();
  await page.mouse.up();
  await expect(
    page.getByRole("button", { name: /Column \d, row \d: Basil/ }),
  ).toHaveCount(2);

  // Dragging briefly blocks clicks to prevent accidental selections.
  await page.getByRole("button", { name: "Save garden" }).click({ delay: 100 });
  await expect(page.getByText("Garden saved.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Column 3, row 2: Basil" }),
  ).toBeVisible();
});

test("adds repeated plants with mouse clicks", async ({ page }) => {
  await choose(page, "Basil");
  await choose(page, "Column 2, row 1: empty");
  await choose(page, "Column 3, row 1: empty");
  await expect(
    page.getByRole("button", { name: /Column \d, row 1: Basil/ }),
  ).toHaveCount(3);
});

test("moves with mouse dragging and removes without movement buttons", async ({
  page,
}) => {
  await moveDown(page);
  await expect(page.getByRole("button", { name: /^Move / })).toHaveCount(0);
  await expect(page.getByText(/Drag a plant from the list/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Column 1, row 2: Basil" }),
  ).toBeVisible();
  await choose(page, "Remove placement");
  await expect(
    page.getByRole("button", { name: "Column 1, row 2: empty" }),
  ).toBeVisible();
});

test("saved placement survives reload", async ({ page }) => {
  await moveDown(page);
  await choose(page, "Save garden");
  await expect(page.getByText("Garden saved.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Column 1, row 2: Basil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Column 1, row 1: empty" }),
  ).toBeVisible();
});

for (const destination of ["link", "back", "reload"] as const) {
  test(`dirty ${destination} navigation permits staying`, async ({ page }) => {
    await moveDown(page);
    const warning = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.type()).toBe("beforeunload");
      await dialog.dismiss();
    });
    if (destination === "link")
      await page
        .getByRole("link", { name: "Manage plants" })
        .click({ noWaitAfter: true });
    else
      await page.evaluate((action) => {
        if (action === "back") history.back();
        else location.reload();
      }, destination);
    await warning;
    await expect(page).toHaveURL(/garden-designer/);
    await expect(
      page.getByRole("button", { name: "Column 1, row 2: Basil" }),
    ).toBeVisible();
  });
}

test("20x20 grid scrolls without overflowing the page", async ({
  page,
}, testInfo) => {
  await choose(page, "Garden settings");
  await page.getByLabel("Width (cells)").fill("20");
  await page.getByLabel("Height (cells)").fill("20");
  await choose(page, "Apply name and dimensions");
  await expect(page.getByRole("gridcell")).toHaveCount(400);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const cell = await page
    .getByRole("button", { name: "Column 1, row 1: Basil" })
    .boundingBox();
  expect(cell!.width).toBeGreaterThanOrEqual(44);
  expect(cell!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({
    path: testInfo.outputPath("garden-designer.png"),
    fullPage: true,
  });
});
