import { useState } from "react";
import { notifications } from "@mantine/notifications";
import type { GrowingConditions } from "@/constants/growingConditions";
import { createGrowingTrial, type GrowingTrial } from "@/graphql/growingTrials";
import { useGrowingTrialOptions } from "./useGrowingTrialOptions";

/** Own planned-trial creation state, selector resources, and saved-result callbacks. */
export function useCreateGrowingTrial(
  onCreated: (trial: GrowingTrial) => Promise<void>,
) {
  const [modalOpened, setModalOpened] = useState(false);
  const [modalSession, setModalSession] = useState(0);
  const options = useGrowingTrialOptions(modalOpened);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  /** Clear the previous save failure and open a fresh creation form. */
  function openCreateModal() {
    setSaveError(false);
    setModalSession((current) => current + 1);
    setModalOpened(true);
  }

  /** Close the creation form only when no save is pending. */
  function closeCreateModal() {
    if (!isSaving) {
      setModalOpened(false);
      setSaveError(false);
    }
  }

  /** Create the selected plant/container trial and reconcile the successful result with the workspace. */
  async function handleCreate(
    plantId: string,
    containerId: string,
    conditions: GrowingConditions,
  ) {
    setIsSaving(true);
    setSaveError(false);

    try {
      const trial = await createGrowingTrial(plantId, containerId, conditions);
      setModalOpened(false);
      setIsSaving(false);
      notifications.show({
        title: "Growing Trial created",
        message: `${trial.plant.name} in ${trial.container.name}`,
        color: "green",
        autoClose: 5000,
      });
      await onCreated(trial);
    } catch {
      setSaveError(true);
      setIsSaving(false);
    }
  }

  return {
    opened: modalOpened,
    session: modalSession,
    options,
    isSaving,
    error: saveError,
    open: openCreateModal,
    close: closeCreateModal,
    submit: handleCreate,
  };
}
