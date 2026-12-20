// Real dependencies of the sprint rules: the user's server client, so RLS
// applies (no admin client). ortak.sprints, ortak.squads and ortak.squad_members
// are guarded by the 'program' app's permissions (divizyon-veri RLS).
import "server-only";

import type { IterationRow } from "@/features/period/load-period-list";
import { checkPermission, requirePermission, requireRole, type ServerClient } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { CreateSprintDeps, IterationRange, SprintAuthorization } from "./create-sprint";
import type { LoadSprintEditDeps, LoadSprintParticipantsDeps } from "./load-sprint-detail";
import type { LoadSprintsDeps } from "./load-sprints";
import type { ExistingSprint } from "./schemas";
import { PARTICIPANT_MEMBER_ROLE, type SprintParticipantDeps } from "./sprint-participants";
import type { SquadRow, UserRoleKeyRow } from "./sprint-squad";
import type { SprintRecord, UpdateSprintDeps } from "./update-sprint";

/** The app whose permissions guard ortak.sprints, squads and squad_members. */
const PROGRAM_APP_ID = "program";

type Getter = () => Promise<ServerClient>;

function lazyClient(): Getter {
  let client: Promise<ServerClient> | undefined;
  return () => (client ??= createClient());
}

function logTo(tag: string) {
  // Server log only (Vercel logs, ADR-0013). Never sent to the browser.
  return (error: unknown) => console.error(`[${tag}]`, error);
}

/** 360 role first, then the 'program' app's permissions (each denial logged once by lib/auth). */
async function authorizeProgram(
  supabase: Getter,
  auditResource: string,
  permissions: readonly (readonly [string, "create" | "update"])[],
): Promise<SprintAuthorization> {
  const auth = await requireRole(["program_ekibi"], { supabase: await supabase(), audit: { resource: auditResource } });
  if (!auth.ok) return { ok: false, message: auth.message };
  for (const [resource, action] of permissions) {
    const permission = await requirePermission(resource, action, { supabase: auth.supabase, app: PROGRAM_APP_ID });
    if (!permission.ok) return { ok: false, message: permission.message };
  }
  return { ok: true, userId: auth.user.id };
}

/** Page gate: the program team role only. */
async function authorizeRole(supabase: Getter): Promise<SprintAuthorization> {
  const auth = await requireRole(["program_ekibi"], { supabase: await supabase(), audit: { resource: "sprints" } });
  return auth.ok ? { ok: true, userId: auth.user.id } : { ok: false, message: auth.message };
}

/** Display only (not logged): the 'program' app's permission. */
async function canDo(supabase: Getter, resource: string, action: "create" | "update"): Promise<boolean> {
  return checkPermission(resource, action, { supabase: await supabase(), app: PROGRAM_APP_ID });
}

async function readIterations(supabase: ServerClient): Promise<IterationRow[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("iterations")
    .select("id, name, starts_on, ends_on")
    .order("starts_on", { ascending: false });
  if (error) throw error;
  return data.map((row) => ({ id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on }));
}

async function readIteration(supabase: ServerClient, id: number): Promise<(IterationRange & { name: string }) | null> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("iterations")
    .select("id, name, starts_on, ends_on")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, name: data.name, startsOn: data.starts_on, endsOn: data.ends_on } : null;
}

async function readSprints(supabase: ServerClient, iterationId: number): Promise<ExistingSprint[]> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("sprints")
    .select("id, name, starts_on, ends_on")
    .eq("iteration_id", iterationId);
  if (error) throw error;
  return data.map((row) => ({ id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on }));
}

async function readSprint(supabase: ServerClient, id: number): Promise<SprintRecord | null> {
  const { data, error } = await supabase
    .schema("ortak")
    .from("sprints")
    .select("id, iteration_id, name, starts_on, ends_on")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { id: data.id, iterationId: data.iteration_id, name: data.name, startsOn: data.starts_on, endsOn: data.ends_on }
    : null;
}

