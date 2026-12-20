// Real dependencies of createIteration: the user's server client, so RLS applies.
import "server-only";

import { requirePermission, requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { CreateIterationDeps } from "./create-iteration";

/** The app whose permissions guard ortak.iterations and ortak.sprints (divizyon-veri RLS). */
const PROGRAM_APP_ID = "program";

export function createIterationDeps(): CreateIterationDeps {
  let client: ReturnType<typeof createClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async authorize() {
      const auth = await requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "iterations" },
      });
      if (!auth.ok) return { ok: false, message: auth.message };

      // The table's RLS asks for the 'program' app's permission, not 360's role:
      // check both up front so the user gets a clear message instead of a failed
      // insert. requirePermission logs a denial once (lib/auth).
      for (const resource of ["iterations", "sprints"] as const) {
        const permission = await requirePermission(resource, "create", {
          supabase: auth.supabase,
          app: PROGRAM_APP_ID,
        });
        if (!permission.ok) return { ok: false, message: permission.message };
      }
      return { ok: true, userId: auth.user.id };
    },

    async insertIteration(row) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("iterations")
        .insert(row)
        .select("id")
        .single();
      if (error) throw error;
      return { id: data.id };
    },

    async insertSprints(rows) {
      const { error } = await (await supabase()).schema("ortak").from("sprints").insert([...rows]);
      if (error) throw error;
    },

    async deleteIteration(id) {
      const { error } = await (await supabase()).schema("ortak").from("iterations").delete().eq("id", id);
      if (error) throw error;
    },

    logError(error) {
      // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
      console.error("[createIterationAction]", error);
    },
  };
}
