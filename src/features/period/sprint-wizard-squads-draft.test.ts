import { describe, expect, it } from "vitest";

import { restoreSprintWizardDraft, sprintWizardDraftSnapshot } from "./sprint-wizard-draft";
import type { WizardSprint } from "./sprint-wizard";

const SQUAD = { leadCount: 1, mentorNames: [], existingCount: 0, openCount: 0, nextRound: 1 };
const SPRINT_1: WizardSprint = {
  id: 122,
  name: "Sprint 1",
  code: "SPR-01",
  displayName: "Sprint 1",
  startsOn: "2026-12-03",
  endsOn: "2026-12-17",
  status: "none",
  squads: [
    { ...SQUAD, teamId: 1, teamName: "Divizyon Günlüğü", participantCount: 13 },
    { ...SQUAD, teamId: 3, teamName: "Marketplace", participantCount: 9 },
  ],
};

describe("Ekipler taslakta", () => {
  const schedule = { startsOn: "2026-12-22", endsOn: "2026-12-29", autoSend: true, sendReminders: false };
  const payload = { sprintIds: [122], types: ["self" as const], peerCount: 3, schedule, scheduleTouched: false };
  const opened = (step: number, extra: Record<string, unknown>) =>
    ({ id: "d1", kind: "sprint", step, title: "", iterationId: 97, updatedAt: "2026-12-22T10:00:00Z", payload: { ...payload, ...extra } }) as never;

  it("kaldırılan ekipler kaydedilir ve geri yüklenir; artık olmayan anahtar düşer", () => {
    const state = {
      stepIndex: 1,
      sprintIds: [122],
      excludedSquadKeys: ["122:3"],
      types: ["self" as const],
      peerCount: 3,
      schedule,
      scheduleTouched: false,
      selectedQuestions: {},
      typeWeights: {},
      competencyWeights: {},
    };
    const snapshot = sprintWizardDraftSnapshot(state, { sprints: [SPRINT_1], iterationId: 97 });
    expect(snapshot.payload).toMatchObject({ excludedSquadKeys: ["122:3"] });
    const restored = restoreSprintWizardDraft(opened(1, { excludedSquadKeys: ["122:3", "122:99"] }), { sprints: [SPRINT_1] });
    expect(restored.excludedSquadKeys).toEqual(["122:3"]);
    expect(restored.stepIndex).toBe(1);
  });

  it("Ekipler öncesi taslak: hepsi seçili, adım sırası bir kayar (Türler 1 → 2)", () => {
    const restored = restoreSprintWizardDraft(opened(1, {}), { sprints: [SPRINT_1] });
    expect(restored.excludedSquadKeys).toEqual([]);
    expect(restored.stepIndex).toBe(2);
    expect(restoreSprintWizardDraft(opened(0, {}), { sprints: [SPRINT_1] }).stepIndex).toBe(0);
  });
});
