"use server";

import { revalidatePath } from "next/cache";
import { appUrl } from "@/lib/env";
import { InputError, NotFoundError } from "@/lib/errors";
import { recordId } from "@/lib/schemas";
import { requireWorkspace } from "@/lib/server";
import { cancelLink, createLink } from "@/lib/services/links";
import type { Ctx } from "@/lib/services/workspace";

export type LinkState = { url?: string; message?: string; error?: string };

async function change(personId: string, work: (ctx: Ctx, id: string) => Promise<LinkState>): Promise<LinkState> {
  const ctx = await requireWorkspace();
  try {
    const done = await work(ctx, recordId.parse(personId));
    revalidatePath("/app/people/[id]", "page");
    return done;
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    if (error instanceof NotFoundError) return { error: "This person is no longer in your crew." };
    throw error;
  }
}

export async function createLinkAction(personId: string): Promise<LinkState> {
  return change(personId, async (ctx, id) => ({ url: `${appUrl()}/me/${await createLink(ctx, id)}` }));
}

export async function cancelLinkAction(personId: string): Promise<LinkState> {
  return change(personId, async (ctx, id) => {
    await cancelLink(ctx, id);
    return { message: "Link cancelled. It no longer opens." };
  });
}
