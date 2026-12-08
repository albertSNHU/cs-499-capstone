import { createGraphqlClient } from "./client";
import { updateGrowingTrialConditions } from "./growingTrials";
import { UPDATE_GROWING_TRIAL_CONDITIONS_MUTATION } from "./growingTrials.documents";

jest.mock("./client", () => ({ createGraphqlClient: jest.fn() }));
const request = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(createGraphqlClient)
    .mockReturnValue({ request } as unknown as ReturnType<
      typeof createGraphqlClient
    >);
});

// Clearing a field sends null, while an omitted field must remain absent so saved data survives.
it("returns the trial and preserves omitted versus null update variables", async () => {
  const trial = { id: "1", sunlight: "full_sun", soil: null, growingZone: 7 };
  request.mockResolvedValue({ updateGrowingTrialConditions: trial });
  expect(await updateGrowingTrialConditions("1", { soil: null })).toBe(trial);
  expect(request).toHaveBeenLastCalledWith(
    UPDATE_GROWING_TRIAL_CONDITIONS_MUTATION,
    { id: "1", soil: null },
  );
  await updateGrowingTrialConditions("1", {});
  expect(request).toHaveBeenLastCalledWith(
    UPDATE_GROWING_TRIAL_CONDITIONS_MUTATION,
    { id: "1" },
  );
});
