import { describe, expect, it } from "vitest";

import { formatScore } from "./calculate-results";
import { calculateSprintTotal } from "./sprint-total";

const scored = (participantId: string, score: number) => ({
  participantId,
  overall: { status: "scored" as const, score },
  completedPeerCount: 3,
});

const fewPeers = (participantId: string, score: number, completedPeerCount: number) => ({
  participantId,
  overall: { status: "scored" as const, score },
  completedPeerCount,
});

const missing = (participantId: string) => ({
  participantId,
  overall: { status: "missingData" as const, missingTypeIds: ["teammate"] },
  completedPeerCount: 0,
});

describe("calculateSprintTotal", () => {
  it("adds up the participants' overall scores", () => {
    expect(calculateSprintTotal([scored("p1", 4), scored("p2", 3.5), scored("p3", 2.25)])).toEqual({
      total: 9.75,
      average: 3.25,
      scoredCount: 3,
      missingParticipantIds: [],
      noPeerParticipantIds: [],
    });
  });

  it("does not round in between; only the display rounds", () => {
    // 3.33 + 3.33 + 3.33 = 9.99 → "10,0" on screen, not 3 × "3,3" = 9.9
    const { total } = calculateSprintTotal([scored("p1", 3.33), scored("p2", 3.33), scored("p3", 3.33)]);

    expect(total).toBeCloseTo(9.99, 10);
    expect(formatScore(total!)).toBe("10,0");
  });

  it("averages only over participants with an overall score", () => {
    // (4 + 3) / 2 = 3,5; eksik katılımcı sıfır sayılsaydı 7 / 3 = 2,33 olurdu
    const { average } = calculateSprintTotal([scored("p1", 4), missing("p2"), scored("p3", 3)]);

    expect(average).toBe(3.5);
  });

  it("leaves out participants without an overall score and lists them, not as zero", () => {
    expect(calculateSprintTotal([scored("p1", 4), missing("p2"), scored("p3", 3)])).toEqual({
      total: 7,
      average: 3.5,
      scoredCount: 2,
      missingParticipantIds: ["p2"],
      noPeerParticipantIds: [],
    });
  });

  it("returns no total when nobody has an overall score", () => {
    expect(calculateSprintTotal([missing("p1"), missing("p2")])).toEqual({
      total: null,
      average: null,
      scoredCount: 0,
      missingParticipantIds: ["p1", "p2"],
      noPeerParticipantIds: [],
    });
  });

  it("returns no total for an empty sprint", () => {
    expect(calculateSprintTotal([])).toEqual({
      total: null,
      average: null,
      scoredCount: 0,
      missingParticipantIds: [],
      noPeerParticipantIds: [],
    });
  });

  it("rejects the same participant twice instead of counting them double", () => {
    expect(() => calculateSprintTotal([scored("p1", 4), scored("p1", 4)])).toThrow(RangeError);
  });

  // PO, 22 Aralık 2026: en az 3 akran şartı kalktı. 1-2 akranlı katılımcı toplama girer;
  // hiç akranı tamamlamamış (0) katılımcı yine girmez ama listelenir (AC8).
  it("counts participants with 1 or 2 completed peers and leaves out only those with none", () => {
    // (4 + 5 + 3 + 2) / 4 = 3,5; p4'ün genel puanı var ama hiç akran tamamlamadı
    expect(
      calculateSprintTotal([
        scored("p1", 4),
        fewPeers("p2", 5, 2),
        fewPeers("p3", 3, 1),
        fewPeers("p4", 1, 0),
        fewPeers("p5", 2, 2),
      ]),
    ).toEqual({
      total: 14,
      average: 3.5,
      scoredCount: 4,
      missingParticipantIds: [],
      noPeerParticipantIds: ["p4"],
    });
  });

  it.each([1, 2])("counts a participant with exactly %s completed peer(s) in the total", (peers) => {
    expect(calculateSprintTotal([fewPeers("p1", 4, peers)])).toEqual({
      total: 4,
      average: 4,
      scoredCount: 1,
      missingParticipantIds: [],
      noPeerParticipantIds: [],
    });
  });

  it("returns no total when every scored participant has no completed peer", () => {
    expect(calculateSprintTotal([fewPeers("p1", 4, 0), missing("p2")])).toEqual({
      total: null,
      average: null,
      scoredCount: 0,
      missingParticipantIds: ["p2"],
      noPeerParticipantIds: ["p1"],
    });
  });

  it("lists a participant without an overall score as missing, not as no-peer, even with 0 peers", () => {
    expect(calculateSprintTotal([missing("p1")]).noPeerParticipantIds).toEqual([]);
  });
});
