import { describe, expect, it } from "vitest";

import {
  isAllSelected,
  selectAllLabel,
  toggleAllSelection,
  ownSquads,
  sprintOwnParticipantCount,
  buildSavePlan,
  CONTINUE_MESSAGES,
  continueBlocker,
  distinctParticipantCount,
  estimateEvaluationCount,
  evaluationCountText,
  nextStepIndex,
  openEvaluationWarning,
  periodInputFor,
  previewOnlyTypes,
  relationGroupsOfTypes,
  repeatNote,
  reviewNotes,
  reviewRows,
  SAVE_BLOCKER_MESSAGES,
  saveBlockers,
  sprintCardDetail,
  sprintCardStatus,
  sprintCode,
  sprintStatusPill,
  toAssignmentSprints,
  toggleSelection,
  type WizardSquad,
  type WizardSprint,
} from "./sprint-wizard";
import { SCHEDULE_MESSAGES } from "./sprint-wizard-schedule";

const NOW = new Date("2026-12-20T09:00:00.000Z");
const SCHEDULE = {
  startsOn: "2026-12-23",
  endsOn: "2026-12-25",
  autoSend: true,
  sendReminders: true,
};
const EMPTY_DATES = { ...SCHEDULE, startsOn: "", endsOn: "" };

function squad(overrides: Partial<WizardSquad> = {}): WizardSquad {
  return {
    teamId: 1,
    teamName: "Divizyon Günlüğü",
    participantCount: 13,
    leadCount: 2,
    mentorNames: ["Demo Hesap", "Seed Mentor 21"],
    existingCount: 0,
    openCount: 0,
    nextRound: 1,
    ...overrides,
  };
}

function sprint(overrides: Partial<WizardSprint> = {}): WizardSprint {
  return {
    id: 11,
    name: "Marketplace",
    code: "SPR-03",
    displayName: "Sprint 3 · Marketplace",
    startsOn: "2026-12-14",
    endsOn: "2026-12-25",
    status: "none",
    squads: [squad()],
    ...overrides,
  };
}

describe("sprint card", () => {
  it("maps the squad periods' shared status to the pill", () => {
    expect(sprintCardStatus([])).toBe("none");
    expect(sprintCardStatus(["closed", "active"])).toBe("active");
    expect(sprintCardStatus(["closed", "closed"])).toBe("closed");
    expect(sprintStatusPill("active")).toMatchObject({
      label: "Dolduruluyor",
      tone: "light",
    });
    expect(sprintStatusPill("draft")).toMatchObject({
      label: "Taslak",
      tone: "dark",
    });
    expect(sprintStatusPill("closed").label).toBe("Sonuç paylaşılmadı");
    expect(sprintStatusPill("approved").label).toBe("Sonuç paylaşılmadı");
    expect(sprintStatusPill("published").label).toBe("Sonuç paylaşıldı");
    expect(sprintStatusPill("none").label).toBe("Oluşturulmadı");
  });

  it("writes the code, participants and mentors", () => {
    expect(sprintCode(1)).toBe("SPR-01");
    expect(sprintCode(null)).toBe("SPR");
    const two = sprint({
      squads: [
        squad(),
        squad({
          teamId: 2,
          participantCount: 10,
          mentorNames: ["Ayşe Kaya", "Demo Hesap"],
        }),
      ],
    });
    expect(sprintCardDetail(two)).toBe(
      "SPR-03 · 23 katılımcı · Mentor: Ayşe Kaya, Demo Hesap, Seed Mentor 21",
    );
    expect(
      sprintCardDetail(sprint({ squads: [squad({ mentorNames: [] })] })),
    ).toBe("SPR-03 · 13 katılımcı");
  });
});

describe("toggleSelection (multiple choice)", () => {
  it("adds and removes, keeping the screen order", () => {
    const order = [9, 10, 11, 12];
    expect(toggleSelection([], 11, order)).toEqual([11]);
    expect(toggleSelection([11], 9, order)).toEqual([9, 11]);
    expect(toggleSelection([9, 11], 11, order)).toEqual([9]);
  });
});

