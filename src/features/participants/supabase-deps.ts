// Real dependencies of addParticipant: the user's server client (no admin client).
import "server-only";

import { requirePermission, requireRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { AddParticipantArgs, AddParticipantDeps } from "./add-participant";
import type { DeletePersonDeps, UpdatePersonArgs, UpdatePersonDeps } from "./edit-person";

/** The app whose permissions guard ortak.squad_members (divizyon-veri). */
const PROGRAM_APP_ID = "program";

type RpcError = { code?: string; message: string };

/**
 * Prototype RPC ortak.prototip_kisi_ekle comes from divizyon-veri
 * (20261220190100_ortak_prototip_kisi_islemleri, not merged yet), so
 * src/types/database.ts has no type for it. This small local type stands in
 * until the types are regenerated; database.ts is not edited by hand.
 */
type PrototypeAddParticipantRpc = (
  fn: "prototip_kisi_ekle",
  args: AddParticipantArgs,
) => PromiseLike<{ data: unknown; error: RpcError | null }>;

/**
 * Prototype RPCs ortak.prototip_kisi_guncelle and ortak.prototip_kisi_sil,
 * from the same divizyon-veri migration; not in database.ts yet either.
 */
type PrototypePersonRpc = {
  (fn: "prototip_kisi_guncelle", args: UpdatePersonArgs): PromiseLike<{ data: unknown; error: RpcError | null }>;
  (fn: "prototip_kisi_sil", args: { p_user_id: string }): PromiseLike<{ data: unknown; error: RpcError | null }>;
};

type Client = Awaited<ReturnType<typeof createClient>>;

/** Program team with the 'program' app's squad_members permission (the RPCs check it too). */
async function authorizePersonChange(
  supabase: Client,
  action: "create" | "update" | "delete",
): Promise<{ ok: true; userId: string } | { ok: false; message: string }> {
  const auth = await requireRole(["program_ekibi"], { supabase, audit: { resource: "squad_members" } });
  if (!auth.ok) return { ok: false, message: auth.message };
  const permission = await requirePermission("squad_members", action, {
    supabase: auth.supabase,
    app: PROGRAM_APP_ID,
  });
  if (!permission.ok) return { ok: false, message: permission.message };
  return { ok: true, userId: auth.user.id };
}

function personRpc(supabase: Client): PrototypePersonRpc {
  const ortak = supabase.schema("ortak");
  return ortak.rpc.bind(ortak) as unknown as PrototypePersonRpc;
}

export function updatePersonDeps(): UpdatePersonDeps {
  let client: Promise<Client> | undefined;
  const supabase = () => (client ??= createClient());
  return {
    async authorize() {
      return authorizePersonChange(await supabase(), "update");
    },
    async updatePerson(args) {
      const { error } = await personRpc(await supabase())("prototip_kisi_guncelle", args);
      if (error) throw error;
    },
    logError(error) {
      console.error("[updatePersonAction]", error);
    },
  };
}

export function deletePersonDeps(): DeletePersonDeps {
  let client: Promise<Client> | undefined;
  const supabase = () => (client ??= createClient());
  return {
    async authorize() {
      return authorizePersonChange(await supabase(), "delete");
    },
    async deletePerson(userId) {
      const { data, error } = await personRpc(await supabase())("prototip_kisi_sil", { p_user_id: userId });
      if (error) throw error;
      if (typeof data !== "string") throw new Error("prototip_kisi_sil returned no result");
      return data;
    },
    logError(error) {
      console.error("[deletePersonAction]", error);
    },
  };
}

export function addParticipantDeps(): AddParticipantDeps {
  let client: ReturnType<typeof createClient> | undefined;
  const supabase = () => (client ??= createClient());

  return {
    async authorize() {
      const auth = await requireRole(["program_ekibi"], {
        supabase: await supabase(),
        audit: { resource: "squad_members" },
      });
      if (!auth.ok) return { ok: false, message: auth.message };

      // The database function asks for the 'program' app's squad_members create
      // permission; check it up front for a clear message (a denial is logged once).
      const permission = await requirePermission("squad_members", "create", {
        supabase: auth.supabase,
        app: PROGRAM_APP_ID,
      });
      if (!permission.ok) return { ok: false, message: permission.message };
      return { ok: true, userId: auth.user.id };
    },

    async addParticipant(args) {
      const ortak = (await supabase()).schema("ortak");
      const rpc = ortak.rpc.bind(ortak) as unknown as PrototypeAddParticipantRpc;
      const { data, error } = await rpc("prototip_kisi_ekle", args);
      if (error) throw error;
      if (typeof data !== "string") throw new Error("prototip_kisi_ekle returned no id");
      return { id: data };
    },

    logError(error) {
      // Server log only. Never sent to the browser.
      console.error("[addParticipantAction]", error);
    },
  };
}
