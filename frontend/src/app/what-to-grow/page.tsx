"use client";

/** Provide the growing-condition form and history-based recommendation result. */


import { Alert, Button, Container, Stack, Text, Title } from "@mantine/core";
import { AppNavigation } from "@/components/AppNavigation";
import { GrowingConditionsInputs } from "@/components/GrowingConditionsInputs";
import { RecommendationResult } from "./RecommendationResult";
import { useRecommendation } from "./useRecommendation";

/** Collect growing conditions and show a recommendation, loading feedback, or a retryable error. */
export default function WhatToGrowPage() {
  const recommendation = useRecommendation();
  return (
    <Container py="xl">
      <Stack gap="lg">
        <AppNavigation />
        <Title>What to Grow</Title>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void recommendation.submit();
          }}
        >
          <Stack maw={560}>
            <GrowingConditionsInputs
              value={recommendation.conditions}
              onChange={recommendation.changeConditions}
              required
            />
            <Button type="submit" mih={44} loading={recommendation.loading}>
              Find a Plant
            </Button>
          </Stack>
        </form>
        {recommendation.loading && (
          <Text role="status">Finding a plant...</Text>
        )}
        {recommendation.error && (
          <Alert role="alert" color="red" title="Please try again">
            {recommendation.error}
          </Alert>
        )}
        {recommendation.result && (
          <RecommendationResult result={recommendation.result} />
        )}
      </Stack>
    </Container>
  );
}
