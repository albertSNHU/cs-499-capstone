"use client";

/** Provide the garden layout editor with explicit persistence of local changes. */


import { useEffect } from "react";
import { GardenDragDrop } from "./GardenDragDrop";
import { useGardenSettings } from "./useGardenSettings";
import { notify } from "./gardenFeedback";
import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Modal,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { AppNavigation } from "@/components/AppNavigation";
import { GardenGrid } from "./GardenGrid";
import { GardenSettings } from "./GardenSettings";
import { PlantPalette } from "./PlantPalette";
import { useGardenDraft } from "./useGardenDraft";
import styles from "./designer.module.css";

/** Edit a garden layout locally, with explicit save/discard actions and unsaved-work warnings. */
export default function GardenDesignerPage() {
  const garden = useGardenDraft();
  const settings = useGardenSettings();
  const pendingSettings = settings.pending;
  const dirty = garden.dirty || pendingSettings;
  const closeSettings = settings.close;
  useEffect(() => {
    if (!dirty) return;

    // Links leave the page, so the unsaved-work warning also covers links and Back.
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const selectedId =
    garden.selection && "placementId" in garden.selection
      ? garden.selection.placementId
      : undefined;
  const selected = garden.draft?.placements.find((p) => p.id === selectedId);

  return (
    <Container py="xl" size="lg">
      <Stack gap="lg">
        <AppNavigation />
        <div>
          <Title>Garden Designer</Title>
          <Text c="dimmed">
            Plan one garden using existing plants. Cells do not calculate actual
            plant spacing.
          </Text>
        </div>
        {garden.status === "loading" && (
          <Text role="status">Loading garden...</Text>
        )}
        {garden.status === "error" && (
          <Alert color="red" title="Garden could not be loaded">
            <Text>
              Check that the local API is running. Your saved garden has not
              been replaced.
            </Text>
            <Button onClick={garden.load}>Retry loading garden</Button>
          </Alert>
        )}
        {garden.status === "ready" && (
          <>
            <Group justify="space-between">
              {garden.draft && <Title order={2}>{garden.draft.name}</Title>}
              <Button
                variant="default"
                disabled={garden.isSaving}
                onClick={() => settings.open(garden.draft)}
              >
                {garden.draft ? "Garden settings" : "Set up your garden"}
              </Button>
            </Group>
            <Modal
              opened={!!settings.values}
              onClose={closeSettings}
              title={garden.draft ? "Garden settings" : "Set up your garden"}
              centered
            >
              {settings.values && (
                <GardenSettings
                  values={settings.values}
                  onChange={settings.change}
                  mode={garden.draft ? "edit" : "create"}
                  disabled={garden.isSaving}
                  onApply={(name, width, height) => {
                    if (garden.configure(name, width, height)) closeSettings();
                  }}
                  onCancel={closeSettings}
                />
              )}
            </Modal>
            {garden.draft && (
              <GardenDragDrop
                onSelect={garden.selectPlacement}
                onPlace={garden.place}
                onMove={garden.move}
              >
                <div className={styles.workspace}>
                  <Card withBorder component="aside" aria-label="Plant records">
                    <PlantPalette
                      disabled={garden.isSaving}
                      selectedId={
                        garden.selection && "plant" in garden.selection
                          ? garden.selection.plant.id
                          : undefined
                      }
                      onSelect={garden.selectPlant}
                    />
                  </Card>
                  <Stack className={styles.editor}>
                    <GardenGrid
                      draft={garden.draft}
                      disabled={garden.isSaving}
                      selectedId={selected?.id}
                      onActivate={(x, y) => {
                        if (garden.isSaving) return;
                        const placement = garden.draft?.placements.find(
                          (p) => p.x === x && p.y === y,
                        );
                        if (placement) {
                          if (placement.id === selectedId)
                            garden.clearSelection();
                          else garden.selectPlacement(placement.id);
                        } else if (
                          garden.selection &&
                          "plant" in garden.selection
                        ) {
                          garden.place(garden.selection.plant, x, y);
                        } else notify("Choose a plant first.");
                      }}
                    />
                    {selected && (
                      <Group aria-label="Placement controls">
                        <Button
                          color="red"
                          disabled={garden.isSaving}
                          onClick={garden.remove}
                        >
                          Remove placement
                        </Button>
                      </Group>
                    )}
                  </Stack>
                </div>
              </GardenDragDrop>
            )}
            {garden.draft && (
              <Group justify="flex-end">
                <Button
                  variant="default"
                  disabled={garden.isSaving || !dirty}
                  onClick={() => {
                    if (window.confirm("Discard unsaved changes?")) {
                      garden.discard();
                      closeSettings();
                    }
                  }}
                >
                  Discard Changes
                </Button>
                <Button
                  loading={garden.isSaving}
                  disabled={garden.isSaving || !dirty || pendingSettings}
                  onClick={garden.save}
                >
                  Save garden
                </Button>
              </Group>
            )}
          </>
        )}
      </Stack>
    </Container>
  );
}
