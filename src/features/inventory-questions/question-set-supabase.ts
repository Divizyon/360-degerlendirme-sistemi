// Supabase access of the inventory question set. Uses the normal server client
// (the user's session), so RLS and the function's own permission check apply.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

import type { QuestionPayload } from "./schemas";

class QuestionSetDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "QuestionSetDatabaseError";
    this.code = error.code;
  }
}

export async function readSet(supabase: ServerClient, iterationId: number): Promise<unknown> {
  const { data, error } = await supabase
    .schema("deg360")
    .from("inventory_question_sets")
    .select(
      "locked_at, inventory_set_questions(id, position, section, body, question_type, allow_multiple, is_scored, options)",
    )
    .eq("iteration_id", iterationId)
    .maybeSingle();
  if (error) throw new QuestionSetDatabaseError(error);
  return data;
}

export async function writeSet(
  supabase: ServerClient,
  iterationId: number,
  questions: QuestionPayload[],
): Promise<void> {
  const { error } = await supabase.schema("deg360").rpc("save_inventory_question_set", {
    p_iteration_id: iterationId,
    p_questions: questions,
  });
  if (error) throw new QuestionSetDatabaseError(error);
}

/** Adds questions to the end of the set; works for a locked set too. */
export async function appendToSet(
  supabase: ServerClient,
  iterationId: number,
  questions: QuestionPayload[],
): Promise<void> {
  const { error } = await supabase.schema("deg360").rpc("append_inventory_questions", {
    p_iteration_id: iterationId,
    p_questions: questions,
  });
  if (error) throw new QuestionSetDatabaseError(error);
}
