/** Define the read-only weekly care plan returned for a browser time zone. */

import { createGraphqlClient } from "./client";
import { WEEKLY_TASKS_QUERY } from "./weeklyTasks.documents";

/** Pair a stable care-task key with its display text. */
export type WeeklyTask = {
  key: string;
  text: string;
};

/** Group care prompts under one date-only calendar value. */
export type WeeklyTaskDay = {
  date: string;
  tasks: WeeklyTask[];
};

/** Carry inclusive week boundaries and the days containing care prompts. */
export type WeeklyTaskWeek = {
  startDate: string;
  endDate: string;
  days: WeeklyTaskDay[];
};

type WeeklyTasksResponse = {
  weeklyTasks: WeeklyTaskWeek;
};

/** Fetch the read-only care week for the supplied browser time zone. */
export async function getWeeklyTasks(timeZone: string, signal?: AbortSignal) {
  const client = createGraphqlClient();
  const data = await client.request<WeeklyTasksResponse>({
    document: WEEKLY_TASKS_QUERY,
    variables: { timeZone },
    signal,
  });

  return data.weeklyTasks;
}
