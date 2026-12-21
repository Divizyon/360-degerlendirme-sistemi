import { describe, expect, it, vi } from "vitest";

import type { WizardSprint } from "./sprint-wizard";
import { saveOutcomeSummary, saveSprintWizard, type SprintWizardSaveDeps } from "./sprint-wizard-save";

const SPRINT: WizardSprint = {
  id: 11,
  name: "Marketplace",
  code: "SPR-01",
  displayName: "Sprint 1 · Marketplace",
  startsOn: "2026-12-14",
  endsOn: "2026-12-25",
  status: "none",
  squads: [
    { teamId: 1, teamName: "A", participantCount: 5, leadCount: 0, mentorNames: [], existingCount: 0, openCount: 0, nextRound: 1 },
    { teamId: 3, teamName: "C", participantCount: 5, leadCount: 0, mentorNames: [], existingCount: 1, openCount: 1, nextRound: 2 },
  ],
};
const INPUT = {
  sprints: [SPRINT],
  types: ["self", "lead"] as ("self" | "lead")[],
  peerCount: 4,
  schedule: { startsOn: "2026-12-23", endsOn: "2026-12-25" },
};

function deps(overrides: Partial<SprintWizardSaveDeps> = {}): SprintWizardSaveDeps {
  let next = 0;
  return {
    createPeriod: vi.fn(async () => ({ ok: true as const, data: { id: `new-${++next}` } })),
    generateAssignments: vi.fn(async () => ({ ok: true as const, data: { created: 5 } })),
    startPeriod: vi.fn(async () => ({ ok: true as const, data: { notified: 5, notifyFailed: false } })),
    ...overrides,
  };
}

describe("saveSprintWizard", () => {
  it("draft: creates every squad, also one with an open evaluation (its next round), nothing else", async () => {
    const d = deps();
    const outcome = await saveSprintWizard({ ...INPUT, mode: "draft" }, d);
    expect(d.createPeriod).toHaveBeenCalledTimes(2);
    expect(d.createPeriod).toHaveBeenCalledWith(
      expect.objectContaining({ teamId: "1", relationGroups: ["self"], startsAt: "2026-12-23T09:00", endsAt: "2026-12-25T18:00" }),
    );
    expect(d.generateAssignments).not.toHaveBeenCalled();
    expect(d.startPeriod).not.toHaveBeenCalled();
    expect(outcome.created.map((item) => item.periodId)).toEqual(["new-1", "new-2"]);
    expect(saveOutcomeSummary(outcome, "draft")).toBe("2 taslak dönem oluşturuldu.");
  });

  it("send: creates, generates assignments, then starts each period", async () => {
    const calls: string[] = [];
    const d = deps({
      generateAssignments: vi.fn(async (id: string) => {
        calls.push(`generate ${id}`);
        return { ok: true as const, data: {} };
      }),
      startPeriod: vi.fn(async (id: string) => {
        calls.push(`start ${id}`);
        return id === "new-2" ? { ok: false as const, message: "Sorular hazır değil." } : { ok: true as const, data: {} };
      }),
    });
    const outcome = await saveSprintWizard({ ...INPUT, mode: "send" }, d);
    expect(calls).toEqual(["generate new-1", "start new-1", "generate new-2", "start new-2"]);
    expect(outcome.started.map((item) => item.periodId)).toEqual(["new-1"]);
    expect(outcome.problems).toEqual(["Marketplace · C: Sorular hazır değil."]);
    expect(saveOutcomeSummary(outcome, "send")).toBe("2 taslak dönem oluşturuldu. 1 dönem başlatıldı, formlar gönderildi.");
  });

  it("lists a period opened meanwhile as a conflict and other refusals as problems", async () => {
    const d = deps({
      createPeriod: vi.fn()
        .mockResolvedValueOnce({ ok: false, message: "Zaten var.", existingPeriodId: "x" })
        .mockResolvedValueOnce({ ok: false, message: "Geçersiz form." }),
    });
    const outcome = await saveSprintWizard({ ...INPUT, mode: "send" }, d);
    expect(outcome.conflicts.map((item) => item.teamId)).toEqual([1]);
    expect(outcome.problems).toEqual(["Marketplace · C: Geçersiz form."]);
    expect(d.generateAssignments).not.toHaveBeenCalled();
    expect(saveOutcomeSummary(outcome, "draft")).toBe("0 taslak dönem oluşturuldu. 1 squad'ın dönemi zaten açık, atlandı.");
  });
});

