import { useRef, useState } from "react";
import { notifications } from "@mantine/notifications";
import { graphqlErrorCode, type GraphqlErrorCode } from "@/graphql/errors";
import {
  startGrowingTrial,
  type GrowingTrial,
  type GrowingTrialStartMethod,
} from "@/graphql/growingTrials";

/** Translate known start failures into gardener-facing form feedback. */
const startErrorMessages: Partial<Record<GraphqlErrorCode, string>> = {
  GROWING_TRIAL_NOT_FOUND: "Growing Trial not found.",
  GROWING_TRIAL_NOT_PLANNED: "Only planned Growing Trials can be started.",
  START_DATE_IN_FUTURE: "Start date cannot be in the future.",
  CONTAINER_OCCUPIED: "This Container already has an active Growing Trial.",
  INVALID_TIME_ZONE: "Browser time zone is invalid; refresh and try again.",
};

/** Identify stale start state that closes the dialog and triggers list reconciliation. */
const lifecycleConflictMessages = {
  GROWING_TRIAL_NOT_FOUND:
    "This Growing Trial no longer exists. Refreshing the list.",
  GROWING_TRIAL_NOT_PLANNED:
    "This Growing Trial is no longer planned, so it cannot be started again. Refreshing the list.",
  CONTAINER_OCCUPIED:
    "This Container now has an active Growing Trial. Refreshing the list.",
} as const satisfies Partial<Record<GraphqlErrorCode, string>>;

/** Identify start conflicts that require refreshing trial or container state. */
type LifecycleConflictCode = keyof typeof lifecycleConflictMessages;

/** Use this retry message for unrecognized start failures. */
const genericStartError =
  "Growing Trial could not be started. Check your connection and try again.";

/** Choose a recognized start-failure message or a generic retry message. */
function startErrorMessage(error: unknown) {
  const code = graphqlErrorCode(error);
  return (code && startErrorMessages[code]) || genericStartError;
}

/** Recognize stale trial/container state that requires refreshing the workspace. */
function isLifecycleConflict(
  code: GraphqlErrorCode | null,
): code is LifecycleConflictCode {
  return code !== null && code in lifecycleConflictMessages;
}

type Props = {
  onStarted: () => void;
  onUpdated: (trial: GrowingTrial) => void;
  onConflict: () => void;
};

/** Coordinate trial starting, validation messages, conflict recovery, and focus restoration. */
export function useStartGrowingTrial({
  onStarted,
  onUpdated,
  onConflict,
}: Props) {
  const [startTrial, setStartTrial] = useState<GrowingTrial | null>(null);
  const [startModalSession, setStartModalSession] = useState(0);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const starting = useRef(false);
  const startFocusTarget = useRef<string | null>(null);

  /** Close the start form only when no start request is pending. */
  function closeStartModal() {
    if (!starting.current) {
      setStartTrial(null);
      setStartError(null);
    }
  }

  /** Start the selected trial in the browser time zone and reconcile success or lifecycle conflicts. */
  async function handleStart(
    startDate: string,
    startMethod: GrowingTrialStartMethod,
  ) {
    if (!startTrial || starting.current) return;
    starting.current = true;
    setIsStarting(true);
    setStartError(null);

    try {
      const updated = await startGrowingTrial(
        startTrial.id,
        startDate,
        startMethod,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      onStarted();
      startFocusTarget.current = updated.id;
      onUpdated(updated);
      setStartTrial(null);
      notifications.show({
        title: "Growing Trial started",
        message: `${updated.plant.name} in ${updated.container.name} is now active.`,
        color: "green",
        autoClose: 5000,
      });
    } catch (error) {
      const code = graphqlErrorCode(error);
      if (isLifecycleConflict(code)) {
        setStartTrial(null);
        setStartError(null);
        notifications.show({
          title: "Growing Trial was not started",
          message: lifecycleConflictMessages[code],
          color: "yellow",
          autoClose: 8000,
        });
        onConflict();
      } else {
        setStartError(startErrorMessage(error));
      }
    } finally {
      starting.current = false;
      setIsStarting(false);
    }
  }

  /** Open a fresh start dialog for the selected trial and clear earlier errors. */
  function open(trial: GrowingTrial) {
    setStartError(null);
    setStartModalSession((current) => current + 1);
    setStartTrial(trial);
  }

  /** Return and clear the trial ID awaiting focus restoration. */
  function takeFocusTarget() {
    const id = startFocusTarget.current;
    startFocusTarget.current = null;
    return id;
  }

  return {
    trial: startTrial,
    session: startModalSession,
    isSaving: isStarting,
    error: startError,
    takeFocusTarget,
    open,
    close: closeStartModal,
    submit: handleStart,
  };
}
