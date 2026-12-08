import { Alert, Card, List, Stack, Text, Title } from "@mantine/core";
import type { RecommendationOutcome } from "@/graphql/recommendations";

/** Explain each no-winner recommendation status without inventing a suggested plant. */
const emptyMessages = {
  NO_MATCHING_HISTORY: [
    "No matching history",
    "No eligible matching trials were found.",
  ],
  INSUFFICIENT_HISTORY: [
    "Insufficient history",
    "Matching trials exist, but no plant has at least three similar completed trials.",
  ],
  POOR_RESULTS: [
    "Poor recorded results",
    "Plants with at least three similar trials averaged below 3 out of 5.",
  ],
} as const;

/** Display a recommended plant and its evidence, or explain why the history produced no winner. */
export function RecommendationResult({
  result,
}: {
  result: RecommendationOutcome;
}) {
  const suggestion = result.recommendation;
  if (result.status !== "RECOMMENDED" || !suggestion) {
    if (result.status === "RECOMMENDED") return null;
    const [title, message] = emptyMessages[result.status];
    return (
      <Alert title={title} color="yellow" role="status">
        {message}
      </Alert>
    );
  }
  return (
    <Card withBorder radius="md" role="status">
      <Stack gap="sm">
        <Title order={2}>{suggestion.plant.name}</Title>
        <Stack gap={0}>
          <Text size="2rem" fw={700} lh={1.2}>
            {suggestion.score.toFixed(1)} / 5
          </Text>
          <Text size="sm" c="dimmed">
            Weighted rating
          </Text>
        </Stack>
        <Text>{suggestion.trialCount} similar trials</Text>
        <List spacing="xs">
          <List.Item>{suggestion.fullMatches} matched all conditions</List.Item>
          <List.Item>
            {suggestion.differentSoilMatches} had different soil
          </List.Item>
          <List.Item>
            {suggestion.differentSunlightMatches} had different sunlight
          </List.Item>
        </List>
      </Stack>
    </Card>
  );
}