async function readSquads(supabase: ServerClient): Promise<SquadRow[]> {
  const { data, error } = await supabase.schema("ortak").from("squads").select("id, key, name");
  if (error) throw error;
  return data.map((row) => ({ id: row.id, key: row.key, name: row.name }));
}

async function readUserRoles(supabase: ServerClient, userIds?: readonly string[]): Promise<UserRoleKeyRow[]> {
  let query = supabase.schema("ortak").from("user_roles").select("user_id, expires_at, roles(key, app_id)");
  if (userIds) query = query.in("user_id", [...userIds]);
  const { data, error } = await query;
  if (error) throw error;
  return data.flatMap((row) => {
    // The embedded role comes as one object (many-to-one), typed loosely by the client.
    const embedded = row.roles as unknown;
    const role = (Array.isArray(embedded) ? embedded[0] : embedded) as { key?: unknown; app_id?: unknown } | null;
    if (!role || typeof role.key !== "string" || typeof role.app_id !== "string") return [];
    return [{ userId: row.user_id, key: role.key, appId: role.app_id, expiresAt: row.expires_at }];
  });
}

async function readUsers(supabase: ServerClient, ids: readonly string[]) {
  const { data, error } = await supabase
    .schema("ortak")
    .from("users")
    .select("id, name, surname, is_active")
    .in("id", [...ids]);
  if (error) throw error;
  return data.map((row) => ({ id: row.id, name: row.name, surname: row.surname, isActive: row.is_active }));
}

// ------------------------------------------------------------------ create

export function createSprintDeps(): CreateSprintDeps {
  const supabase = lazyClient();
  return {
    authorize: () => authorizeProgram(supabase, "sprints", [["sprints", "create"]]),
    async getIteration(id) {
      return readIteration(await supabase(), id);
    },
    async listSprints(iterationId) {
      return readSprints(await supabase(), iterationId);
    },
    async insertSprint(row) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("sprints")
        .insert(row)
        .select("id")
        .single();
      if (error) throw error;
      return { id: data.id };
    },
    logError: logTo("createSprintAction"),
  };
}

// ------------------------------------------------------------------ update

export function updateSprintDeps(): UpdateSprintDeps {
  const supabase = lazyClient();
  return {
    authorize: () => authorizeProgram(supabase, "sprints", [["sprints", "update"]]),
    async getSprint(id) {
      return readSprint(await supabase(), id);
    },
    async getIteration(id) {
      return readIteration(await supabase(), id);
    },
    async listSprints(iterationId) {
      return readSprints(await supabase(), iterationId);
    },
    async listSquads() {
      return readSquads(await supabase());
    },
    async updateSprint(id, row) {
      const { error } = await (await supabase()).schema("ortak").from("sprints").update(row).eq("id", id);
      if (error) throw error;
    },
    async renameSquad(id, name) {
      // squads update is a program team permission in the 'program' app (RLS).
      const { error } = await (await supabase()).schema("ortak").from("squads").update({ name }).eq("id", id);
      if (error) throw error;
    },
    logError: logTo("updateSprintAction"),
  };
}

// ------------------------------------------------------------- participants

export function sprintParticipantDeps(): SprintParticipantDeps {
  const supabase = lazyClient();
  return {
    authorize: (action) => authorizeProgram(supabase, "squad_members", [["squad_members", action]]),
    authorizeSquadCreate: () => authorizeProgram(supabase, "squads", [["squads", "create"]]),
    async getSprint(id) {
      return readSprint(await supabase(), id);
    },
    async listSquads() {
      return readSquads(await supabase());
    },
    async insertSquad(row) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squads")
        .insert(row)
        .select("id")
        .single();
      if (error) throw error;
      return { id: data.id };
    },
    async listUsers(ids) {
      return readUsers(await supabase(), ids);
    },
    async listUserRoles(ids) {
      return readUserRoles(await supabase(), ids);
    },
    async listMemberRows(squadId, userIds) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("user_id, joined_on, left_on")
        .eq("squad_id", squadId)
        .eq("member_role", PARTICIPANT_MEMBER_ROLE)
        .in("user_id", [...userIds]);
      if (error) throw error;
      return data.map((row) => ({ userId: row.user_id, joinedOn: row.joined_on, leftOn: row.left_on }));
    },
    async insertMembers(rows) {
      const { error } = await (await supabase()).schema("ortak").from("squad_members").insert([...rows]);
      if (error) throw error;
    },
    async rejoinMembers(squadId, userIds, joinedOn) {
      const { error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .update({ left_on: null, joined_on: joinedOn })
        .eq("squad_id", squadId)
        .eq("member_role", PARTICIPANT_MEMBER_ROLE)
        .in("user_id", [...userIds]);
      if (error) throw error;
    },
    async markLeft(squadId, userId, leftOn) {
      const { error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .update({ left_on: leftOn })
        .eq("squad_id", squadId)
        .eq("member_role", PARTICIPANT_MEMBER_ROLE)
        .eq("user_id", userId)
        .is("left_on", null);
      if (error) throw error;
    },
    logError: logTo("sprintParticipantAction"),
  };
}

