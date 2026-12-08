// Defines garden data and editing rules without depending on the screen or server.

/** Pair a catalog plant ID with the name displayed in the garden editor. */
export type PlantSummary = { id: string; name: string };

/** Represent one plant in a zero-based garden cell, including temporary identity before its first save. */
export type Placement = {
  id: string;

  // Response-only correlation for a new row; never proof of record ownership.
  clientId?: string | null;
  isNew?: boolean;
  plant: PlantSummary;
  x: number;
  y: number;
};

/** Define the garden name and rectangular dimensions measured in cells. */
export type GardenMetadata = {
  name: string;
  widthCells: number;
  heightCells: number;
};

/** Combine garden metadata with the complete editable placement collection. */
export type GardenDraft = GardenMetadata & { placements: Placement[] };

/** Return either an accepted replacement draft or a validation message without mutating the input. */
export type EditResult =
  { ok: true; draft: GardenDraft } | { ok: false; message: string };

/** Validate a trimmed name and dimensions from 1 through 20 cells, refusing to crop existing placements. */
export function configureGarden(
  draft: GardenDraft | null,
  name: string,
  widthCells: number,
  heightCells: number,
): EditResult {
  if (
    !name.trim() ||
    name.trim().length > 255 ||
    [widthCells, heightCells].some(
      (size) => !Number.isInteger(size) || size < 1 || size > 20,
    )
  ) {
    return {
      ok: false,
      message: "Enter a name and whole-number dimensions from 1 to 20.",
    };
  }
  if (draft?.placements.some((p) => p.x >= widthCells || p.y >= heightCells)) {
    return {
      ok: false,
      message:
        "Move or remove placements outside the new dimensions before resizing.",
    };
  }
  return {
    ok: true,
    draft: {
      name: name.trim(),
      widthCells,
      heightCells,
      placements: draft?.placements ?? [],
    },
  };
}

/** Reject noninteger, out-of-bounds, or occupied cells while excluding the placement being moved. */
function destinationError(
  draft: GardenDraft,
  x: number,
  y: number,
  movingId?: string,
) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= draft.widthCells ||
    y >= draft.heightCells
  ) {
    return "Choose a cell inside the garden.";
  }
  if (
    draft.placements.some((p) => p.x === x && p.y === y && p.id !== movingId)
  ) {
    return "That cell is occupied. Choose an empty cell.";
  }
}

/** Return a new draft with a uniquely identified placement in an empty in-bounds cell. */
export function addPlant(draft: GardenDraft, placement: Placement): EditResult {
  const message = destinationError(draft, placement.x, placement.y);
  if (message) return { ok: false, message };
  if (draft.placements.some((p) => p.id === placement.id))
    return { ok: false, message: "Placement IDs must be unique." };
  return {
    ok: true,
    draft: { ...draft, placements: [...draft.placements, placement] },
  };
}

/** Return a new draft with an existing placement moved to a valid unoccupied cell. */
export function movePlacement(
  draft: GardenDraft,
  id: string,
  x: number,
  y: number,
): EditResult {
  if (!draft.placements.some((p) => p.id === id))
    return { ok: false, message: "Choose an existing placement." };
  const message = destinationError(draft, x, y, id);
  if (message) return { ok: false, message };
  return {
    ok: true,
    draft: {
      ...draft,
      placements: draft.placements.map((p) =>
        p.id === id ? { ...p, x, y } : p,
      ),
    },
  };
}

/** Return a new draft without the identified placement, or an error if it is missing. */
export function removePlacement(draft: GardenDraft, id: string): EditResult {
  if (!draft.placements.some((p) => p.id === id))
    return { ok: false, message: "Choose an existing placement." };
  return {
    ok: true,
    draft: {
      ...draft,
      placements: draft.placements.filter((p) => p.id !== id),
    },
  };
}

/** Serialize layout-relevant fields in stable placement-ID order for dirty-state comparison. */
function snapshot(draft: GardenDraft | null) {
  if (!draft) return "null";

  // Placement order and display names are not layout edits.
  return JSON.stringify({
    name: draft.name,
    widthCells: draft.widthCells,
    heightCells: draft.heightCells,
    placements: draft.placements
      .map(({ id, plant, x, y }) => ({ id, plantId: plant.id, x, y }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
}

/** Compare layout content while ignoring placement order, display names, and response-only metadata. */
export function draftsEqual(
  left: GardenDraft | null,
  right: GardenDraft | null,
) {
  return snapshot(left) === snapshot(right);
}
