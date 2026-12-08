import { useEffect, useRef, useState } from "react";
import {
  emptyConditions,
  GrowingConditions,
} from "@/constants/growingConditions";
import { findPlant, type RecommendationOutcome } from "@/graphql/recommendations";

/** Request a recommendation for current conditions while rejecting duplicate submissions and stale responses. */
export function useRecommendation() {
  const [conditions, setConditions] =
    useState<GrowingConditions>(emptyConditions);
  const [result, setResult] = useState<RecommendationOutcome | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const pending = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const currentConditions = useRef(conditions);

  useEffect(
    () => () => {
      sequence.current++;
      controller.current?.abort();
    },
    [],
  );

  /** Cancel the previous recommendation and clear its result when the form changes. */
  function changeConditions(value: GrowingConditions) {
    sequence.current++;
    controller.current?.abort();
    pending.current = false;
    currentConditions.current = value;
    setConditions(value);
    setResult(null);
    setError(null);
    setLoading(false);
  }

  /** Require all three conditions and request a recommendation, applying only the latest response. */
  async function submit() {
    if (pending.current) return;
    const values = currentConditions.current;
    if (!values.sunlight || !values.soil || values.growingZone === null) {
      setError("Select sunlight, soil, and a growing zone.");
      return;
    }

    // Block another request before the screen updates.
    pending.current = true;
    const request = ++sequence.current;
    const abort = new AbortController();
    controller.current = abort;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const outcome = await findPlant(values, abort.signal);
      if (request === sequence.current) setResult(outcome);
    } catch (error) {
      if (request === sequence.current)
        setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      if (request === sequence.current) {
        pending.current = false;
        setLoading(false);
      }
    }
  }
  return { conditions, changeConditions, result, loading, error, submit };
}
