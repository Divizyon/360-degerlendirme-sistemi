import { describe, expect, it } from "vitest";

import { periodScope, splitTeam, type ScopePeriod } from "./period-scope";

const period = (id: string, team: string, teamId: number, iterationId: number | null = 2): ScopePeriod => ({
  id,
  label: `${team} · Sprint ${id}`,
  iterationId,
  teamId,
});
const periods = [period("a2", "360° Değerlendirme", 1), period("b1", "Program İzleme", 2), period("a1", "360° Değerlendirme", 1), period("b0", "Program İzleme", 2, 1), period("a0", "360° Değerlendirme", 1, 1)];
const names = new Map([[2, "2026 Güz Dönemi"]]);

describe("periodScope", () => {
  it("keeps one team and one iteration apart from the others", () => {
    const scope = periodScope(periods, periods[0]!, names);
    expect(scope.periods.map((p) => p.id)).toEqual(["a2", "a1"]);
    expect([scope.iterationKey, scope.teamKey]).toEqual(["2", "1"]);
    expect(scope.teams.map((t) => [t.label, t.periodId])).toEqual([
      ["360° Değerlendirme", "a2"],
      ["Program İzleme", "b1"],
    ]);
  });

  it("opens the same team in another iteration, and names an unknown iteration by its number", () => {
    const { iterations } = periodScope(periods, periods[0]!, names);
    expect(iterations).toEqual([
      { key: "2", label: "2026 Güz Dönemi", periodId: "a2" },
      { key: "1", label: "İterasyon 1", periodId: "a0" },
    ]);
  });

  it("reads the team only from a title that has one", () => {
    expect(splitTeam("Program İzleme · Sprint 1 ara")).toEqual({ team: "Program İzleme", rest: "Sprint 1 ara" });
    expect(splitTeam("Sprint 1 ara · 2. değerlendirme").team).toBeNull();
  });
});
