"use client";

import {
  startTransition,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { Button, Container, Group, Stack, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useRouter } from "next/navigation";

import { AppNavigation } from "@/components/AppNavigation";
import { EditConditionsModal } from "./EditConditionsModal";
import type { GrowingTrial, GrowingTrialStatus } from "@/graphql/growingTrials";

import { GrowingTrialFormModal } from "./GrowingTrialFormModal";
import { GrowingTrialList } from "./GrowingTrialList";
import { EndGrowingTrialModal } from "./EndGrowingTrialModal";
import { StartGrowingTrialModal } from "./StartGrowingTrialModal";
import { useCreateGrowingTrial } from "./useCreateGrowingTrial";
import { useStartGrowingTrial } from "./useStartGrowingTrial";
import { useEditGrowingTrialConditions } from "./useEditGrowingTrialConditions";
import { useEndGrowingTrial } from "./useEndGrowingTrial";
import { GrowingTrialsEmptyState } from "./GrowingTrialsEmptyState";
import { useGrowingTrials } from "./useGrowingTrials";
import { useGrowingTrialSetupContext } from "./useGrowingTrialSetupContext";
import { WeeklyTaskList } from "../WeeklyTaskList";

/** Reuse one notification identity for trial refresh failures so warnings can be replaced or dismissed. */
const refreshNotificationId = "growing-trial-refresh-failed";

/** Map dashboard status labels to the server filter and matching navigation URL. */
const filters: {
  label: string;
  status: GrowingTrialStatus | null;
  href: string;
}[] = [
  { label: "Active", status: "ACTIVE", href: "/" },
  { label: "Planned", status: "PLANNED", href: "/?status=planned" },
  { label: "Completed", status: "COMPLETED", href: "/?status=completed" },
  { label: "Abandoned", status: "ABANDONED", href: "/?status=abandoned" },
  { label: "All", status: null, href: "/?status=all" },
];

type GrowingTrialsWorkspaceProps = {
  variant: "dashboard" | "management";
  statusFilter: GrowingTrialStatus | null;
};

/** Show the trial list and its editing dialogs, with status filters and weekly tasks on the dashboard. */
export function GrowingTrialsWorkspace({
  variant,
  statusFilter,
}: GrowingTrialsWorkspaceProps) {
  const router = useRouter();
  const [visibleStatusFilter, setVisibleStatusFilter] =
    useOptimistic(statusFilter);
  const trials = useGrowingTrials(visibleStatusFilter);
  const [weeklyTasksRevision, setWeeklyTasksRevision] = useState(0);
  const [conditionsTrial, setConditionsTrial] = useState<GrowingTrial | null>(
    null,
  );
  const [conditionsModalSession, setConditionsModalSession] = useState(0);
  const conditionsFocusTarget = useRef<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const selectedFilterButton = useRef<HTMLButtonElement>(null);
  const currentStatusFilter = useRef(visibleStatusFilter);
  useLayoutEffect(() => {
    currentStatusFilter.current = visibleStatusFilter;
  }, [visibleStatusFilter]);
  const setup = useGrowingTrialSetupContext(
    variant === "dashboard" &&
      trials.status === "ready" &&
      trials.items.length === 0,
  );

  /** Try loading the list again and dismiss the warning once it succeeds. */
  async function retryRefresh() {
    if ((await trials.retryRefresh()) === "applied") {
      notifications.hide(refreshNotificationId);
    }
  }

  /** Let the gardener retry when a change was saved but the list couldn't be refreshed. */
  function showRefreshWarning() {
    notifications.show({
      id: refreshNotificationId,
      title: "The Growing Trial list could not be refreshed.",
      message: (
        <Button mih={44} onClick={() => void retryRefresh()} variant="light">
          Retry
        </Button>
      ),
      color: "yellow",
      autoClose: false,
      withCloseButton: true,
    });
  }

  /** Restore focus to the updated trial card or a surviving workspace control. */
  function focusUpdatedTrial(id: string | null) {
    const updatedCard = id
      ? document.getElementById(`growing-trial-${id}`)
      : null;
    if (updatedCard) {
      updatedCard.focus();
      return;
    }
    selectedFilterButton.current?.focus();
  }

  /** Update the visible status filter and navigate to its dashboard URL. */
  function selectFilter(status: GrowingTrialStatus | null, href: string) {
    startTransition(() => {
      setVisibleStatusFilter(status);
      router.push(href);
    });
  }

  /** Show the saved trial, then reload the list so its order and filters are up to date. */
  function acceptUpdated(trial: GrowingTrial) {
    void trials.acceptUpdated(trial).then((outcome) => {
      if (outcome === "failed") showRefreshWarning();
    });
  }

  /** Reload the list when a trial has changed since the dialog was opened. */
  function refreshAfterConflict() {
    void trials.retryRefresh().then((outcome) => {
      if (outcome === "failed") showRefreshWarning();
    });
  }

  const create = useCreateGrowingTrial(async (trial) => {
    if (variant === "dashboard") {
      if (currentStatusFilter.current === "PLANNED") {
        if ((await trials.acceptCreated(trial)) === "failed")
          showRefreshWarning();
      } else {
        selectFilter("PLANNED", "/?status=planned");
      }
    } else if ((await trials.acceptCreated(trial)) === "failed") {
      showRefreshWarning();
    }
  });
  const start = useStartGrowingTrial({

    /** Refresh weekly care tasks after a trial becomes active. */
    onStarted: () => setWeeklyTasksRevision((current) => current + 1),
    onUpdated: acceptUpdated,
    onConflict: refreshAfterConflict,
  });
  const end = useEndGrowingTrial({

    /** Refresh weekly care tasks after a trial ends. */
    onEnded: () => setWeeklyTasksRevision((current) => current + 1),
    onUpdated: acceptUpdated,
    onConflict: refreshAfterConflict,
  });

  // The dialog keeps the edits; the hook handles saving them.
  // This page updates the list and returns focus when the dialog closes.
  const conditions = useEditGrowingTrialConditions({
    onClose: () => setConditionsTrial(null),
    onSaved: (updated) => {
      acceptUpdated(updated);
      notifications.show({
        title: "Growing conditions updated",
        message: updated.plant.name,
        color: "green",
      });
    },
  });

  return (
    <Container py="xl">
      <Stack gap="lg">
        <AppNavigation />

        <Group justify="space-between" align="flex-start" wrap="wrap">
          <div>
            <Title>
              {variant === "dashboard" ? "Gardening App" : "Growing Trials"}
            </Title>
            <Text c="dimmed" mt="xs">
              {variant === "dashboard"
                ? "See what you are growing now and move each attempt forward."
                : "Plan one Plant in one Container and track each growing attempt."}
            </Text>
          </div>
          <Button ref={addButton} mih={44} onClick={create.open}>
            Add Growing Trial
          </Button>
        </Group>

        {variant === "dashboard" ? (
          <WeeklyTaskList refreshRevision={weeklyTasksRevision} />
        ) : null}

        {variant === "dashboard" ? (
          <Stack gap="sm">
            <Title order={2}>Growing Trials</Title>
            <Group gap="xs" wrap="wrap">
              {filters.map((filter) => {
                const selected = filter.status === visibleStatusFilter;
                return (
                  <Button
                    aria-pressed={selected}
                    key={filter.label}
                    mih={44}
                    onClick={() => selectFilter(filter.status, filter.href)}
                    ref={selected ? selectedFilterButton : undefined}
                    variant={selected ? "filled" : "default"}
                  >
                    {filter.label}
                  </Button>
                );
              })}
            </Group>
          </Stack>
        ) : null}

        <GrowingTrialList
          emptyContent={
            variant === "dashboard" ? (
              <GrowingTrialsEmptyState
                setup={setup}
                selectedLabel={
                  filters.find(
                    (filter) => filter.status === visibleStatusFilter,
                  )?.label
                }
                onCreate={create.open}
                onViewAll={() => selectFilter(null, "/?status=all")}
              />
            ) : undefined
          }
          trials={trials.items}
          status={trials.status}
          hasNextPage={trials.hasNextPage}
          hasPreviousPage={trials.hasPreviousPage}
          onNext={() => void trials.next()}
          onPrevious={() => void trials.previous()}
          onRetry={() => void trials.retry()}
          onStart={start.open}
          onComplete={(trial) => end.open(trial, "complete")}
          onAbandon={(trial) => end.open(trial, "abandon")}
          onEditResult={(trial) => end.open(trial, "edit")}
          onEditConditions={(trial) => {
            conditions.reset();
            conditionsFocusTarget.current = trial.id;
            setConditionsModalSession((current) => current + 1);
            setConditionsTrial(trial);
          }}
          onRefreshTrials={trials.retryRefresh}
        />
      </Stack>

      <EditConditionsModal
        key={`conditions-${conditionsModalSession}`}
        trial={conditionsTrial}
        onClose={conditions.close}
        isSaving={conditions.isSaving}
        saveError={conditions.error}
        onSubmit={conditions.submit}
        onClosed={() => {
          const id = conditionsFocusTarget.current;
          conditionsFocusTarget.current = null;
          const button = id
            ? document.getElementById(`growing-trial-conditions-${id}`)
            : null;
          if (button) {
            button.focus();
          } else {
            focusUpdatedTrial(id);
          }
        }}
      />
      <GrowingTrialFormModal
        key={`create-${create.session}`}
        containers={create.options.containers}
        isSaving={create.isSaving}
        onClose={create.close}
        onClosed={() => addButton.current?.focus()}
        onSubmit={create.submit}
        opened={create.opened}
        plants={create.options.plants}
        saveError={create.error}
      />
      <StartGrowingTrialModal
        key={`start-${start.session}`}
        isSaving={start.isSaving}
        onClose={start.close}
        onClosed={() => {
          focusUpdatedTrial(start.takeFocusTarget());
        }}
        onSubmit={start.submit}
        saveError={start.error}
        trial={start.trial}
      />
      <EndGrowingTrialModal
        key={`end-${end.session}`}
        isSaving={end.isSaving}
        mode={end.mode}
        onClose={end.close}
        onClosed={() => {
          focusUpdatedTrial(end.takeFocusTarget());
        }}
        onSubmit={end.submit}
        saveError={end.error}
        trial={end.trial}
      />
    </Container>
  );
}
