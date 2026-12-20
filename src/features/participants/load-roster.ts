// Reads the people of the "Katılımcılar" page from the shared schema (ortak):
// squads, active squad memberships, 360 roles and the people themselves.
// Normal client with the user's session (RLS); no admin client.
// RLS: squads, squad_members and users are readable by every signed-in person;
// other people's user_roles only with the 'user_roles:read' permission
// (program team), so this page is for the program team.
import "server-only";

import { z } from "zod";

import type { ServerClient } from "@/lib/auth/guard";
import { APP_ID } from "@/lib/auth/roles";

import {
  isPersonKind,
  isSquadRole,
  MENTOR_MEMBER_ROLE,
  PARTICIPANT_MEMBER_ROLE,
  type Membership,
  type Person,
  type PersonDetailData,
  type PersonKind,
  type RoleAssignment,
  type RosterData,
  type Squad,
} from "./roster";

const squadRowSchema = z.object({ id: z.number(), key: z.string(), name: z.string() });

const membershipRowSchema = z.object({
  squad_id: z.number(),
  user_id: z.string(),
  member_role: z.string(),
  left_on: z.string().nullable(),
});

const roleRowSchema = z.object({
  user_id: z.string(),
  expires_at: z.string().nullable(),
  roles: z.object({ key: z.string(), app_id: z.string() }).nullable(),
});

// squad_role is in the database but not yet in src/types/database.ts (types are
// regenerated with `npm run db:types`), so the rows are checked here with Zod.
const userRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  is_active: z.boolean(),
  squad_role: z.string().nullable().optional(),
});

const USER_COLUMNS = "id, name, surname, email, is_active, squad_role";

function toPerson(row: z.infer<typeof userRowSchema>): Person {
  return {
    id: row.id,
    name: row.name,
    surname: row.surname,
    email: row.email,
    isActive: row.is_active,
    squadRole: isSquadRole(row.squad_role) ? row.squad_role : null,
  };
}

/** 360 roles from user_roles rows: this app only, not expired. */
function toRoleAssignments(rows: unknown, now: Date): RoleAssignment[] {
  return z
    .array(roleRowSchema)
    .parse(rows)
    .flatMap((row) => {
      const key = row.roles?.key;
      if (row.roles?.app_id !== APP_ID || !isPersonKind(key)) return [];
      if (row.expires_at !== null && new Date(row.expires_at) <= now) return [];
      return [{ userId: row.user_id, role: key }];
    });
}

/** All squads (main and sprint squads) in id order; use mainSquads() for choices. */
export async function loadSquads(supabase: ServerClient): Promise<Squad[]> {
  const { data, error } = await supabase.schema("ortak").from("squads").select("id, key, name").order("id");
  if (error) throw new Error(`Could not read squads: ${error.message}`);
  return z.array(squadRowSchema).parse(data);
}

/** Loads everything the list needs. Database errors are thrown (unexpected, ADR-0013). */
export async function loadRoster(supabase: ServerClient, now: Date = new Date()): Promise<RosterData> {
  const ortak = supabase.schema("ortak");

  const [squads, membersResult, rolesResult] = await Promise.all([
    loadSquads(supabase),
    // Ended memberships too: passive people keep their last kind on the list.
    ortak.from("squad_members").select("squad_id, user_id, member_role, left_on"),
    ortak.from("user_roles").select("user_id, expires_at, roles(key, app_id)"),
  ]);
  if (membersResult.error) {
    throw new Error(`Could not read squad members: ${membersResult.error.message}`);
  }
  if (rolesResult.error) throw new Error(`Could not read user roles: ${rolesResult.error.message}`);

  const memberships: Membership[] = z
    .array(membershipRowSchema)
    .parse(membersResult.data)
    .map((row) => ({
      squadId: row.squad_id,
      userId: row.user_id,
      memberRole: row.member_role,
      leftOn: row.left_on,
    }));

  const roles = toRoleAssignments(rolesResult.data, now);

  // People with a 360 role, and squad members (participants and squad mentors).
  const ids = [
    ...new Set([
      ...roles.map((row) => row.userId),
      ...memberships
        .filter((row) => row.memberRole === PARTICIPANT_MEMBER_ROLE || row.memberRole === MENTOR_MEMBER_ROLE)
        .map((row) => row.userId),
    ]),
  ];
  let people: Person[] = [];
  if (ids.length > 0) {
    const { data, error } = await ortak.from("users").select(USER_COLUMNS).in("id", ids);
    if (error) throw new Error(`Could not read users: ${error.message}`);
    people = z.array(userRowSchema).parse(data as unknown).map(toPerson);
  }

  return { squads, memberships, roles, people };
}

const detailMembershipSchema = z.object({
  member_role: z.string(),
  joined_on: z.string(),
  left_on: z.string().nullable(),
  squads: squadRowSchema.nullable(),
});

/**
 * One person for the detail and edit pages; null when there is no such person.
 * Assignment counts are only numbers (deg360.assignments, not removed); if RLS
 * does not allow reading them they are null instead of failing the page.
 */
export async function loadPersonDetail(
  supabase: ServerClient,
  userId: string,
  now: Date = new Date(),
): Promise<PersonDetailData | null> {
  const ortak = supabase.schema("ortak");
  const userResult = await ortak.from("users").select(USER_COLUMNS).eq("id", userId).maybeSingle();
  if (userResult.error) throw new Error(`Could not read user: ${userResult.error.message}`);
  if (userResult.data === null) return null;
  const person = toPerson(userRowSchema.parse(userResult.data as unknown));

  const deg360 = supabase.schema("deg360");
  const [membersResult, rolesResult, raterResult, rateeResult] = await Promise.all([
    ortak
      .from("squad_members")
      .select("member_role, joined_on, left_on, squads(id, key, name)")
      .eq("user_id", userId),
    ortak.from("user_roles").select("user_id, expires_at, roles(key, app_id)").eq("user_id", userId),
    deg360
      .from("assignments")
      .select("id", { count: "exact", head: true })
      .eq("rater_id", userId)
      .is("removed_at", null),
    deg360
      .from("assignments")
      .select("id", { count: "exact", head: true })
      .eq("ratee_id", userId)
      .is("removed_at", null),
  ]);
  if (membersResult.error) {
    throw new Error(`Could not read squad members: ${membersResult.error.message}`);
  }
  if (rolesResult.error) throw new Error(`Could not read user roles: ${rolesResult.error.message}`);

  const memberships = z
    .array(detailMembershipSchema)
    .parse(membersResult.data)
    .flatMap((row) =>
      row.squads
        ? [{ squad: row.squads, memberRole: row.member_role, joinedOn: row.joined_on, leftOn: row.left_on }]
        : [],
    );
  const role: PersonKind | null = toRoleAssignments(rolesResult.data, now)[0]?.role ?? null;
  const assignmentCounts =
    raterResult.error || rateeResult.error
      ? null
      : { asRater: raterResult.count ?? 0, asRatee: rateeResult.count ?? 0 };

  return { person, role, memberships, assignmentCounts };
}
