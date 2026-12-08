import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import GardenDesignerPage from "./page";
import { loadGarden, saveGarden } from "@/graphql/gardens";
import {
  type GardenDraft,
  addPlant,
  configureGarden,
  movePlacement,
  removePlacement,
  draftsEqual,
} from "./garden";
import { useGardenDraft } from "./useGardenDraft";
import { listPlants } from "@/graphql/plants";

jest.mock("@/graphql/gardens", () => ({
  loadGarden: jest.fn(),
  saveGarden: jest.fn(),
}));
jest.mock("@/graphql/plants", () => ({ listPlants: jest.fn() }));
jest.mock("@mantine/notifications", () => ({
  notifications: { show: jest.fn(), update: jest.fn(), hide: jest.fn() },
}));

const plant = {
  id: "1",
  name: "Basil",
  careNotes: "",
  createdAt: "",
  updatedAt: "",
};
const saved: GardenDraft = {
  name: "Kitchen",
  widthCells: 3,
  heightCells: 2,
  placements: [{ id: "existing", plant, x: 0, y: 0 }],
};

/** Render the garden designer test view with its required Mantine provider and fixture inputs. */
function renderPage() {
  return render(
    <MantineProvider>
      <GardenDesignerPage />
    </MantineProvider>,
  );
}

/** Activate the named button in the rendered garden editor. */
function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** Render the garden editor and wait for its plant palette. */
async function openEditor() {
  renderPage();
  await screen.findByRole("button", { name: "Basil" });
}

// Recreates the test plant in the next row using page controls.
async function moveDown() {
  click("Basil");
  click("Column 1, row 2: empty");
  click("Column 1, row 1: Basil");
  click("Remove placement");
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(loadGarden).mockResolvedValue(saved);
  jest.mocked(listPlants).mockResolvedValue({
    items: [plant],
    hasNextPage: false,
    hasPreviousPage: false,
  });
  jest.mocked(saveGarden).mockImplementation(async (draft) => draft);
  jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

test("pure edits reject occupied cells and preserve placement identity", () => {
  const added = addPlant(saved, { id: "second", plant, x: 1, y: 0 });
  expect(added.ok).toBe(true);
  if (!added.ok) throw new Error("Expected added placement");
  expect(movePlacement(added.draft, "second", 0, 0).ok).toBe(false);
  const moved = movePlacement(saved, "existing", 0, 1);
  expect(moved.ok).toBe(true);
  if (!moved.ok) throw new Error("Expected moved placement");
  expect(moved.draft.placements[0]).toEqual({ ...saved.placements[0], y: 1 });
  expect(configureGarden(moved.draft, "Kitchen", 3, 1).ok).toBe(false);
  expect(removePlacement(saved, "existing")).toEqual({
    ok: true,
    draft: { ...saved, placements: [] },
  });
  expect(
    draftsEqual(added.draft, {
      ...added.draft,
      placements: [...added.draft.placements]
        .reverse()
        .map((p) => ({ ...p, plant: { ...p.plant, name: "Renamed" } })),
    }),
  ).toBe(true);
  expect(saved.placements[0].y).toBe(0);
});

test("shrinking cannot exclude a placement", async () => {
  await openEditor();
  await moveDown();
  click("Garden settings");
  fireEvent.change(await screen.findByLabelText(/Height \(cells\)/), {
    target: { value: "1" },
  });
  click("Apply name and dimensions");
  expect(notifications.show).toHaveBeenCalledWith(
    expect.objectContaining({
      message: expect.stringContaining("before resizing"),
      color: "red",
    }),
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  click("Cancel");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(
    screen.getByRole("button", { name: "Column 1, row 2: Basil" }),
  ).toBeInTheDocument();
});

test("discard restores the saved placement", async () => {
  await openEditor();
  await moveDown();
  click("Discard Changes");
  expect(window.confirm).toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Column 1, row 1: Basil" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Column 1, row 2: empty" }),
  ).toBeInTheDocument();
});

