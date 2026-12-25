"use client";

export type ErrorProps = { error: unknown; retry: () => void };

export function ErrorPanel({ error, retry }: ErrorProps) {
  const code = error instanceof Error && "digest" in error ? String(error.digest) : "";
  return (
    <div className="mx-auto max-w-[84rem] px-4 py-14 sm:px-6">
      <h1>This page could not be loaded</h1>
      <p className="mt-3 max-w-[60ch] text-lg">Changes you saved before this are kept. Try again, and if it happens every time, tell whoever runs this copy of Crew90.</p>
      {code && <p className="mt-2 text-quiet">Error code for them: {code}</p>}
      <p className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="btn btn-main" onClick={() => retry()}>Try again</button>
        {/* A full load, because the page's own code may be what failed. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="btn" href="/">Home page</a>
      </p>
    </div>
  );
}
