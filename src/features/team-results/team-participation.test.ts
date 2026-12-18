import { describe, expect, it } from "vitest";

import { participationLabel, summarizeTeamParticipation, summarizeTeamParticipationRpc } from "./team-participation";

describe("summarizeTeamParticipation", () => {
  it("counts distinct raters with a completed task and the completion percent per period", () => {
    const result = summarizeTeamParticipation([
      { periodId: "p1", raterId: "a", status: "completed", removedAt: null },
      { periodId: "p1", raterId: "a", status: "completed", removedAt: null },
      { periodId: "p1", raterId: "b", status: "draft", removedAt: null },
      { periodId: "p1", raterId: "c", status: "completed", removedAt: null },
      { periodId: "p2", raterId: "a", status: "pending", removedAt: null },
    ]);
    expect(result.get("p1")).toEqual({ raterCount: 2, percent: 75 });
    expect(result.get("p2")).toEqual({ raterCount: 0, percent: 0 });
  });

  it("ignores removed tasks and leaves periods without tasks out", () => {
    const result = summarizeTeamParticipation([
      { periodId: "p1", raterId: "a", status: "completed", removedAt: "2026-12-01T00:00:00Z" },
      { periodId: "p1", raterId: "b", status: "not_completed", removedAt: null },
    ]);
    expect(result.get("p1")).toEqual({ raterCount: 0, percent: 0 });
    expect(summarizeTeamParticipation([]).size).toBe(0);
    expect(
      summarizeTeamParticipation([{ periodId: "p3", raterId: "a", status: "completed", removedAt: "x" }]).has("p3"),
    ).toBe(false);
  });
});

describe("summarizeTeamParticipationRpc", () => {
  it("maps aggregate RPC rows per period with null raterCount and ignores zero-assigned rows", () => {
    const result = summarizeTeamParticipationRpc([
      { periodId: "p1", assignedCount: 20, completedCount: 12, participationRate: 60 },
      { periodId: "p2", assignedCount: 0, completedCount: 0, participationRate: null },
    ]);
    expect(result.get("p1")).toEqual({ raterCount: null, percent: 60 });
    expect(result.has("p2")).toBe(false);
  });
});

describe("participationLabel", () => {
  it("formats the counts and falls back to a dash without data", () => {
    expect(participationLabel({ raterCount: 12, percent: 84 })).toBe("12 değerlendiren · %84 katılım");
    expect(participationLabel({ raterCount: null, percent: 60 })).toBe("— değerlendiren · %60 katılım");
    expect(participationLabel({ raterCount: 0, percent: null })).toBe("0 değerlendiren · %— katılım");
    expect(participationLabel(null)).toBe("— değerlendiren · %— katılım");
  });
});