// -------------------------------------------------------------------- reads

export function loadSprintsDeps(): LoadSprintsDeps {
  const supabase = lazyClient();
  return {
    authorize: () => authorizeRole(supabase),
    canCreateSprints: () => canDo(supabase, "sprints", "create"),
    canEditSprints: () => canDo(supabase, "sprints", "update"),
    async listIterations() {
      return readIterations(await supabase());
    },
    async listSprints(iterationId) {
      return readSprints(await supabase(), iterationId);
    },
    async listEvaluationSprintIds(sprintIds) {
      const { data, error } = await (await supabase())
        .schema("deg360")
        .from("periods")
        .select("sprint_id")
        .in("sprint_id", [...sprintIds]);
      if (error) throw error;
      return data.flatMap((row) => (row.sprint_id === null ? [] : [row.sprint_id]));
    },
    async listSquads() {
      return readSquads(await supabase());
    },
    async listActiveParticipantSquadIds(squadIds) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("squad_id")
        .eq("member_role", PARTICIPANT_MEMBER_ROLE)
        .is("left_on", null)
        .in("squad_id", [...squadIds]);
      if (error) throw error;
      return data.map((row) => row.squad_id);
    },
    logError: logTo("getSprintsPage"),
  };
}

export function loadSprintEditDeps(): LoadSprintEditDeps {
  const supabase = lazyClient();
  return {
    authorize: () => authorizeRole(supabase),
    canEditSprints: () => canDo(supabase, "sprints", "update"),
    async getSprint(id) {
      return readSprint(await supabase(), id);
    },
    async getIteration(id) {
      return readIteration(await supabase(), id);
    },
    async listSprints(iterationId) {
      return readSprints(await supabase(), iterationId);
    },
    logError: logTo("getSprintEdit"),
  };
}

export function loadSprintParticipantsDeps(): LoadSprintParticipantsDeps {
  const supabase = lazyClient();
  return {
    authorize: () => authorizeRole(supabase),
    canAddParticipants: () => canDo(supabase, "squad_members", "create"),
    canRemoveParticipants: () => canDo(supabase, "squad_members", "update"),
    async getSprint(id) {
      return readSprint(await supabase(), id);
    },
    async listSquads() {
      return readSquads(await supabase());
    },
    async listActiveParticipantIds(squadId) {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("squad_members")
        .select("user_id")
        .eq("squad_id", squadId)
        .eq("member_role", PARTICIPANT_MEMBER_ROLE)
        .is("left_on", null);
      if (error) throw error;
      return data.map((row) => row.user_id);
    },
    async listActiveUsers() {
      const { data, error } = await (await supabase())
        .schema("ortak")
        .from("users")
        .select("id, name, surname, is_active")
        .eq("is_active", true);
      if (error) throw error;
      return data.map((row) => ({ id: row.id, name: row.name, surname: row.surname, isActive: row.is_active }));
    },
    async listUsers(ids) {
      return readUsers(await supabase(), ids);
    },
    async listUserRoles() {
      return readUserRoles(await supabase());
    },
    logError: logTo("getSprintParticipants"),
  };
}
