import type { Metadata } from "next";
import Link from "next/link";
import { requireWorkspace } from "@/lib/server";
import { listRoles } from "@/lib/services/people";
import { JobForm } from "../job-form";

export const metadata: Metadata = { title: "New job" };

export default async function NewJobPage() {
  const ctx = await requireWorkspace();
  const roles = await listRoles(ctx);
  return (
    <div className="max-w-4xl px-4 py-6 sm:px-6">
      <p><Link className="link" href="/app/jobs">Jobs</Link></p>
      <h1 className="mt-1 mb-5">New job</h1>
      <section className="panel p-4 sm:p-6"><JobForm roles={roles.map((r) => r.name)} config={ctx.config} /></section>
    </div>
  );
}
