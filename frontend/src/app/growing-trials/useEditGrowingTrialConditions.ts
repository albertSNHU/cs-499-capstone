import { useRef, useState } from "react";
import type { GrowingConditions } from "@/constants/growingConditions";
import {
  updateGrowingTrialConditions,
  type GrowingTrial,
} from "@/graphql/growingTrials";

type Props = {
  onSaved: (trial: GrowingTrial) => void;
  onClose: () => void;
};

/** Save a trial's growing conditions and keep the editor open if the save fails. */
export function useEditGrowingTrialConditions({ onSaved, onClose }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);

  /** Ignore extra clicks while saving, then update the trial list and close the editor. */
  async function submit(trial: GrowingTrial, conditions: GrowingConditions) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateGrowingTrialConditions(trial.id, conditions);
      onSaved(updated);
      onClose();
    } catch {
      setError(
        "Growing conditions could not be saved. Check your connection and try again.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function close() {
    if (!pending.current) onClose();
  }

  return {
    isSaving: saving,
    error,
    submit,
    close,
    reset: () => setError(null),
  };
}
