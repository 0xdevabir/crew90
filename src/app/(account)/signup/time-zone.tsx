"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

export function BrowserTimeZone() {
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => "Europe/London");
  return <input type="hidden" name="timeZone" value={zone} />;
}
