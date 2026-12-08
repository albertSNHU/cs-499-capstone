"use client";

/** Provide the unfiltered growing-trial management route. */


import { GrowingTrialsWorkspace } from "./GrowingTrialsWorkspace";

/** Render the unfiltered growing-trial workspace. */
export default function GrowingTrialsPage() {
  return <GrowingTrialsWorkspace statusFilter={null} variant="management" />;
}
