"use server";

// Server Action for reopening a sent form (US 1.5.1 AC5). Kept thin: the rules live in
// reopen-assignment.ts.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";

import { reopenAssignment } from "./reopen-assignment";

export async function reopenAssignmentAction(input: unknown): Promise<ActionResult> {
  let supabase: ServerClient | undefined;

  const result = await reopenAssignment(input, {
    async authorize() {
      const auth = await requirePermission("assignments", "update");
      if (auth.ok) supabase = auth.supabase;
      return auth.ok ? { ok: true } : { ok: false, message: auth.message };
    },

    async reopen(assignmentId, reason) {
      if (!supabase) throw new Error("authorize must run first");
      const { error } = await supabase
        .schema("deg360")
        .rpc("reopen_assignment", { p_assignment_id: assignmentId, p_reason: reason });
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[reopenAssignmentAction]", error);
    },
  });

  if (result.ok) revalidatePath("/donemler", "layout");
  return result;
}