test("removal saves an empty placement list", async () => {
  await openEditor();
  click("Column 1, row 1: Basil");
  click("Remove placement");
  click("Save garden");
  await waitFor(() =>
    expect(saveGarden).toHaveBeenCalledWith({ ...saved, placements: [] }),
  );
});

test("editing and duplicate saves are disabled during a save", async () => {
  let finish!: (draft: GardenDraft) => void;
  jest.mocked(saveGarden).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await openEditor();
  await moveDown();
  click("Save garden");
  expect(screen.getByRole("button", { name: "Save garden" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Basil" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Garden settings" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Column 1, row 2: Basil" }),
  ).toBeDisabled();
  await act(async () => finish(saved));
});

test("failed save preserves draft and permits retry", async () => {
  jest
    .mocked(saveGarden)
    .mockRejectedValueOnce(
      new Error("Save failed. Your draft is preserved; try Save again."),
    );
  await openEditor();
  await moveDown();
  click("Save garden");
  await waitFor(() =>
    expect(notifications.update).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Save failed"),
        color: "red",
      }),
    ),
  );
  expect(
    screen.getByRole("button", { name: "Column 1, row 2: Basil" }),
  ).toBeInTheDocument();
  click("Save garden");
  await waitFor(() =>
    expect(notifications.update).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Garden saved.", color: "green" }),
    ),
  );
  expect(saveGarden).toHaveBeenCalledTimes(2);
});

test("save uses canonical server response as the clean snapshot", async () => {
  jest
    .mocked(saveGarden)
    .mockResolvedValueOnce({ ...saved, name: "Canonical", placements: [] });
  await openEditor();
  await moveDown();
  click("Save garden");
  await screen.findByRole("heading", { name: "Canonical" });
  expect(screen.getByRole("button", { name: "Save garden" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Discard Changes" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Column 1, row 2: empty" }),
  ).toBeInTheDocument();
  click("Garden settings");
  expect(await screen.findByLabelText(/Garden name/)).toHaveValue("Canonical");
});

test("load failure is not setup and can be retried", async () => {
  jest
    .mocked(loadGarden)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(null);
  renderPage();
  await screen.findByText("Garden could not be loaded");
  expect(screen.queryByLabelText(/Garden name/)).not.toBeInTheDocument();
  click("Retry loading garden");
  await screen.findByText("Set up your garden");
});

test("new draft is not persisted and discard returns to setup", async () => {
  jest.mocked(loadGarden).mockResolvedValueOnce(null);
  renderPage();
  await screen.findByText("Set up your garden");
  click("Set up your garden");
  fireEvent.change(await screen.findByLabelText(/Garden name/), {
    target: { value: "New" },
  });
  fireEvent.change(screen.getByLabelText(/Width \(cells\)/), {
    target: { value: "2" },
  });
  fireEvent.change(screen.getByLabelText(/Height \(cells\)/), {
    target: { value: "2" },
  });
  click("Create draft");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await screen.findByRole("grid");
  expect(saveGarden).not.toHaveBeenCalled();
  click("Discard Changes");
  expect(screen.getByText("Set up your garden")).toBeInTheDocument();
});

test("palette automatically includes plants beyond the first page", async () => {
  jest
    .mocked(listPlants)
    .mockResolvedValueOnce({
      items: Array.from({ length: 20 }, (_, index) => ({
        ...plant,
        id: String(index + 1),
        name: index === 0 ? "Basil" : `Plant ${index + 1}`,
      })),
      hasNextPage: true,
      hasPreviousPage: false,
    })
    .mockResolvedValueOnce({
      items: [{ ...plant, id: "21", name: "Mint" }],
      hasNextPage: false,
      hasPreviousPage: true,
    });
  await openEditor();
  await screen.findByRole("button", { name: "Mint" });
  expect(screen.getByRole("button", { name: "Basil" })).toBeInTheDocument();
  expect(listPlants).toHaveBeenLastCalledWith(20, 20);
});

