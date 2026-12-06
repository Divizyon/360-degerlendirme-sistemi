// Shared server-only Supabase helpers for period actions and data loaders.
import "server-only";

import { createClient } from "@/lib/supabase/server";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/** The parts of a Supabase/Postgres error we keep. `code` must survive (e.g. "23505"). */
export type SupabaseError = { message: string; code?: string };

export class DatabaseError extends Error {
  readonly code?: string;

  constructor(error: SupabaseError) {
    super(error.message);
    this.name = "DatabaseError";
    this.code = error.code;
  }
}

/**
 * Created on first use, so a failure while creating the client is caught inside
 * the rule module's try/catch and shown as the generic message.
 */
export function createLazyClient(): () => Promise<SupabaseServerClient> {
  let client: Promise<SupabaseServerClient> | undefined;
  return () => (client ??= createClient());
}