describe("saveSprintWizard with picked questions (Soru seç)", () => {
  const ids = Array.from({ length: 60 }, (_, index) => `q${index}`);

  it("copies them into every new period, 50 per call, before assignments and start", async () => {
    const addQuestions = vi.fn(async () => ({ ok: true as const, data: { addedCount: 1 } }));
    const d = deps({ addQuestions });
    const outcome = await saveSprintWizard({ ...INPUT, mode: "send", questionIds: ids }, d);
    expect(addQuestions).toHaveBeenCalledTimes(4);
    expect(addQuestions).toHaveBeenNthCalledWith(1, { periodId: "new-1", bankQuestionIds: ids.slice(0, 50) });
    expect(addQuestions).toHaveBeenNthCalledWith(2, { periodId: "new-1", bankQuestionIds: ids.slice(50) });
    expect(outcome.started).toHaveLength(2);
  });

  it("a failed copy keeps the period a draft, lists the problem and does not start it", async () => {
    const d = deps({ addQuestions: vi.fn(async () => ({ ok: false as const, message: "Sorular döneme eklenemedi." })) });
    const outcome = await saveSprintWizard({ ...INPUT, mode: "send", questionIds: ["q1"] }, d);
    expect(outcome.created).toHaveLength(2);
    expect(outcome.started).toHaveLength(0);
    expect(d.generateAssignments).not.toHaveBeenCalled();
    expect(outcome.problems[0]).toBe("Marketplace · A: Sorular döneme eklenemedi.");
  });

  it("without picked questions nothing is copied", async () => {
    const addQuestions = vi.fn();
    await saveSprintWizard({ ...INPUT, mode: "draft" }, deps({ addQuestions }));
    expect(addQuestions).not.toHaveBeenCalled();
  });

  describe("weights (Efe, 21 Ara)", () => {
    const WEIGHTS = { typeWeights: [{ evaluationType: "self" as const, weight: 100 }], questionWeights: [] };

    it("writes the weights into every new period after its questions, before assignments", async () => {
      const calls: string[] = [];
      const d = deps({
        addQuestions: vi.fn(async ({ periodId }) => (calls.push(`copy ${periodId}`), { ok: true as const, data: {} })),
        saveWeights: vi.fn(async (periodId) => (calls.push(`weights ${periodId}`), { ok: true as const, data: undefined })),
        generateAssignments: vi.fn(async (periodId) => (calls.push(`assign ${periodId}`), { ok: true as const, data: {} })),
      });
      await saveSprintWizard({ ...INPUT, mode: "send", questionIds: ["q1"], weights: WEIGHTS }, d);
      expect(d.saveWeights).toHaveBeenCalledWith("new-1", WEIGHTS);
      expect(calls).toEqual(["copy new-1", "weights new-1", "assign new-1", "copy new-2", "weights new-2", "assign new-2"]);
    });

    it("keeps the period a draft and lists the problem when the weights fail", async () => {
      const d = deps({
        saveWeights: vi.fn(async () => ({ ok: false as const, message: "Puan ağırlıkları kaydedilemedi." })),
      });
      const outcome = await saveSprintWizard({ ...INPUT, mode: "send", weights: WEIGHTS }, d);
      expect(outcome.created).toHaveLength(2);
      expect(outcome.started).toHaveLength(0);
      expect(d.generateAssignments).not.toHaveBeenCalled();
      expect(outcome.problems[0]).toBe("Marketplace · A: Puan ağırlıkları kaydedilemedi.");
    });
  });
});
