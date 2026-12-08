import {
  Alert,
  Button,
  Card,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import type { useGrowingTrialSetupContext } from "./useGrowingTrialSetupContext";

type Props = {
  setup: ReturnType<typeof useGrowingTrialSetupContext>;
  selectedLabel: string | undefined;
  onCreate: () => void;
  onViewAll: () => void;
};

/** Offer setup steps or a filter reset according to the available plants, containers, and trials. */
export function GrowingTrialsEmptyState({
  setup,
  selectedLabel,
  onCreate,
  onViewAll,
}: Props) {
  if (setup.status === "loading" || setup.status === "idle") {
    return (
      <Group gap="sm" role="status">
        <Loader size="sm" />
        <Text>Checking your garden setup...</Text>
      </Group>
    );
  }

  if (setup.status === "error") {
    return (
      <Alert color="red" title="Garden setup could not be checked.">
        <Stack align="flex-start" gap="sm">
          <Text>Check that the local Gardening App API is running.</Text>
          <Button mih={44} onClick={setup.retry} variant="light">
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  }

  if (!setup.context) return null;
  const context = setup.context;

  if (!context.hasPlants || !context.hasContainers) {
    return (
      <Card withBorder radius="md">
        <Stack align="flex-start" gap="sm">
          <Title order={2}>Set up your garden first</Title>
          <Text c="dimmed">
            A Growing Trial needs one Plant and one Container.
          </Text>
          {!context.hasPlants ? (
            <Button component="a" href="/plants" mih={44} variant="light">
              Add a Plant
            </Button>
          ) : null}
          {!context.hasContainers ? (
            <Button component="a" href="/containers" mih={44} variant="light">
              Add a Container
            </Button>
          ) : null}
        </Stack>
      </Card>
    );
  }

  if (!context.hasGrowingTrials) {
    return (
      <Card withBorder radius="md">
        <Stack align="flex-start" gap="sm">
          <Title order={2}>Plan your first Growing Trial</Title>
          <Text c="dimmed">
            Pair a Plant with a Container to start learning from a growing
            attempt.
          </Text>
          <Button mih={44} onClick={onCreate}>
            Add Growing Trial
          </Button>
        </Stack>
      </Card>
    );
  }

  return (
    <Card withBorder radius="md">
      <Stack align="flex-start" gap="sm">
        <Title order={2}>No {selectedLabel} Growing Trials</Title>
        <Text c="dimmed">
          Your Growing Trials are still available under another status.
        </Text>
        <Button mih={44} onClick={() => onViewAll()} variant="light">
          View all Growing Trials
        </Button>
      </Stack>
    </Card>
  );
}