describe("estimate (task 043 rules, squad by squad)", () => {
  // Sprint 3 squad 1 in the local data: 13 members, 2 leads, 2 mentors, peer 4
  // → 13 + 13 + 52 + 44 + 26 + 52 = 200 generated tasks.
  it("matches the generated Sprint 3 tasks of one squad", () => {
    expect(
      estimateEvaluationCount(
        [sprint()],
        [
          ...([
            "progress_survey",
            "self",
            "teammate",
            "lead",
            "technical",
            "mentor",
          ] as const),
        ],
        4,
      ),
    ).toBe(200);
  });

  it("passes the squads to the estimate and adds sprints", () => {
    const two = [
      sprint(),
      sprint({
        id: 12,
        squads: [
          squad({
            teamId: 2,
            participantCount: 10,
            leadCount: 1,
            mentorNames: ["A"],
          }),
        ],
      }),
    ];
    expect(toAssignmentSprints(two)[1]).toEqual({
      id: 12,
      name: "Marketplace",
      participantCount: 10,
      leadCount: 1,
      mentorCount: 1,
      squads: [{ participantCount: 10, leadCount: 1, mentorCount: 1 }],
    });
    expect(estimateEvaluationCount(two, ["self"], 4)).toBe(23);
    expect(estimateEvaluationCount([], ["self"], 4)).toBe(0);
    expect(evaluationCountText(1234)).toBe("1.234 değerlendirme oluşacak");
  });
});

describe("types", () => {
  it("saves only the real relations; the prototype ones are preview only", () => {
    expect(
      relationGroupsOfTypes([
        "progress_survey",
        "self",
        "teammate",
        "lead",
        "technical",
        "mentor",
      ]),
    ).toEqual(["self", "peer", "mentor"]);
    expect(
      previewOnlyTypes(["self", "lead", "technical", "progress_survey"]),
    ).toEqual(["lead", "technical", "progress_survey"]);
  });
});

describe("steps", () => {
  const ok = { sprintIds: [11], types: ["self"], schedule: SCHEDULE, now: NOW };

  it("moves on when the step is complete", () => {
    expect(nextStepIndex(0, ok)).toBe(1);
    expect(nextStepIndex(4, ok)).toBe(5);
    expect(nextStepIndex(5, ok)).toBe(5);
  });

  it("stays while a step is incomplete", () => {
    expect(continueBlocker("sprints", { ...ok, sprintIds: [] })).toBe(
      CONTINUE_MESSAGES.noSprint,
    );
    expect(nextStepIndex(0, { ...ok, sprintIds: [] })).toBe(0);
    expect(continueBlocker("types", { ...ok, types: [] })).toBe(
      CONTINUE_MESSAGES.noType,
    );
    expect(nextStepIndex(1, { ...ok, types: [] })).toBe(1);
    expect(nextStepIndex(4, { ...ok, schedule: EMPTY_DATES })).toBe(4);
    expect(continueBlocker("assignments", { ...ok, sprintIds: [] })).toBeNull();
  });
});

describe("save plan", () => {
  const withExisting = sprint({
    squads: [
      squad(),
      squad({ teamId: 2, teamName: "360° Değerlendirme", existingCount: 1, openCount: 1, nextRound: 2 }),
    ],
  });

  it("creates every squad, a squad with an evaluation as its next round (Efe, 21 Ara)", () => {
    const plan = buildSavePlan([withExisting]);
    const base = { sprintId: 11, sprintName: "Marketplace" };
    expect(plan.create).toEqual([
      { ...base, periodTitle: "Sprint 3 · Marketplace · Divizyon Günlüğü", teamId: 1, teamName: "Divizyon Günlüğü", round: 1, existingCount: 0, openCount: 0 },
      { ...base, periodTitle: "Sprint 3 · Marketplace · 360° Değerlendirme", teamId: 2, teamName: "360° Değerlendirme", round: 2, existingCount: 1, openCount: 1 },
    ]);
    expect(plan.repeats.map((item) => item.teamId)).toEqual([2]);
    expect(plan.open.map((item) => item.teamId)).toEqual([2]);
    expect(repeatNote(plan.repeats[0])).toBe("1 değerlendirme var, 2. değerlendirme oluşturulacak");
  });

  it("warns only when an evaluation is still open", () => {
    expect(openEvaluationWarning([])).toBeNull();
    expect(openEvaluationWarning([{ sprintName: "Marketplace", teamName: "A" }])).toBe(
      "Açık (taslak ya da devam eden) bir değerlendirmesi olan squad var: Marketplace · A. Yeni değerlendirme onunla aynı anda açık olacak.",
    );
    // A closed earlier evaluation: a repeat, but no warning.
    const closed = buildSavePlan([sprint({ squads: [squad({ existingCount: 1, nextRound: 2 })] })]);
    expect(closed.repeats).toHaveLength(1);
    expect(closed.open).toEqual([]);
  });

  it("builds the createPeriodAction input with the real relations only", () => {
    expect(
      periodInputFor(
        { sprintId: 11, teamId: 1, periodTitle: "Sprint 3 · Marketplace" },
        ["self", "teammate", "lead", "mentor"],
        4,
        SCHEDULE,
      ),
    ).toEqual({
      source: "system",
      title: "Sprint 3 · Marketplace",
      sprintId: "11",
      teamId: "1",
      relationGroups: ["self", "peer", "mentor"],
      peerCount: "4",
      startsAt: "2026-12-23T09:00",
      endsAt: "2026-12-25T18:00",
    });
  });

  it("lists what blocks saving", () => {
    const base = {
      sprints: [withExisting],
      types: ["self", "teammate"] as const,
      peerCount: 4,
      schedule: SCHEDULE,
      now: NOW,
    };
    expect(saveBlockers({ ...base, types: [...base.types] })).toEqual([]);
    expect(saveBlockers({ ...base, types: ["lead", "technical"] })).toContain(
      SAVE_BLOCKER_MESSAGES.noRealType,
    );
    expect(
      saveBlockers({ ...base, types: ["teammate"], peerCount: 2 }),
    ).toContain(SAVE_BLOCKER_MESSAGES.peerTooLow);
    expect(saveBlockers({ ...base, types: ["self"], peerCount: 2 })).toEqual(
      [],
    );
    expect(saveBlockers({ ...base, types: ["self"], sprints: [] })).toEqual([
      SAVE_BLOCKER_MESSAGES.noSprint,
    ]);
    // A squad with an evaluation is no longer a blocker: it gets the next round.
    const allExisting = sprint({
      squads: [squad({ existingCount: 1, nextRound: 2 })],
    });
    expect(saveBlockers({ ...base, types: ["self"], sprints: [allExisting] })).toEqual([]);
    expect(
      saveBlockers({ ...base, types: ["self"], sprints: [sprint({ squads: [] })] }),
    ).toEqual([SAVE_BLOCKER_MESSAGES.nothingToCreate]);
    expect(
      saveBlockers({ ...base, types: ["self"], schedule: EMPTY_DATES }),
    ).toEqual([
      SCHEDULE_MESSAGES.startsRequired,
      SCHEDULE_MESSAGES.endsRequired,
    ]);
  });
});

