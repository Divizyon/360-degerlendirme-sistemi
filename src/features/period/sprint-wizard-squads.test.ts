import { describe, expect, it } from "vitest";

import { buildSavePlan, estimateEvaluationCount, type WizardSquad, type WizardSprint } from "./sprint-wizard";
import {
  allSquadsSelected,
  applySquadSelection,
  knownSquadKeys,
  squadKey,
  sprintsWithoutSquads,
  toggleAllSquads,
  toggleSquad,
} from "./sprint-wizard-squads";

function squad(teamId: number, teamName: string, participantCount = 10): WizardSquad {
  return {
    teamId,
    teamName,
    participantCount,
    leadCount: 1,
    mentorNames: ["Mentor"],
    existingCount: 0,
    openCount: 0,
    nextRound: 1,
  };
}

// Efe (22 Ara): bir sprint birden çok ekip içerir (Sprint 1: dört squad).
const SPRINT_1: WizardSprint = {
  id: 122,
  name: "Sprint 1",
  code: "SPR-01",
  displayName: "Sprint 1",
  startsOn: "2026-12-03",
  endsOn: "2026-12-17",
  status: "none",
  squads: [squad(1, "Divizyon Günlüğü", 13), squad(3, "Marketplace", 9), squad(4, "Program İzleme", 14)],
};
const SPRINT_2: WizardSprint = { ...SPRINT_1, id: 236, name: "Sprint 2", displayName: "Sprint 2", squads: [squad(1, "Divizyon Günlüğü")] };

describe("Ekipler adımı", () => {
  it("varsayılan hepsi seçili; kaldırılan ekip planlara, sayıya ve kayda girmez", () => {
    expect(applySquadSelection([SPRINT_1], [])[0].squads.map((s) => s.teamId)).toEqual([1, 3, 4]);
    const selected = applySquadSelection([SPRINT_1], [squadKey(122, 3)]);
    expect(selected[0].squads.map((s) => s.teamName)).toEqual(["Divizyon Günlüğü", "Program İzleme"]);
    expect(buildSavePlan(selected).create.map((p) => p.teamId)).toEqual([1, 4]);
    expect(estimateEvaluationCount(selected, ["self"], 3)).toBeLessThan(estimateEvaluationCount([SPRINT_1], ["self"], 3));
  });

  it("anahtar sprint ve ekiple; aynı ekip başka sprintte ayrı seçilir", () => {
    const selected = applySquadSelection([SPRINT_1, SPRINT_2], [squadKey(236, 1)]);
    expect(selected[0].squads.map((s) => s.teamId)).toEqual([1, 3, 4]);
    expect(selected[1].squads).toEqual([]);
  });

  it("ekip seçimi ve sprint başına Tümünü seç / Seçimi kaldır", () => {
    const one = toggleSquad([], squadKey(122, 3));
    expect(one).toEqual(["122:3"]);
    expect(toggleSquad(one, "122:3")).toEqual([]);
    expect(allSquadsSelected(SPRINT_1, one)).toBe(false);
    expect(toggleAllSquads(SPRINT_1, one)).toEqual([]);
    expect(toggleAllSquads(SPRINT_1, [])).toEqual(["122:1", "122:3", "122:4"]);
    // Başka sprintin seçimi korunur.
    expect(toggleAllSquads(SPRINT_1, ["236:1"])).toEqual(["236:1", "122:1", "122:3", "122:4"]);
  });

  it("ekibi seçilmemiş sprint Devam'ı kapatır; hiç ekibi olmayan sprint kapatmaz", () => {
    const none = toggleAllSquads(SPRINT_1, []);
    expect(sprintsWithoutSquads([SPRINT_1, SPRINT_2], none).map((s) => s.id)).toEqual([122]);
    expect(sprintsWithoutSquads([{ ...SPRINT_2, squads: [] }], [])).toEqual([]);
  });

  it("taslaktan gelen anahtarlardan yalnız var olanlar kalır", () => {
    expect(knownSquadKeys([SPRINT_1], ["122:3", "122:99", "999:1", "122:3"])).toEqual(["122:3"]);
  });
});
