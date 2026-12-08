import { act, renderHook } from "@testing-library/react";
import { findPlant } from "@/graphql/recommendations";
import type { RecommendationOutcome } from "@/graphql/recommendations";
import { useRecommendation } from "./useRecommendation";

jest.mock("@/graphql/recommendations", () => ({ findPlant: jest.fn() }));
const conditions = { sunlight: "full_sun", soil: "loamy", growingZone: 7 };
const empty: RecommendationOutcome = {
  status: "NO_MATCHING_HISTORY",
  recommendation: null,
};

beforeEach(() => jest.resetAllMocks());

// Rapid repeated submissions must start only one request while it is in flight.
it("guards duplicate requests before rerender and while pending", async () => {
  let resolve!: (value: RecommendationOutcome) => void;
  jest.mocked(findPlant).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const { result } = renderHook(useRecommendation);
  act(() => result.current.changeConditions(conditions));
  let request!: Promise<void>;
  act(() => {
    request = result.current.submit();
    void result.current.submit();
  });
  expect(result.current.loading).toBe(true);
  expect(findPlant).toHaveBeenCalledTimes(1);
  await act(() => result.current.submit());
  expect(findPlant).toHaveBeenCalledTimes(1);
  await act(async () => {
    resolve(empty);
    await request;
  });
  expect(result.current.loading).toBe(false);
});

// Late success or failure for old inputs must never overwrite the user's newer request state.
it("ignores stale success and failure after inputs change, even if abort is ignored", async () => {
  let resolve!: (value: RecommendationOutcome) => void;
  let reject!: (error: Error) => void;
  jest
    .mocked(findPlant)
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    )
    .mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    )
    .mockResolvedValueOnce(empty);
  const { result } = renderHook(useRecommendation);
  act(() => result.current.changeConditions(conditions));
  let first!: Promise<void>;
  act(() => {
    first = result.current.submit();
  });
  act(() => result.current.changeConditions({ ...conditions, soil: "clay" }));
  let second!: Promise<void>;
  act(() => {
    second = result.current.submit();
  });
  await act(async () => {
    resolve(empty);
    await first;
  });
  expect(result.current.result).toBeNull();
  expect(result.current.loading).toBe(true);
  act(() => result.current.changeConditions(conditions));
  await act(async () => {
    await result.current.submit();
    reject(new Error("Old failure"));
    await second;
  });
  expect(result.current.result).toEqual(empty);
  expect(result.current.error).toBeNull();
});
