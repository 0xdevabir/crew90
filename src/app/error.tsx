"use client";

import { ErrorPanel, type ErrorProps } from "@/components/error-panel";

export default function PageError(props: ErrorProps) {
  return <ErrorPanel {...props} />;
}
