import type { PeerReviewGrantsPageData } from "./load-peer-review-grants";

export type GrantAuditEvent = {
  id: string;
  kind: "granted" | "revoked";
  at: string;
  actorName: string;
  targetName: string;
};

/** Builds a chronological (newest-first) timeline of grant and revoke events. */
export function buildGrantAuditTimeline(data: PeerReviewGrantsPageData): GrantAuditEvent[] {
  const events: GrantAuditEvent[] = [];

  for (const member of data.members) {
    if (member.activeGrant) {
      events.push({
        id: `active-${member.userId}-${member.activeGrant.grantedAt}`,
        kind: "granted",
        at: member.activeGrant.grantedAt,
        actorName: member.activeGrant.grantedByName,
        targetName: member.fullName,
      });
    }
  }

  for (const row of data.history) {
    events.push({
      id: `hist-grant-${row.id}`,
      kind: "granted",
      at: row.grantedAt,
      actorName: row.grantedByName,
      targetName: row.userName,
    });
    events.push({
      id: `hist-revoke-${row.id}`,
      kind: "revoked",
      at: row.revokedAt,
      actorName: row.revokedByName,
      targetName: row.userName,
    });
  }

  return events.sort((a, b) => b.at.localeCompare(a.at));
}
