/** Define trial response shapes and requests for options, lifecycle changes, and list navigation. */

import { createGraphqlClient } from "./client";
import type { GrowingConditions } from "@/constants/growingConditions";
import {
  ABANDON_GROWING_TRIAL_MUTATION,
  COMPLETE_GROWING_TRIAL_MUTATION,
  CREATE_GROWING_TRIAL_MUTATION,
  GROWING_TRIAL_CONTAINER_OPTIONS_QUERY,
  GROWING_TRIAL_PLANT_OPTIONS_QUERY,
  GROWING_TRIAL_SETUP_CONTEXT_QUERY,
  GROWING_TRIALS_QUERY,
  START_GROWING_TRIAL_MUTATION,
  UPDATE_GROWING_TRIAL_CONDITIONS_MUTATION,
  UPDATE_GROWING_TRIAL_RESULT_MUTATION,
} from "./growingTrials.documents";

/** Pair a persistent plant or container ID with its selector label. */
export type GrowingTrialOption = {
  id: string;
  name: string;
};

/** Represent a saved plant/container attempt with lifecycle dates and results. */
export type GrowingTrial = {
  id: string;
  plant: {
    id: string;
    name: string;
  };
  container: {
    id: string;
    name: string;
  };
  status: GrowingTrialStatus;
  startDate: string | null;
  startMethod: GrowingTrialStartMethod | null;
  endDate: string | null;
  resultSummary: string;
  sunlight?: string | null;
  soil?: string | null;
  growingZone?: number | null;
  outcomeRating?: number | null;
  createdAt: string;
  updatedAt: string;
};

/** Distinguish seed starts from seedling or transplant starts. */
export type GrowingTrialStartMethod = "SEED" | "SEEDLING_TRANSPLANT";

/** Represent the four lifecycle states returned by GraphQL. */
export type GrowingTrialStatus =
  "PLANNED" | "ACTIVE" | "COMPLETED" | "ABANDONED";

/** Carry trial records, navigation flags, and a nullable exclusive end cursor. */
export type GrowingTrialPage = {
  items: GrowingTrial[];
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  endCursor: string | null;
};

type GrowingTrialsResponse = {
  growingTrials: GrowingTrialPage;
};

/** Specify page size, cursor, optional status filter, and request cancellation. */
export type ListGrowingTrialsOptions = {
  limit: number;
  after?: string | null;
  status?: GrowingTrialStatus | null;
  signal?: AbortSignal;
};

type CreateGrowingTrialResponse = {
  createGrowingTrial: GrowingTrial;
};

type StartGrowingTrialResponse = {
  startGrowingTrial: GrowingTrial;
};

/** Carry a terminal action target, calendar end date, summary, and browser time zone. */
export type TerminalGrowingTrialVariables = {
  outcomeRating?: number | null;
  id: string;
  endDate: string;
  resultSummary: string | null;
  timeZone: string;
};

export type CompleteGrowingTrialResponse = {
  completeGrowingTrial: GrowingTrial;
};

export type AbandonGrowingTrialResponse = {
  abandonGrowingTrial: GrowingTrial;
};

export type UpdateGrowingTrialResultResponse = {
  updateGrowingTrialResult: GrowingTrial;
};

/** Fetch a trial cursor page with optional lifecycle filtering and cancellation. */
export async function listGrowingTrials({
  limit,
  after = null,
  status = null,
  signal,
}: ListGrowingTrialsOptions) {
  const client = createGraphqlClient();
  const data = await client.request<GrowingTrialsResponse>({
    document: GROWING_TRIALS_QUERY,
    variables: { limit, after, status },
    signal,
  });

  return data.growingTrials;
}

type GrowingTrialSetupContextResponse = {
  plants: { id: string }[];
  containers: { id: string }[];
  trials: { items: { id: string }[] };
};

/** Summarize whether the catalog and trial prerequisites exist. */
export type GrowingTrialSetupContext = {
  hasPlants: boolean;
  hasContainers: boolean;
  hasGrowingTrials: boolean;
};

/** Check whether plants, containers, and trials exist using at most one record of each kind. */
export async function getGrowingTrialSetupContext(signal?: AbortSignal) {
  const client = createGraphqlClient();
  const data = await client.request<GrowingTrialSetupContextResponse>({
    document: GROWING_TRIAL_SETUP_CONTEXT_QUERY,
    signal,
  });

  return {
    hasPlants: data.plants.length > 0,
    hasContainers: data.containers.length > 0,
    hasGrowingTrials: data.trials.items.length > 0,
  } satisfies GrowingTrialSetupContext;
}

