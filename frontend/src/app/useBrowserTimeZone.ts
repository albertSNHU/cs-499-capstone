import { useState } from "react";

type BrowserTimeZone =
  { timeZone: string; error: false } | { timeZone: null; error: true };

/** Ask the browser for its time zone; a missing zone is an error, not a fallback to UTC. */
function resolveBrowserTimeZone(): BrowserTimeZone {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return timeZone
      ? { timeZone, error: false }
      : { timeZone: null, error: true };
  } catch {
    return { timeZone: null, error: true };
  }
}

/** Keep the browser's time zone available and let the user retry if it couldn't be read. */
export function useBrowserTimeZone() {
  const [browserTimeZone, setBrowserTimeZone] = useState(
    resolveBrowserTimeZone,
  );

  return {
    ...browserTimeZone,
    retry: () => setBrowserTimeZone(resolveBrowserTimeZone()),
  };
}
