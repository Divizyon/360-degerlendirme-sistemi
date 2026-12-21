// Reads the question set sizes of a program period's evaluations for Genel bakış
// (Efe, 21 Ara). User session (RLS applies), program team only, like the overview loader.
import "server-only";

import { connection } from "next/server";

import { requireRole } from "@/lib/auth/guard";

import { questionSetLabel } from "./question-set";

/**
 * "13 soru" / "13–15 soru" for the given (non-draft) periods; null when there are
 * none or the read fails (the card then shows no question count).
 */
export async function getQuestionSetLabel(periodIds: readonly string[]): Promise<string | null> {
  await connection();
  if (periodIds.length === 0) return null;

  try {
    const auth = await requireRole(["program_ekibi"]);
    if (!auth.ok) return null;

    // Only the count is needed: one head request per period, no rows carried (inceleme K-1).
    const counts = await Promise.all(
      [...new Set(periodIds)].map(async (periodId) => {
        const { count, error } = await auth.supabase
          .schema("deg360")
          .from("period_questions")
          .select("id", { count: "exact", head: true })
          .eq("period_id", periodId);
        if (error) throw new Error(`Could not count period questions: ${error.message}`);
        return count ?? 0;
      }),
    );
    return questionSetLabel(counts);
  } catch (error) {
    console.error("[getQuestionSetLabel]", error);
    return null;
  }
}
