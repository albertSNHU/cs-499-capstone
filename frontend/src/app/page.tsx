/** Provide the dashboard route with status filtering driven by URL query parameters. */

import { redirect } from "next/navigation";

import type { GrowingTrialStatus } from "@/graphql/growingTrials";

import { GrowingTrialsWorkspace } from "./growing-trials/GrowingTrialsWorkspace";

/** Translate recognized URL status values into GraphQL lifecycle filters. */
const dashboardStatuses: Record<string, GrowingTrialStatus | null> = {
  active: "ACTIVE",
  planned: "PLANNED",
  completed: "COMPLETED",
  abandoned: "ABANDONED",
  all: null,
};

type HomeProps = {
  searchParams: Promise<{ status?: string | string[] }>;
};

/** Resolve the dashboard status query parameter and render the trial workspace with that filter. */
export default async function Home({ searchParams }: HomeProps) {
  const status = (await searchParams).status;

  if (
    Array.isArray(status) ||
    (status !== undefined && !(status in dashboardStatuses))
  ) {
    redirect("/");
  }

  return (
    <GrowingTrialsWorkspace
      statusFilter={status === undefined ? "ACTIVE" : dashboardStatuses[status]}
      variant="dashboard"
    />
  );
}
