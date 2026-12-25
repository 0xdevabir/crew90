"use client";

import { ErrorPanel, type ErrorProps } from "@/components/error-panel";
import "./globals.css";

/** Used only when the outermost layout itself fails, so it brings its own page. */
export default function GlobalError(props: ErrorProps) {
  return (
    <html lang="en-GB">
      <body>
        <title>This page could not be loaded | Crew90</title>
        <main><ErrorPanel {...props} /></main>
      </body>
    </html>
  );
}
