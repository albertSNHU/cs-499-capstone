import { useEffect, useState } from "react";
import { Anchor, Button, Stack, Text, Title } from "@mantine/core";
import { listPlants, type Plant } from "@/graphql/plants";
import type { PlantSummary } from "./garden";
import { palettePayload } from "./GardenDragDrop";
import { useDraggable } from "@dnd-kit/core";
import styles from "./designer.module.css";

/** Offer one palette plant for selection or mouse dragging. */
function PlantOption({
  plant,
  disabled,
  selected,
  onSelect,
}: {
  plant: PlantSummary;
  disabled: boolean;
  selected: boolean;
  onSelect: (plant: PlantSummary) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `plant-${plant.id}`,
    data: palettePayload(plant),
    disabled,
  });
  return (
    <Button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      disabled={disabled}
      variant={selected ? "filled" : "default"}
      aria-pressed={selected}
      onClick={() => onSelect(plant)}
      className={styles.plant}
      fullWidth
      style={{ opacity: isDragging ? 0.5 : 1 }}
      styles={{
        label: { whiteSpace: "normal" },
        root: { height: "auto", minHeight: 44 },
      }}
    >
      {plant.name}
    </Button>
  );
}

/** Load all plant pages for the garden palette and allow retry after a loading failure. */
export function PlantPalette({
  disabled,
  selectedId,
  onSelect,
}: {
  disabled: boolean;
  selectedId?: string;
  onSelect: (plant: PlantSummary) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    let current = true;

    // Loads every page so all existing plants are available.
    async function loadPlants() {
      const items: Plant[] = [];
      let hasNextPage = true;
      while (current && hasNextPage) {
        const page = await listPlants(20, items.length);
        items.push(...page.items);
        hasNextPage = page.hasNextPage && page.items.length > 0;
      }
      return items;
    }
    loadPlants()
      .then((result) => {
        if (current) {
          setPlants(result);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (current) setStatus("error");
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  return (
    <Stack gap="sm">
      <Title order={2}>Plant palette</Title>
      <Anchor href="/plants">Manage plants</Anchor>
      {status === "loading" && <Text role="status">Loading plants...</Text>}
      {status === "error" && (
        <>
          <Text role="alert">Plants could not be loaded.</Text>
          <Button
            disabled={disabled}
            onClick={() => {
              setStatus("loading");
              setAttempt(attempt + 1);
            }}
          >
            Retry plants
          </Button>
        </>
      )}
      {status === "ready" && (
        <>
          {plants.length === 0 && (
            <Text>
              No plants yet. Add plants on the Plants page, then return here.
            </Text>
          )}
          <Stack gap="xs" className={styles.plantList}>
            {plants.map((plant) => (
              <PlantOption
                key={plant.id}
                plant={plant}
                disabled={disabled}
                selected={selectedId === plant.id}
                onSelect={onSelect}
              />
            ))}
          </Stack>
        </>
      )}
    </Stack>
  );
}
