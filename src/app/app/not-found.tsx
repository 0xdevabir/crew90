import Link from "next/link";

/** For a record that was deleted, or that belongs to someone else. It must not say which. */
export default function AppNotFound() {
  return (
    <div className="px-4 py-10 sm:px-6">
      <h1>This is not in your workspace</h1>
      <p className="mt-3 max-w-[60ch] text-lg">It may have been deleted, or the address may be wrong.</p>
      <p className="mt-5 flex flex-wrap gap-3">
        <Link className="btn btn-main" href="/app">Back to the board</Link>
        <Link className="btn" href="/app/people">People</Link>
        <Link className="btn" href="/app/jobs">Jobs</Link>
      </p>
    </div>
  );
}
