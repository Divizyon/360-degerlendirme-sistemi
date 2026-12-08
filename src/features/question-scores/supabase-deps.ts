// Supabase pieces shared by the scoring action and page loader (T1.2.3-01).
// Uses the normal server client (user's session), so RLS applies (ADR-0005).
import "server-only";

import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type Resource = "period_questions" | "question_options";
export type Action = "create" | "read" | "update" | "delete";

class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: { message: string; code?: string }) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

/** The client is created on first use; a failure there is caught by the rule functions. */
export function lazyClient() {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

export function sessionDeps(supabase: () => Promise<SupabaseServerClient>) {
  return {
    async getUserId() {
      const { data, error } = await (await supabase()).auth.getClaims();
      if (error || !data) return null;
      return data.claims.sub || null;
    },

    async hasPermission(resource: Resource, action: Action) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .rpc("has_permission", { p_app: "degerlendirme", p_resource: resource, p_action: action });
      if (error) throw new DatabaseError(error);
      return data === true;
    },

    /** Saving writes period_questions.weight and question_options.score. */
    async canEditScoring() {
      const results = await Promise.all([
        this.hasPermission("period_questions", "update"),
        this.hasPermission("question_options", "update"),
      ]);
      return results.every(Boolean);
    },
  };
}

export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

export function logTo(label: string) {
  // Server log only (ADR-0013); never sent to the browser.
  return (error: unknown) => console.error(`[${label}]`, error);
}
