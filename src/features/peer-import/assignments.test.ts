import { describe, expect, it } from "vitest";

import { matchPeerAssignments, missingPeerAssignments, type PeerAssignment } from "./assignments";

const anon = (rowNumber: number, rateeId = "p-ayse") => ({ rowNumber, raterId: null, rateeId });
const known = (rowNumber: number, raterId: string, rateeId = "p-ayse") => ({ rowNumber, raterId, rateeId });

describe("missingPeerAssignments", () => {
  it("opens one assignment per new rater–ratee pair", () => {
    const existing: PeerAssignment[] = [{ id: "a1", rater_id: "p-mehmet", ratee_id: "p-ayse", status: "completed" }];

    expect(missingPeerAssignments([known(2, "p-mehmet"), known(3, "p-zeynep"), known(4, "p-zeynep")], existing)).toEqual([
      { rater_id: "p-zeynep", ratee_id: "p-ayse", rater_type: "teammate" },
    ]);
  });

  it("opens an anonymous assignment per anonymous row, reusing pending ones left by an earlier try", () => {
    const existing: PeerAssignment[] = [
      { id: "x1", rater_id: null, ratee_id: "p-ayse", status: "pending" },
      { id: "x2", rater_id: null, ratee_id: "p-ayse", status: "completed" },
    ];

    expect(missingPeerAssignments([anon(2), anon(3), anon(4, "p-mehmet")], existing)).toEqual([
      { rater_id: null, ratee_id: "p-ayse", rater_type: "teammate" },
      { rater_id: null, ratee_id: "p-mehmet", rater_type: "teammate" },
    ]);
  });
});

describe("matchPeerAssignments", () => {
  it("maps known rows to their pair and anonymous rows to distinct pending assignments", () => {
    const existing: PeerAssignment[] = [
      { id: "a-known", rater_id: "p-mehmet", ratee_id: "p-ayse", status: "completed" },
      { id: "x2", rater_id: null, ratee_id: "p-ayse", status: "pending" },
      { id: "x1", rater_id: null, ratee_id: "p-ayse", status: "pending" },
      { id: "x0", rater_id: null, ratee_id: "p-ayse", status: "completed" },
    ];

    const result = matchPeerAssignments([known(2, "p-mehmet"), anon(3), anon(4)], existing);

    expect([...result]).toEqual([
      [2, "a-known"],
      [3, "x1"],
      [4, "x2"],
    ]);
  });

  it("fails when a row has no assignment, so nothing is written", () => {
    expect(() => matchPeerAssignments([anon(2)], [])).toThrow(/row 2/);
  });
});
