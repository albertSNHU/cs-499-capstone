import { Button } from "@mantine/core";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import type { GardenDraft, Placement } from "./garden";
import { cellPayload, placementPayload } from "./GardenDragDrop";
import styles from "./designer.module.css";

/** Display an accessible cell button that accepts drops and makes existing placements draggable. */
function GardenCell({
  x,
  y,
  disabled,
  placement,
  selected,
  onActivate,
}: {
  x: number;
  y: number;
  disabled: boolean;
  placement?: Placement;
  selected: boolean;
  onActivate: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `cell-${x}-${y}`,
    data: cellPayload(x, y),
    disabled,
  });
  const {
    setNodeRef: setDragRef,
    attributes,
    listeners,
    isDragging,
  } = useDraggable({
    id: placement ? `placement-${placement.id}` : `empty-${x}-${y}`,
    data: placement ? placementPayload(placement) : undefined,
    disabled: disabled || !placement,
  });
  return (
    <div
      ref={setNodeRef}
      role="gridcell"
      aria-selected={selected}
      className={
        isOver
          ? placement
            ? styles.dropBlocked
            : styles.dropTarget
          : undefined
      }
    >
      <Button
        ref={setDragRef}
        {...(placement ? attributes : {})}
        {...listeners}
        disabled={disabled}
        aria-label={`Column ${x + 1}, row ${y + 1}: ${placement?.plant.name ?? "empty"}`}
        variant={selected ? "filled" : placement ? "light" : "default"}
        className={placement ? styles.plant : undefined}
        style={{
          width: 88,
          height: 64,
          margin: 2,
          opacity: isDragging ? 0.5 : 1,
        }}
        styles={{ label: { whiteSpace: "normal" } }}
        onClick={onActivate}
      >
        {placement?.plant.name ?? ""}
      </Button>
    </div>
  );
}

/** Render the garden dimensions as scrollable rows of selectable placement cells. */
export function GardenGrid({
  draft,
  disabled,
  selectedId,
  onActivate,
}: {
  draft: Pick<GardenDraft, "widthCells" | "heightCells" | "placements">;
  disabled: boolean;
  selectedId?: string;
  onActivate: (x: number, y: number) => void;
}) {
  return (
    <div className={styles.gridScroll}>
      <div
        role="grid"
        aria-label="Garden layout"
        aria-rowcount={draft.heightCells}
        aria-colcount={draft.widthCells}
        style={{ width: "max-content" }}
      >
        {Array.from({ length: draft.heightCells }, (_, y) => (
          <div role="row" key={y} style={{ display: "flex" }}>
            {Array.from({ length: draft.widthCells }, (_, x) => {
              const placement = draft.placements.find(
                (p) => p.x === x && p.y === y,
              );
              return (
                <GardenCell
                  key={x}
                  x={x}
                  y={y}
                  disabled={disabled}
                  placement={placement}
                  selected={!!placement && placement.id === selectedId}
                  onActivate={() => onActivate(x, y)}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
