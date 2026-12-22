// Akran inceleme yetkisi sayfasının verisini hazırlar (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
// Saf kurallar: Supabase bağlantısı data.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import type { AuthorizePeerReviewResult } from "./grant-peer-review";
import { PEER_REVIEW_GRANT_MESSAGES } from "./rules";

export type ActiveGrant = {
  grantedAt: string;
  grantedByName: string;
};

export type PeerReviewMemberRow = {
  userId: string;
  fullName: string;
  email?: string | null;
  isSelf: boolean;
  /** Rolü süresi dolmamış ve hesabı açık program ekibi üyesi. */
  isProgramTeam: boolean;
  activeGrant: ActiveGrant | null;
};

export type PeerReviewHistoryRow = {
  id: string;
  userName: string;
  grantedByName: string;
  grantedAt: string;
  revokedByName: string;
  revokedAt: string;
};

export type PeerReviewGrantsPageData = {
  members: PeerReviewMemberRow[];
  history: PeerReviewHistoryRow[];
};

export type ProgramTeamRoleRow = {
  userId: string;
  expiresAt: string | null;
  isActive: boolean | null;
};

export interface LoadPeerReviewGrantsDeps {
  authorize(): Promise<AuthorizePeerReviewResult>;
  listProgramTeamRoleRows(): Promise<ProgramTeamRoleRow[]>;
  listGrants(): Promise<unknown>;
  listUsersByIds(userIds: string[]): Promise<unknown>;
  now?(): Date;
  logError?(error: unknown): void;
}

const MISSING_NAME = "—";

const grantRowsSchema = z.array(
  z.object({
    id: z.string(),
    user_id: z.string(),
    granted_by: z.string(),
    granted_at: z.string(),
    revoked_by: z.string().nullable(),
    revoked_at: z.string().nullable(),
  }),
);

const userRowsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string().nullable(),
    surname: z.string().nullable(),
    email: z.string().nullable().optional(),
  }),
);

type GrantRow = z.infer<typeof grantRowsSchema>[number];

const collator = new Intl.Collator("tr-TR", { sensitivity: "base" });

/** Rolü süresi dolmamış ve hesabı kapatılmamış program ekibi üyeleri. */
export function activeProgramTeamIds(rows: readonly ProgramTeamRoleRow[], now: Date): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.isActive === false) continue;
    if (row.expiresAt !== null && new Date(row.expiresAt) <= now) continue;
    ids.add(row.userId);
  }
  return ids;
}

export function buildPeerReviewGrantsPageData(input: {
  viewerId: string;
  programTeamIds: ReadonlySet<string>;
  grants: readonly GrantRow[];
  names: ReadonlyMap<string, string>;
  emails?: ReadonlyMap<string, string | null>;
}): PeerReviewGrantsPageData {
  const nameOf = (id: string | null) => (id ? (input.names.get(id) ?? MISSING_NAME) : MISSING_NAME);

  const activeByUser = new Map<string, GrantRow>();
  for (const grant of input.grants) {
    if (grant.revoked_at === null) activeByUser.set(grant.user_id, grant);
  }

  // Program ekibinden çıkmış ama yetkisi geri alınmamış kişi de listede kalır ki geri alınabilsin.
  const memberIds = new Set<string>([...input.programTeamIds, ...activeByUser.keys()]);

  const members = [...memberIds]
    .map((userId): PeerReviewMemberRow => {
      const grant = activeByUser.get(userId);
      const email = input.emails?.get(userId);
      return {
        userId,
        fullName: nameOf(userId),
        ...(email !== undefined ? { email } : {}),
        isSelf: userId === input.viewerId,
        isProgramTeam: input.programTeamIds.has(userId),
        activeGrant: grant ? { grantedAt: grant.granted_at, grantedByName: nameOf(grant.granted_by) } : null,
      };
    })
    .sort((a, b) => collator.compare(a.fullName, b.fullName));

  const history = input.grants
    .filter((grant): grant is GrantRow & { revoked_at: string } => grant.revoked_at !== null)
    .sort((a, b) => b.revoked_at.localeCompare(a.revoked_at))
    .map((grant) => ({
      id: grant.id,
      userName: nameOf(grant.user_id),
      grantedByName: nameOf(grant.granted_by),
      grantedAt: grant.granted_at,
      revokedByName: nameOf(grant.revoked_by),
      revokedAt: grant.revoked_at,
    }));

  return { members, history };
}

function fullName(row: { name: string | null; surname: string | null }): string {
  const value = [row.name, row.surname].filter((part) => part && part.trim()).join(" ").trim();
  return value || MISSING_NAME;
}

export async function loadPeerReviewGrants(
  deps: LoadPeerReviewGrantsDeps,
): Promise<ActionResult<PeerReviewGrantsPageData>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;

    const [roleRows, rawGrants] = await Promise.all([deps.listProgramTeamRoleRows(), deps.listGrants()]);
    const grants = grantRowsSchema.parse(rawGrants);
    const programTeamIds = activeProgramTeamIds(roleRows, deps.now?.() ?? new Date());

    const userIds = new Set<string>(programTeamIds);
    for (const grant of grants) {
      userIds.add(grant.user_id);
      userIds.add(grant.granted_by);
      if (grant.revoked_by) userIds.add(grant.revoked_by);
    }

    const users = userRowsSchema.parse(userIds.size > 0 ? await deps.listUsersByIds([...userIds]) : []);
    const names = new Map(users.map((user) => [user.id, fullName(user)]));
    const hasEmails = users.some((user) => user.email !== undefined);
    const emails = hasEmails
      ? new Map(users.map((user) => [user.id, user.email ?? null]))
      : undefined;

    return {
      ok: true,
      data: buildPeerReviewGrantsPageData({
        viewerId: auth.userId,
        programTeamIds,
        grants,
        names,
        emails,
      }),
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: PEER_REVIEW_GRANT_MESSAGES.loadFailed };
  }
}