describe("review", () => {
  it("summarises the selection", () => {
    const sprints = [
      sprint({ name: "Marketplace" }),
      sprint({
        id: 12,
        name: "Program İzleme",
        squads: [squad(), squad({ teamId: 2, participantCount: 10 })],
      }),
    ];
    expect(distinctParticipantCount(sprints)).toBe(23);
    expect(
      reviewRows({
        iterationName: "Güz 2026 Dönemi",
        sprints,
        types: ["self", "mentor"],
        peerCount: 4,
        schedule: SCHEDULE,
      }),
    ).toEqual([
      { label: "Dönem", value: "Güz 2026" },
      { label: "Sprintler", value: "Marketplace, Program İzleme" },
      { label: "Katılımcı", value: "23" },
      { label: "Türler", value: "Öz, Mentor" },
      {
        label: "Toplam değerlendirme",
        value: String(13 + 52 + 13 + 52 + 10 + 40),
      },
      { label: "Süre", value: "23 Ara – 25 Ara" },
    ]);
  });

  it("notes what is not saved", () => {
    const notes = reviewNotes(["self", "lead", "technical"], SCHEDULE);
    expect(notes[0]).toBe(
      "Lead, Teknik: yalnız önizleme, bu sürümde kaydedilmez.",
    );
    expect(notes).toContain(
      "Otomatik gönderim ve hatırlatma bu sürümde elle yapılır.",
    );
    expect(reviewNotes(["self"], SCHEDULE)[0]).not.toContain("önizleme");
    expect(
      reviewNotes(["self"], { autoSend: false, sendReminders: false }),
    ).not.toContain("Otomatik gönderim ve hatırlatma bu sürümde elle yapılır.");
  });
});

describe("sprintOwnParticipantCount (user, 20 Ara)", () => {
  const squad = (
    teamId: number,
    teamName: string,
    participantCount: number,
  ) => ({
    teamId,
    teamName,
    participantCount,
    leadCount: 0,
    mentorNames: [],
    existingCount: 0,
    openCount: 0,
    nextRound: 1,
  });
  it("counts the squad named like the sprint", () => {
    expect(
      sprintOwnParticipantCount({
        name: "Divizyon Günlüğü",
        squads: [squad(1, "Divizyon Günlüğü", 14), squad(3, "Marketplace", 9)],
      }),
    ).toBe(14);
  });
  it("falls back to every squad when no name matches", () => {
    expect(
      sprintOwnParticipantCount({
        name: "Sprint 5",
        squads: [squad(1, "A", 4), squad(2, "B", 5)],
      }),
    ).toBe(9);
  });
});

