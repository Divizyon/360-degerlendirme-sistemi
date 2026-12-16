// Supabase access of the inventory question set. Uses the normal server client
// (the user's session), so RLS and the function's own permission check apply.
//
// TODO: the tables and the function come with divizyon-veri #273. Once it is merged and
// src/types/database.ts is generated again, use the typed client directly.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

import type { QuestionPayload } from "./schemas";

type Response = PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;

type UntypedSchema = {
  from(table: "inventory_question_sets"): {
    select(columns: string): { eq(column: string, value: number): { maybeSingle(): Response } };
  };
  rpc(
    fn: "save_inventory_question_set",
    args: { p_iteration_id: number; p_questions: QuestionPayload[] },
  ): Response;
};

class QuestionSetDatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "QuestionSetDatabaseError";
    this.code = error.code;
  }
}

async function run(response: Response): Promise<unknown> {
  const { data, error } = await response;
  if (error) throw new QuestionSetDatabaseError(error);
  return data;
}

function deg360(supabase: ServerClient): UntypedSchema {
  return supabase.schema("deg360") as unknown as UntypedSchema;
}

export function readSet(supabase: ServerClient, iterationId: number): Promise<unknown> {
  return run(
    deg360(supabase)
      .from("inventory_question_sets")
      .select(
        "locked_at, inventory_set_questions(position, section, body, question_type, allow_multiple, is_scored, options)",
      )
      .eq("iteration_id", iterationId)
      .maybeSingle(),
  );
}

export async function writeSet(
  supabase: ServerClient,
  iterationId: number,
  questions: QuestionPayload[],
): Promise<void> {
  await run(
    deg360(supabase).rpc("save_inventory_question_set", {
      p_iteration_id: iterationId,
      p_questions: questions,
    }),
  );
}
