import { useEffect, useRef, useState } from "react";

import {
  listJournalEvents,
  type JournalEvent,
  type JournalEventPage,
} from "@/graphql/journalEvents";

/** Request twenty records per page and use the same capacity for local reconciliation. */
const pageSize = 20;

/** Reset the journal to no entries and no older-page cursor. */
const emptyPage: JournalEventPage = {
  items: [],
  hasNextPage: false,
  endCursor: null,
};

/** Order observations by descending event date, creation time, then numeric ID. */
function newestFirst(left: JournalEvent, right: JournalEvent) {
  return (
    right.eventDate.localeCompare(left.eventDate) ||
    right.createdAt.localeCompare(left.createdAt) ||
    right.id.localeCompare(left.id, undefined, { numeric: true })
  );
}

/** Recognize a browser cancellation error without treating it as a request failure. */
function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Choose initial timeline loading or refresh while existing entries remain visible. */
type FirstPageMode = "initial" | "refresh";

/** Manage a paginated journal and reconcile event/photo writes while ignoring superseded requests. */
export function useJournalEvents(growingTrialId: string) {
  const [page, setPage] = useState(emptyPage);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [failedLoadMoreCursor, setFailedLoadMoreCursor] = useState<
    string | null
  >(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const loadedCapacity = useRef(pageSize);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestSequence.current += 1;
      activeController.current?.abort();
    };
  }, []);

  /** Cancel the previous timeline request and assign the replacement a new sequence number. */
  function beginRequest() {
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    return {
      controller,
      request: ++requestSequence.current,
    };
  }

  /** Allow a response to update state only while mounted and still the latest request. */
  function isLatest(request: number) {
    return mounted.current && request === requestSequence.current;
  }

  /** Replace the timeline with its first page, preserving visible entries during refresh failures. */
  async function firstPage(mode: FirstPageMode = "initial") {
    const { controller, request } = beginRequest();
    setLoadingMore(false);
    setFailedLoadMoreCursor(null);
    if (mode === "initial") {
      setRefreshing(false);
      setStatus("loading");
    } else {
      setRefreshing(true);
      setRefreshFailed(false);
    }

    try {
      const result = await listJournalEvents(
        growingTrialId,
        pageSize,
        null,
        controller.signal,
      );
      if (!isLatest(request)) return "superseded" as const;
      loadedCapacity.current = pageSize;
      setPage(result);
      setStatus("ready");
      setRefreshFailed(false);
      return "applied" as const;
    } catch (error) {
      if (
        !isLatest(request) ||
        controller.signal.aborted ||
        isAbortError(error)
      ) {
        return "superseded" as const;
      }
      if (mode === "refresh") setRefreshFailed(true);
      else setStatus("error");
      return { error } as const;
    } finally {
      if (isLatest(request)) {
        activeController.current = null;
        setRefreshing(false);
      }
    }
  }

  /** Append older observations without duplicate IDs and retain a failed cursor for retry. */
  async function loadMore() {
    const cursor = failedLoadMoreCursor ?? page.endCursor;
    if (!page.hasNextPage || !cursor || loadingMore) return;
    const { controller, request } = beginRequest();
    setLoadingMore(true);
    setRefreshing(false);
    setFailedLoadMoreCursor(null);

    try {
      const result = await listJournalEvents(
        growingTrialId,
        pageSize,
        cursor,
        controller.signal,
      );
      if (!isLatest(request)) return "superseded" as const;
      loadedCapacity.current += pageSize;
      setPage((current) => ({
        ...result,
        items: [
          ...current.items,
          ...result.items.filter(
            (event) => !current.items.some((item) => item.id === event.id),
          ),
        ],
      }));
      setFailedLoadMoreCursor(null);
      return "applied" as const;
    } catch (error) {
      if (
        !isLatest(request) ||
        controller.signal.aborted ||
        isAbortError(error)
      ) {
        return "superseded" as const;
      }
      setFailedLoadMoreCursor(cursor);
      return { error } as const;
    } finally {
      if (isLatest(request)) {
        activeController.current = null;
        setLoadingMore(false);
      }
    }
  }

  /** Insert an observation into its loaded date range, optionally keeping it visible for photo uploads, and refresh when needed. */
  function acceptCreated(event: JournalEvent, keepVisible = false) {
    activeController.current?.abort();
    requestSequence.current += 1;
    setLoadingMore(false);
    setRefreshing(false);
    setFailedLoadMoreCursor(null);

    const oldest = page.items.at(-1);
    const belongsInLoadedRange =
      !page.hasNextPage || !oldest || newestFirst(event, oldest) <= 0;
    if (!belongsInLoadedRange && !keepVisible)
      return Promise.resolve("local" as const);

    const needsRefresh =
      !keepVisible &&
      (page.hasNextPage || page.items.length >= loadedCapacity.current);
    setPage((current) => {
      const items = [
        event,
        ...current.items.filter((item) => item.id !== event.id),
      ].sort(newestFirst);
      return {
        ...current,
        items: keepVisible ? items : items.slice(0, loadedCapacity.current),
      };
    });
    return needsRefresh
      ? firstPage("refresh")
      : Promise.resolve("local" as const);
  }

  /** Replace and reorder an edited observation, refreshing paginated results when its date changes. */
  function acceptUpdated(event: JournalEvent, previousEventDate: string) {
    activeController.current?.abort();
    requestSequence.current += 1;
    setLoadingMore(false);
    setRefreshing(false);
    setFailedLoadMoreCursor(null);
    setPage((current) => ({
      ...current,
      items: current.items
        .map((item) => (item.id === event.id ? event : item))
        .sort(newestFirst),
    }));
    return event.eventDate !== previousEventDate && page.hasNextPage
      ? firstPage("refresh")
      : Promise.resolve("local" as const);
  }

  /** Remove the deleted entry locally and refresh when later pages may fill the gap. */
  function acceptDeleted(id: string) {
    activeController.current?.abort();
    requestSequence.current += 1;
    setLoadingMore(false);
    setRefreshing(false);
    setFailedLoadMoreCursor(null);
    setPage((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== id),
    }));
    return page.hasNextPage
      ? firstPage("refresh")
      : Promise.resolve("local" as const);
  }

  /** Merge a saved photo into its event and sort photos by position, then numeric ID. */
  function acceptPhoto(eventId: string, photo: JournalEvent["photos"][number]) {
    setPage((current) => ({
      ...current,
      items: current.items.map((event) =>
        event.id === eventId
          ? {
              ...event,
              photos: [
                ...(event.photos ?? []).filter((item) => item.id !== photo.id),
                photo,
              ].sort((left, right) =>
                left.position === right.position
                  ? left.id.localeCompare(right.id, undefined, {
                      numeric: true,
                    })
                  : left.position - right.position,
              ),
            }
          : event,
      ),
    }));
  }

  /** Remove deleted photo metadata from its event without reloading the timeline. */
  function acceptPhotoDeleted(eventId: string, photoId: string) {
    setPage((current) => ({
      ...current,
      items: current.items.map((event) =>
        event.id === eventId
          ? {
              ...event,
              photos: (event.photos ?? []).filter(
                (photo) => photo.id !== photoId,
              ),
            }
          : event,
      ),
    }));
  }

  return {
    ...page,
    status,
    loadingMore,
    loadMoreFailed: failedLoadMoreCursor !== null,
    refreshing,
    refreshFailed,
    firstPage,
    loadMore,
    acceptCreated,
    acceptUpdated,
    acceptDeleted,
    acceptPhoto,
    acceptPhotoDeleted,
  };
}
