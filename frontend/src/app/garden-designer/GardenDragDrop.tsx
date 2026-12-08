import { useState, type ReactNode } from "react";
import { Card } from "@mantine/core";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Placement, PlantSummary } from "./garden";

/** Identify a palette plant that will create a new placement when dropped. */
type PalettePayload = { kind: "palette"; plant: PlantSummary };

/** Identify an existing placement and its plant during a move. */
type PlacementPayload = {
  kind: "placement";
  plant: PlantSummary;
  placementId: string;
};

/** Identify a drop destination using zero-based integer cell coordinates. */
type CellPayload = { kind: "cell"; x: number; y: number };

/** Describe a palette plant being dragged into the garden. */
export const palettePayload = (plant: PlantSummary): PalettePayload => ({
  kind: "palette",
  plant,
});

/** Describe an existing placement being dragged without changing its identity. */
export const placementPayload = (placement: Placement): PlacementPayload => ({
  kind: "placement",
  plant: placement.plant,
  placementId: placement.id,
});

/** Describe a zero-based destination cell for drag handling. */
export const cellPayload = (x: number, y: number): CellPayload => ({
  kind: "cell",
  x,
  y,
});

/** Reject null and primitive values before reading drag payload fields. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Validate the plant identity and source kind of an incoming drag payload. */
function isDragPayload(
  value: unknown,
): value is PalettePayload | PlacementPayload {
  return (
    isRecord(value) &&
    isRecord(value.plant) &&
    typeof value.plant.id === "string" &&
    typeof value.plant.name === "string" &&
    (value.kind === "palette" ||
      (value.kind === "placement" && typeof value.placementId === "string"))
  );
}

/** Require a cell payload with whole-number coordinates before dispatching a drop. */
function isCellPayload(value: unknown): value is CellPayload {
  return (
    isRecord(value) &&
    value.kind === "cell" &&
    typeof value.x === "number" &&
    Number.isInteger(value.x) &&
    typeof value.y === "number" &&
    Number.isInteger(value.y)
  );
}

/** Translate mouse drags into placement callbacks and display the dragged plant overlay. */
export function GardenDragDrop({
  children,
  onSelect,
  onPlace,
  onMove,
}: {
  children: ReactNode;
  onSelect: (id: string) => void;
  onPlace: (plant: PlantSummary, x: number, y: number) => void;
  onMove: (id: string, x: number, y: number) => void;
}) {
  const [draggedPlant, setDraggedPlant] = useState<PlantSummary | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => {
        const payload = active.data.current;
        if (!isDragPayload(payload)) return;
        setDraggedPlant(payload.plant);
        if (payload.kind === "placement") onSelect(payload.placementId);
      }}
      onDragCancel={() => setDraggedPlant(null)}
      onDragEnd={({ active, over }) => {
        const payload = active.data.current;
        const cell = over?.data.current;
        if (isDragPayload(payload) && isCellPayload(cell)) {
          if (payload.kind === "placement")
            onMove(payload.placementId, cell.x, cell.y);
          else onPlace(payload.plant, cell.x, cell.y);
        }
        setDraggedPlant(null);
      }}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "Drag a plant with the mouse and release it over an empty garden cell. You can also click a plant in the palette, then click an empty cell to place it.",
        },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
        {draggedPlant && (
          <Card withBorder shadow="md" padding="sm">
            {draggedPlant.name}
          </Card>
        )}
      </DragOverlay>
    </DndContext>
  );
}
