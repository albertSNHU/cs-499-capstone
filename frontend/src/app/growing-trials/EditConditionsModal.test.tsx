import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  GrowingTrial,
  updateGrowingTrialConditions,
} from "@/graphql/growingTrials";
import { EditConditionsModal } from "./EditConditionsModal";
import { useEditGrowingTrialConditions } from "./useEditGrowingTrialConditions";

/** Connect the conditions dialog to its real save workflow for interaction tests. */
function ConditionsDialog({
  trial,
  onClose,
  onClosed,
  onSaved,
}: {
  trial: GrowingTrial;
  onClose: () => void;
  onClosed: () => void;
  onSaved: (trial: GrowingTrial) => void;
}) {
  const workflow = useEditGrowingTrialConditions({ onClose, onSaved });
  return (
    <EditConditionsModal
      trial={trial}
      onClose={workflow.close}
      onClosed={onClosed}
      isSaving={workflow.isSaving}
      saveError={workflow.error}
      onSubmit={workflow.submit}
    />
  );
}

jest.mock("@/graphql/growingTrials", () => ({
  updateGrowingTrialConditions: jest.fn(),
}));
const trial: GrowingTrial = {
  id: "1",
  plant: { id: "1", name: "Basil" },
  container: { id: "1", name: "Pot" },
  status: "COMPLETED",
  startDate: "2020-01-01",
  startMethod: "SEED",
  endDate: "2020-02-01",
  resultSummary: "Good",
  createdAt: "",
  updatedAt: "",
  sunlight: "full_sun",
  soil: "loamy",
  growingZone: 7,
  outcomeRating: 5,
};

beforeEach(() => jest.resetAllMocks());

// A pending save must block repeated writes and dismissal so edits cannot race or disappear.
it("blocks duplicate saves and dismissal while a save is pending", async () => {
  let finish!: (value: GrowingTrial) => void;
  jest.mocked(updateGrowingTrialConditions).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const onClose = jest.fn();
  const onSaved = jest.fn();
  render(
    <MantineProvider env="test">
      <ConditionsDialog
        trial={trial}
        onClose={onClose}
        onClosed={jest.fn()}
        onSaved={onSaved}
      />
    </MantineProvider>,
  );
  const form = screen
    .getByRole("button", { name: "Save Conditions" })
    .closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(updateGrowingTrialConditions).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => finish(trial));
  expect(onSaved).toHaveBeenCalledWith(trial);
  expect(onClose).toHaveBeenCalledTimes(1);
});
