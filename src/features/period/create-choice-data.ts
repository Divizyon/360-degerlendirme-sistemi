// Reads what the "Değerlendirme oluştur" choice screen needs (042): the
// permission check, then the iteration name for the back link and subtitle.
// The user's session client is used, so RLS applies.
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { loadCreateChoice, type CreateChoiceData, type LoadCreateChoiceDeps } from "./create-choice";
import type { IterationRow } from "./load-period-list";
import { toPeriodAuthorization } from "./period-access";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getCreateChoice(
  requestedIterationId: number | undefined,
): Promise<ActionResult<CreateChoiceData>> {
  // Per-user data: wait for a real request (cacheComponents). The caller sits in <Suspense>.
  await connection();
  return loadCreateChoice(createDeps(), requestedIterationId);
}

function createDeps(): LoadCreateChoiceDeps {
  let client: Promise<SupabaseServerClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async authorize() {
      // Same permission as the wizard's lists (period-form-options.ts).
      return toPeriodAuthorization(
        await requirePermission("periods", "create", { supabase: await supabase() }),
      );
    },
    listIterations: async () => queryIterations(await supabase()),
    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[getCreateChoice]", error);
    },
  };
}

async function queryIterations(supabase: SupabaseServerClient): Promise<IterationRow[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("iterations")
    .select("id, name, starts_on, ends_on")
    .order("starts_on", { ascending: false });
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) throw new Error("Unexpected iterations result: not a list");
  return data.map((row: unknown) => {
    if (
      typeof row === "object" &&
      row !== null &&
      "id" in row &&
      "name" in row &&
      "starts_on" in row &&
      "ends_on" in row &&
      typeof row.id === "number" &&
      Number.isSafeInteger(row.id) &&
      typeof row.name === "string" &&
      typeof row.starts_on === "string" &&
      typeof row.ends_on === "string"
    ) {
      return { id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on };
    }
    throw new Error("Unexpected iteration row shape");
  });
}
