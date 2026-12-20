// Page access for "Yeni dönem": the same check as the action (360 role + the
// 'program' app's create permission), so a user who cannot save does not get the form.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";

import { ITERATION_MESSAGES } from "./schemas";
import { createIterationDeps } from "./supabase-deps";

export async function getNewIterationAccess(): Promise<ActionResult> {
  // Per-user check: wait for a real request (cacheComponents).
  await connection();
  const deps = createIterationDeps();
  try {
    const auth = await deps.authorize();
    return auth.ok ? { ok: true, data: undefined } : { ok: false, message: auth.message };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: ITERATION_MESSAGES.unexpected };
  }
}
