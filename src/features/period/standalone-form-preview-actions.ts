"use server";

// "Önizle" of a form's picked questions on the standalone screen (060): a custom form
// or an edited copy. Read only. Same permission check (periods:create) and input
// (Zod) as the sprint wizard's preview, the same reader, but every relation is kept.
import "server-only";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { toPeriodAuthorization } from "./period-access";
import type { SprintWizardPreviewQuestion } from "./sprint-wizard-forms";
import { readPreviewQuestions } from "./sprint-wizard-forms-data";
import { loadStandaloneFormPreview } from "./standalone-form-preview-rules";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function loadStandaloneFormPreviewAction(
  input: unknown,
): Promise<ActionResult<SprintWizardPreviewQuestion[]>> {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return loadStandaloneFormPreview(input, {
    async authorize() {
      return toPeriodAuthorization(await requirePermission("periods", "create", { supabase: await supabase() }));
    },
    readQuestions: async (parsed) => readPreviewQuestions(await supabase(), parsed),
    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[loadStandaloneFormPreviewAction]", error);
    },
  });
}