type PlantOptionsResponse = {
  growingTrialPlantOptions: GrowingTrialOption[];
};

type ContainerOptionsResponse = {
  growingTrialContainerOptions: GrowingTrialOption[];
};

/** Fetch matching plant choices with the requested result limit and optional cancellation. */
export async function listGrowingTrialPlantOptions(
  search: string,
  limit: number,
  signal?: AbortSignal,
) {
  const client = createGraphqlClient();
  const data = await client.request<PlantOptionsResponse>({
    document: GROWING_TRIAL_PLANT_OPTIONS_QUERY,
    variables: { search, limit },
    signal,
  });
  return data.growingTrialPlantOptions;
}

/** Fetch matching container choices with the requested result limit and optional cancellation. */
export async function listGrowingTrialContainerOptions(
  search: string,
  limit: number,
  signal?: AbortSignal,
) {
  const client = createGraphqlClient();
  const data = await client.request<ContainerOptionsResponse>({
    document: GROWING_TRIAL_CONTAINER_OPTIONS_QUERY,
    variables: { search, limit },
    signal,
  });
  return data.growingTrialContainerOptions;
}

/** Create a planned trial for the chosen plant and container and return its saved fields. */
export async function createGrowingTrial(
  plantId: string,
  containerId: string,
  conditions?: GrowingConditions,
) {
  const client = createGraphqlClient();
  const data = await client.request<CreateGrowingTrialResponse>(
    CREATE_GROWING_TRIAL_MUTATION,
    { plantId, containerId, ...conditions },
  );

  return data.createGrowingTrial;
}

/** Submit a trial start date, method, and browser time zone and return the updated trial. */
export async function startGrowingTrial(
  id: string,
  startDate: string,
  startMethod: GrowingTrialStartMethod,
  timeZone: string,
) {
  const client = createGraphqlClient();
  const data = await client.request<StartGrowingTrialResponse>(
    START_GROWING_TRIAL_MUTATION,
    { id, startDate, startMethod, timeZone },
  );

  return data.startGrowingTrial;
}

/** Complete a trial with its end date and result summary and return the updated record. */
export async function completeGrowingTrial(
  id: string,
  endDate: string,
  resultSummary: string | null,
  timeZone: string,
  outcomeRating?: number | null,
) {
  const client = createGraphqlClient();
  const variables: TerminalGrowingTrialVariables = {
    outcomeRating,
    id,
    endDate,
    resultSummary,
    timeZone,
  };
  const data = await client.request<CompleteGrowingTrialResponse>(
    COMPLETE_GROWING_TRIAL_MUTATION,
    variables,
  );

  return data.completeGrowingTrial;
}

/** Abandon a trial with its end date and optional summary and return the updated record. */
export async function abandonGrowingTrial(
  id: string,
  endDate: string,
  resultSummary: string | null,
  timeZone: string,
) {
  const client = createGraphqlClient();
  const variables: TerminalGrowingTrialVariables = {
    id,
    endDate,
    resultSummary,
    timeZone,
  };
  const data = await client.request<AbandonGrowingTrialResponse>(
    ABANDON_GROWING_TRIAL_MUTATION,
    variables,
  );

  return data.abandonGrowingTrial;
}

/** Update terminal trial results without requesting a lifecycle transition. */
export async function updateGrowingTrialResult(
  id: string,
  endDate: string,
  resultSummary: string | null,
  timeZone: string,
  outcomeRating?: number | null,
) {
  const client = createGraphqlClient();
  const variables: TerminalGrowingTrialVariables = {
    outcomeRating,
    id,
    endDate,
    resultSummary,
    timeZone,
  };
  const data = await client.request<UpdateGrowingTrialResultResponse>(
    UPDATE_GROWING_TRIAL_RESULT_MUTATION,
    variables,
  );

  return data.updateGrowingTrialResult;
}

/** Patch growing conditions; omitted properties stay unchanged and null values clear them. */
export async function updateGrowingTrialConditions(
  id: string,
  conditions: Partial<GrowingConditions>,
) {
  const data = await createGraphqlClient().request<{
    updateGrowingTrialConditions: GrowingTrial;
  }>(UPDATE_GROWING_TRIAL_CONDITIONS_MUTATION, { id, ...conditions });
  return data.updateGrowingTrialConditions;
}