test("empty palette explains how to add plants", async () => {
  jest.mocked(listPlants).mockResolvedValueOnce({
    items: [],
    hasNextPage: false,
    hasPreviousPage: false,
  });
  renderPage();
  await screen.findByText(/No plants yet/);
  expect(screen.getByRole("link", { name: "Manage plants" })).toHaveAttribute(
    "href",
    "/plants",
  );
});

test("public operations are blocked immediately during saving", async () => {
  let finish!: (draft: GardenDraft) => void;
  jest.mocked(saveGarden).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result } = renderHook(() => useGardenDraft());
  await waitFor(() => expect(result.current.status).toBe("ready"));
  act(() => result.current.selectPlacement("existing"));
  jest.mocked(notifications.show).mockClear();
  act(() => {
    void result.current.save();
    expect(result.current.configure("Blocked", 2, 2)).toBe(false);
    result.current.remove();
    result.current.place(plant, 1, 1);
    result.current.move("existing", 1, 1);
    result.current.selectPlant(plant);
    result.current.clearSelection();
    result.current.discard();
    void result.current.save();
  });
  expect(result.current.draft).toEqual(saved);
  expect(result.current.selection).toEqual({ placementId: "existing" });
  expect(saveGarden).toHaveBeenCalledTimes(1);
  expect(notifications.show).toHaveBeenCalledTimes(1);
  expect(notifications.show).toHaveBeenCalledWith(
    expect.objectContaining({ message: "Saving..." }),
  );
  await act(async () => finish(saved));
});

test("new persistent IDs replace temporary selection and survive the next save", async () => {
  const { result } = renderHook(() => useGardenDraft());
  await waitFor(() => expect(result.current.status).toBe("ready"));
  act(() => result.current.place(plant, 1, 1));
  const temporary = result.current.draft!.placements.find((p) => p.isNew)!;
  act(() => result.current.selectPlacement(temporary.id));
  jest.mocked(saveGarden).mockImplementationOnce(async (draft) => ({
    ...draft,
    placements: draft.placements.map((p) =>
      p.isNew ? { ...p, id: "server-id", clientId: p.id, isNew: undefined } : p,
    ),
  }));
  await act(async () => {
    await result.current.save();
  });
  expect(result.current.selection).toEqual({ placementId: "server-id" });
  act(() => result.current.move("server-id", 0, 1));
  await act(async () => {
    await result.current.save();
  });
  expect(
    result.current.draft!.placements.filter((p) => p.id === "server-id"),
  ).toHaveLength(1);
  expect(result.current.dirty).toBe(false);
});

test("late saves after private-tree unmount cannot publish notifications", async () => {
  let finish!: (draft: GardenDraft) => void;
  jest.mocked(saveGarden).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result, unmount } = renderHook(() => useGardenDraft());
  await waitFor(() => expect(result.current.status).toBe("ready"));
  act(() => {
    void result.current.save();
  });
  unmount();
  jest.mocked(notifications.show).mockClear();
  await act(async () => {
    finish(saved);
  });
  expect(notifications.show).not.toHaveBeenCalled();
});

test("settings restored to starting values are clean and cancel resets reopening", async () => {
  await openEditor();
  click("Garden settings");
  const name = await screen.findByLabelText(/Garden name/);
  fireEvent.change(name, { target: { value: "Changed" } });
  const pending = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(pending);
  expect(pending.defaultPrevented).toBe(true);
  fireEvent.change(name, { target: { value: "Kitchen" } });
  const clean = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(clean);
  expect(clean.defaultPrevented).toBe(false);
  fireEvent.change(name, { target: { value: "Cancelled" } });
  click("Cancel");
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  click("Garden settings");
  expect(await screen.findByLabelText(/Garden name/)).toHaveValue("Kitchen");
});
