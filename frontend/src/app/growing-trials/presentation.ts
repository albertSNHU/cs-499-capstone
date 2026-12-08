/** Share lifecycle labels and calendar-date formatting across trial cards and dialogs. */

import type {
  GrowingTrialStartMethod,
  GrowingTrialStatus,
} from "@/graphql/growingTrials";

/** Map API lifecycle states to the labels shown on trial cards. */
export const statusLabels = {
  PLANNED: "Planned",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  ABANDONED: "Abandoned",
} satisfies Record<GrowingTrialStatus, string>;

/** Keep lifecycle badge colors consistent across trial presentations. */
export const statusColors = {
  PLANNED: "blue",
  ACTIVE: "green",
  COMPLETED: "gray",
  ABANDONED: "orange",
} satisfies Record<GrowingTrialStatus, string>;

/** Map start-method enum values to gardener-facing labels. */
export const startMethodLabels = {
  SEED: "Seed",
  SEEDLING_TRANSPLANT: "Seedling/transplant",
} satisfies Record<GrowingTrialStartMethod, string>;

/** Format the supplied instant as a local YYYY-MM-DD date, defaulting to today. */
export function localCalendarDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Format a calendar date without shifting its day; return the input unchanged when it is invalid. */
export function formatDateOnly(value: string, locales?: Intl.LocalesArgument) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return value;
  }

  return new Intl.DateTimeFormat(locales, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}
