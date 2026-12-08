import { useState } from "react";
import { Alert, Button, Group, Modal, Stack } from "@mantine/core";
import { GrowingConditionsInputs } from "@/components/GrowingConditionsInputs";
import type { GrowingConditions } from "@/constants/growingConditions";
import type { GrowingTrial } from "@/graphql/growingTrials";

type Props = {
  trial: GrowingTrial | null;
  onClose: () => void;
  onClosed: () => void;
  isSaving: boolean;
  saveError: string | null;
  onSubmit: (
    trial: GrowingTrial,
    conditions: GrowingConditions,
  ) => Promise<void>;
};

/** Edit optional growing conditions while preserving form values after a failed save. */
export function EditConditionsModal({
  trial,
  onClose,
  onClosed,
  isSaving: saving,
  saveError: error,
  onSubmit,
}: Props) {
  const [conditions, setConditions] = useState<GrowingConditions>({
    sunlight: trial?.sunlight ?? null,
    soil: trial?.soil ?? null,
    growingZone: trial?.growingZone ?? null,
  });
  return (
    <Modal
      opened={trial !== null}
      onClose={onClose}
      title="Edit Growing Conditions"
      onExitTransitionEnd={onClosed}
      transitionProps={{ duration: 0 }}
      closeButtonProps={{ disabled: saving }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (trial) void onSubmit(trial, conditions);
        }}
      >
        <Stack>
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <GrowingConditionsInputs
            value={conditions}
            onChange={setConditions}
            disabled={saving}
          />
          <Group justify="flex-end">
            <Button variant="default" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Conditions
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