describe("042 EK 8: a sprint is its own squad", () => {
  const ownSprint = sprint({
    name: "Divizyon Günlüğü",
    displayName: "Sprint 1 · Divizyon Günlüğü",
    squads: [
      squad({ teamId: 1, teamName: "Divizyon Günlüğü", participantCount: 13 }),
      squad({ teamId: 2, teamName: "Marketplace", participantCount: 10, existingCount: 1, nextRound: 2 }),
      squad({ teamId: 3, teamName: "Program İzleme", participantCount: 14 }),
    ],
  });

  it("keeps only the squad named like the sprint (case and spaces ignored)", () => {
    expect(ownSquads(ownSprint).map((item) => item.teamId)).toEqual([1]);
    expect(ownSquads({ name: " divizyon günlüğü ", squads: ownSprint.squads }).map((item) => item.teamId)).toEqual([1]);
    expect(sprintOwnParticipantCount(ownSprint)).toBe(13);
  });

  it("falls back to every squad when none matches", () => {
    const other = { ...ownSprint, name: "Başka" };
    expect(ownSquads(other).map((item) => item.teamId)).toEqual([1, 2, 3]);
    expect(sprintOwnParticipantCount(other)).toBe(37);
  });

  it("estimates, reviews and saves the own squad only, with the sprint title", () => {
    expect(estimateEvaluationCount([ownSprint], ["self"], 4)).toBe(13);
    expect(toAssignmentSprints([ownSprint])[0].squads).toEqual([{ participantCount: 13, leadCount: 2, mentorCount: 2 }]);
    expect(distinctParticipantCount([ownSprint])).toBe(13);
    expect(buildSavePlan([ownSprint])).toEqual({
      create: [
        {
          sprintId: 11,
          sprintName: "Divizyon Günlüğü",
          periodTitle: "Sprint 1 · Divizyon Günlüğü",
          teamId: 1,
          teamName: "Divizyon Günlüğü",
          round: 1,
          existingCount: 0,
          openCount: 0,
        },
      ],
      repeats: [],
      open: [],
    });
    expect(periodInputFor(buildSavePlan([ownSprint]).create[0], ["self"], 4, SCHEDULE).title).toBe(
      "Sprint 1 · Divizyon Günlüğü",
    );
  });

  it("creates the own squad's next evaluation when its period exists", () => {
    const done = sprint({
      name: "Marketplace",
      squads: [squad({ teamId: 3, teamName: "Marketplace", existingCount: 1, nextRound: 2 }), squad({ teamId: 1 })],
    });
    const plan = buildSavePlan([done]);
    expect(plan.create.map((item) => [item.teamId, item.round])).toEqual([[3, 2]]);
    expect(plan.repeats.map((item) => item.teamId)).toEqual([3]);
  });
});

describe("042 EK 9: select all sprints", () => {
  const all = [9, 10, 11, 12];

  it("selects every sprint unless all are selected, then clears", () => {
    expect(toggleAllSelection([], all)).toEqual(all);
    expect(toggleAllSelection([11], all)).toEqual(all);
    expect(toggleAllSelection([12, 9, 10, 11], all)).toEqual([]);
  });

  it("labels the button by the current selection", () => {
    expect(isAllSelected([9, 10], all)).toBe(false);
    expect(isAllSelected(all, all)).toBe(true);
    expect(isAllSelected([], [])).toBe(false);
    expect(selectAllLabel(false)).toBe("Tümünü seç");
    expect(selectAllLabel(true)).toBe("Seçimi kaldır");
  });
});

describe("buildSavePlan titles (PR #209 review 5)", () => {
  const squad = { participantCount: 5, leadCount: 0, mentorNames: [], existingCount: 0, openCount: 0, nextRound: 1 };
  const sprint = {
    id: 21,
    name: "Marketplace",
    code: "SPR-02",
    displayName: "Sprint 2 · Marketplace",
    startsOn: "2026-12-14",
    endsOn: "2026-12-25",
    status: "none" as const,
    squads: [
      { ...squad, teamId: 1, teamName: "Çınar" },
      { ...squad, teamId: 2, teamName: "Meşe" },
    ],
  };

  it("adds the squad's name, so the squads of one sprint get different titles", () => {
    expect(buildSavePlan([sprint]).create.map((pair) => pair.periodTitle)).toEqual([
      "Sprint 2 · Marketplace · Çınar",
      "Sprint 2 · Marketplace · Meşe",
    ]);
  });

  it("writes a squad named like the sprint once", () => {
    const own = { ...sprint, squads: [{ ...squad, teamId: 3, teamName: "marketplace" }] };
    expect(buildSavePlan([own]).create[0].periodTitle).toBe("Sprint 2 · Marketplace");
  });
});
