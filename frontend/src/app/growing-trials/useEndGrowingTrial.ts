import { useRef, useState } from "react";
import { notifications } from "@mantine/notifications";
import { graphqlErrorCode, type GraphqlErrorCode } from "@/graphql/errors";
import {
  abandonGrowingTrial,
  completeGrowingTrial,
  updateGrowingTrialResult,
  type GrowingTrial,
} from "@/graphql/growingTrials";
import type { EndGrowingTrialMode } from "./EndGrowingTrialModal";

/** Explain what the gardener needs to fix before ending a trial or editing its results. */
const terminalErrorMessages: Partial<Record<GraphqlErrorCode, string>> = {
  INVALID_TRIAL_VALUES:
    "Check the outcome rating. Only completed trials can have a rating from 1 through 5.",
  END_DATE_IN_FUTURE: "End date cannot be in the future.",
  END_DATE_BEFORE_START: "End date cannot be before the start date.",
  END_DATE_BEFORE_LATEST_JOURNAL_EVENT:
    "End date cannot be before the latest Journal Event.",
  INVALID_RESULT_SUMMARY: "Result summary cannot exceed 5,000 characters.",
  INVALID_TIME_ZONE: "Browser time zone is invalid; refresh and try again.",
};

/** Close the dialog and reload the list when the trial has changed since it was opened. */
const terminalConflictMessages = {
  GROWING_TRIAL_NOT_FOUND:
    "This Growing Trial no longer exists. Refreshing the list.",
  GROWING_TRIAL_NOT_ACTIVE:
    "This Growing Trial is no longer active, so it cannot be completed. Refreshing the list.",
  GROWING_TRIAL_NOT_ENDABLE:
    "This Growing Trial can no longer be abandoned. Refreshing the list.",
  GROWING_TRIAL_NOT_TERMINAL:
    "This Growing Trial is no longer completed or abandoned. Refreshing the list.",
} as const satisfies Partial<Record<GraphqlErrorCode, string>>;
type TerminalConflictCode = keyof typeof terminalConflictMessages;
const genericTerminalError =
  "Growing Trial could not be updated. Check your connection and try again.";

/** Check whether the trial needs to be reloaded rather than submitting the same form again. */
function isTerminalConflict(
  code: GraphqlErrorCode | null,
): code is TerminalConflictCode {
  return code !== null && code in terminalConflictMessages;
}

type Props = {
  onEnded: () => void;
  onUpdated: (trial: GrowingTrial) => void;
  onConflict: () => void;
};

/** Let the gardener finish a trial, abandon it, or edit its results, and recover if its status has changed. */
export function useEndGrowingTrial({ onEnded, onUpdated, onConflict }: Props) {
  const [endTrial, setEndTrial] = useState<GrowingTrial | null>(null);
  const [endMode, setEndMode] = useState<EndGrowingTrialMode>("complete");
  const [endModalSession, setEndModalSession] = useState(0);
  const [isEnding, setIsEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const ending = useRef(false);
  const endFocusTarget = useRef<string | null>(null);

  /** Clear the form's old errors and remember which trial should get focus when it closes. */
  function openEndModal(trial: GrowingTrial, mode: EndGrowingTrialMode) {
    setEndError(null);
    setEndMode(mode);
    setEndModalSession((current) => current + 1);
    endFocusTarget.current = trial.id;
    setEndTrial(trial);
  }

  /** Keep the dialog open until the save finishes. */
  function closeEndModal() {
    if (!ending.current) {
      setEndTrial(null);
      setEndError(null);
    }
  }

  /** Save the end date and results in the gardener's time zone, then update the list. */
  async function handleEnd(
    endDate: string,
    resultSummary: string,
    outcomeRating: number | null,
  ) {
    if (!endTrial || ending.current) return;
    ending.current = true;
    setIsEnding(true);
    setEndError(null);

    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const updated =
        endMode === "complete"
          ? await completeGrowingTrial(
              endTrial.id,
              endDate,
              resultSummary || null,
              timeZone,
              outcomeRating,
            )
          : endMode === "abandon"
            ? await abandonGrowingTrial(
                endTrial.id,
                endDate,
                resultSummary || null,
                timeZone,
              )
            : await updateGrowingTrialResult(
                endTrial.id,
                endDate,
                resultSummary || null,
                timeZone,
                outcomeRating,
              );
      if (endMode !== "edit") {
        onEnded();
      }
      onUpdated(updated);
      setEndTrial(null);
      notifications.show({
        title:
          endMode === "complete"
            ? "Growing Trial completed"
            : endMode === "abandon"
              ? "Growing Trial abandoned"
              : "Growing Trial result updated",
        message: `${updated.plant.name} in ${updated.container.name}`,
        color: "green",
        autoClose: 5000,
      });
    } catch (error) {
      const code = graphqlErrorCode(error);
      if (isTerminalConflict(code)) {
        setEndTrial(null);
        setEndError(null);
        notifications.show({
          title: "Growing Trial was not updated",
          message: terminalConflictMessages[code],
          color: "yellow",
          autoClose: 8000,
        });
        onConflict();
      } else {
        setEndError(
          (code && terminalErrorMessages[code]) || genericTerminalError,
        );
      }
    } finally {
      ending.current = false;
      setIsEnding(false);
    }
  }

  /** Return and clear the trial ID awaiting focus restoration. */
  function takeFocusTarget() {
    const id = endFocusTarget.current;
    endFocusTarget.current = null;
    return id;
  }

  return {
    trial: endTrial,
    mode: endMode,
    session: endModalSession,
    isSaving: isEnding,
    error: endError,
    takeFocusTarget,
    open: openEndModal,
    close: closeEndModal,
    submit: handleEnd,
  };
}
