/** Define recommendation outcomes and request history-based suggestions for growing conditions. */

import { ClientError } from "graphql-request";
import type { GrowingConditions } from "@/constants/growingConditions";
import { FIND_PLANT_QUERY } from "./recommendations.documents";
import { createGraphqlClient } from "./client";

/** Distinguish a winning plant and its evidence from no-history, insufficient-history, or poor-results outcomes. */
export type RecommendationOutcome = {
  status:
    | "RECOMMENDED"
    | "NO_MATCHING_HISTORY"
    | "INSUFFICIENT_HISTORY"
    | "POOR_RESULTS";
  recommendation: {
    plant: { id: string; name: string };
    score: number;
    trialCount: number;
    fullMatches: number;
    differentSoilMatches: number;
    differentSunlightMatches: number;
  } | null;
};

/** Request a recommendation for growing conditions, exposing validation errors and masking other transport failures. */
export async function findPlant(
  conditions: GrowingConditions,
  signal?: AbortSignal,
): Promise<RecommendationOutcome> {
  try {
    const data = await createGraphqlClient().request<{
      plantRecommendation: RecommendationOutcome;
    }>({
      document: FIND_PLANT_QUERY,
      variables: conditions,
      signal,
    });
    return data.plantRecommendation;
  } catch (error) {
    if (
      error instanceof ClientError &&
      error.response.errors?.some(
        (item) => item.extensions?.code === "INVALID_CONDITIONS",
      )
    ) {
      throw new Error(error.response.errors[0].message);
    }
    throw new Error(
      "A recommendation could not be loaded. Check your connection and try again.",
    );
  }
}
