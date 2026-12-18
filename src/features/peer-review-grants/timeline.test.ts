import { describe, expect, it } from "vitest";

import type { PeerReviewGrantsPageData } from "./load-peer-review-grants";
import { buildGrantAuditTimeline } from "./timeline";

describe("buildGrantAuditTimeline", () => {
  it("combines active grants and revoked history newest-first", () => {
    const data: PeerReviewGrantsPageData = {
      members: [
        {
          userId: "u1",
          fullName: "Ayşe Kurt",
          isSelf: false,
          isProgramTeam: true,
          activeGrant: { grantedAt: "2026-12-17T19:55:00Z", grantedByName: "Mehmet Tan" },
        },
      ],
      history: [
        {
          id: "h1",
          userName: "Burak Şen",
          grantedByName: "Elif Kaya",
          grantedAt: "2026-12-12T09:02:00Z",
          revokedByName: "Elif Kaya",
          revokedAt: "2026-12-15T11:20:00Z",
        },
      ],
    };

    const events = buildGrantAuditTimeline(data);
    expect(events.map((e) => [e.kind, e.actorName, e.targetName])).toEqual([
      ["granted", "Mehmet Tan", "Ayşe Kurt"],
      ["revoked", "Elif Kaya", "Burak Şen"],
      ["granted", "Elif Kaya", "Burak Şen"],
    ]);
  });
});
