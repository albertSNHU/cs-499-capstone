/** Define observation/photo response shapes and journal read/write requests. */

import { createGraphqlClient } from "./client";
import {
  CREATE_JOURNAL_EVENT_MUTATION,
  DELETE_JOURNAL_EVENT_MUTATION,
  DELETE_JOURNAL_PHOTO_MUTATION,
  JOURNAL_EVENTS_QUERY,
  UPDATE_JOURNAL_EVENT_MUTATION,
} from "./journalEvents.documents";

/** Map stored GraphQL observation categories to consistent browser labels. */
export const journalEventTypeLabels = {
  PLANTED: "Planted",
  WATERED: "Watered",
  GERMINATED: "Germinated",
  FERTILIZED: "Fertilized",
  PRUNED: "Pruned",
  HARVESTED: "Harvested",
  PROBLEM_NOTICED: "Problem noticed",
  PHOTO_TAKEN: "Photo taken",
  GENERAL_OBSERVATION: "General observation",
} as const;

/** Restrict journal categories to the keys of the shared display-label map. */
export type JournalEventEventType = keyof typeof journalEventTypeLabels;

/** Represent a dated observation with photo metadata and audit timestamps. */
export type JournalEvent = {
  id: string;
  eventType: JournalEventEventType;
  eventDate: string;
  note: string;
  photos: JournalPhoto[];
  createdAt: string;
  updatedAt: string;
};

/** Carry saved photo URLs, byte size, pixel dimensions, ordering position, and audit timestamps. */
export type JournalPhoto = {
  id: string;
  originalFilename: string;
  contentType: string;
  fileSize: number;
  width: number;
  height: number;
  position: number;
  thumbnailUrl: string;
  fullSizeUrl: string;
  createdAt: string;
  updatedAt: string;
};

/** Carry observations and an exclusive cursor for fetching older entries. */
export type JournalEventPage = {
  items: JournalEvent[];
  hasNextPage: boolean;
  endCursor: string | null;
};

/** Carry editable observation fields with the browser zone used for date validation. */
export type JournalEventValues = {
  eventType: JournalEventEventType;
  eventDate: string;
  note: string;
  timeZone: string;
};

/** Fetch a cursor page of observations for one trial, with optional request cancellation. */
export async function listJournalEvents(
  growingTrialId: string,
  limit: number,
  after: string | null,
  signal?: AbortSignal,
) {
  const data = await createGraphqlClient().request<{
    journalEvents: JournalEventPage;
  }>({
    document: JOURNAL_EVENTS_QUERY,
    variables: { growingTrialId, limit, after },
    signal,
  });
  return data.journalEvents;
}

/** Save a new dated observation for a trial and return the persisted entry. */
export async function createJournalEvent(
  growingTrialId: string,
  values: JournalEventValues,
) {
  const data = await createGraphqlClient().request<{
    createJournalEvent: JournalEvent;
  }>(CREATE_JOURNAL_EVENT_MUTATION, { growingTrialId, ...values });
  return data.createJournalEvent;
}

/** Replace an observation with the submitted fields and return the saved entry. */
export async function updateJournalEvent(
  id: string,
  values: JournalEventValues,
) {
  const data = await createGraphqlClient().request<{
    updateJournalEvent: JournalEvent;
  }>(UPDATE_JOURNAL_EVENT_MUTATION, { id, ...values });
  return data.updateJournalEvent;
}

/** Request journal deletion and return the deleted entry ID. */
export async function deleteJournalEvent(id: string) {
  const data = await createGraphqlClient().request<{
    deleteJournalEvent: string;
  }>(DELETE_JOURNAL_EVENT_MUTATION, { id });
  return data.deleteJournalEvent;
}

/** Request stored photo deletion and return the server success flag. */
export async function deleteJournalPhoto(id: string) {
  const data = await createGraphqlClient().request<{
    deleteJournalPhoto: boolean;
  }>(DELETE_JOURNAL_PHOTO_MUTATION, { id });
  return data.deleteJournalPhoto;
}
