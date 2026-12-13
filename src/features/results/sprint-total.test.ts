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
      belowPeerThresholdParticipantIds: [],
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
      belowPeerThresholdParticipantIds: [],
    });
  });

  it("returns no total when nobody has an overall score", () => {
    expect(calculateSprintTotal([missing("p1"), missing("p2")])).toEqual({
      total: null,
      average: null,
      scoredCount: 0,
      missingParticipantIds: ["p1", "p2"],
      belowPeerThresholdParticipantIds: [],
    });
  });

  it("returns no total for an empty sprint", () => {
    expect(calculateSprintTotal([])).toEqual({
      total: null,
      average: null,
      scoredCount: 0,
      missingParticipantIds: [],
      belowPeerThresholdParticipantIds: [],
    });
  });

  it("rejects the same participant twice instead of counting them double", () => {
    expect(() => calculateSprintTotal([scored("p1", 4), scored("p1", 4)])).toThrow(RangeError);
  });

  it("leaves out participants with fewer than 3 completed peers but keeps them listed (AC8)", () => {
    // (4 + 3) / 2 = 3,5; p2'nin genel puanı var ama yalnızca 2 akran tamamladı
    expect(calculateSprintTotal([scored("p1", 4), fewPeers("p2", 5, 2), scored("p3", 3), fewPeers("p4", 1, 0)])).toEqual({
      total: 7,
      average: 3.5,
      scoredCount: 2,
      missingParticipantIds: [],
      belowPeerThresholdParticipantIds: ["p2", "p4"],
    });
  });

  it("returns no total when every scored participant has fewer than 3 completed peers", () => {
    expect(calculateSprintTotal([fewPeers("p1", 4, 2), missing("p2")])).toMatchObject({
      total: null,
      average: null,
      scoredCount: 0,
    });
  });
});
