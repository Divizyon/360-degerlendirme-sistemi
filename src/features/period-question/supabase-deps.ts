// Supabase pieces shared by the period question actions and page loader.
// Uses the normal server client (user's session), so RLS applies (ADR-0005).
import "server-only";

import { createClient } from "@/lib/supabase/server";

import { DatabaseError } from "./messages";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type Resource = "period_questions" | "question_options";
export type Action = "create" | "read" | "update" | "delete";

/**
 * The client is created on first use, so a failure while creating it is caught
 * by the rule functions and shown as their generic message.
 */
export function lazyClient() {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}

export function sessionDeps(supabase: () => Promise<SupabaseServerClient>) {
  return {
    async getUserId() {
      const { data, error } = await (await supabase()).auth.getClaims();
      // A missing or invalid token means "not signed in".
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
  };
}

/** Throws a DatabaseError when Supabase returned one. */
export function check<T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new DatabaseError(error);
  return data;
}

export function logTo(label: string) {
  // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
  return (error: unknown) => console.error(`[${label}]`, error);
}
