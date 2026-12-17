import { describe, expect, it } from "vitest";

import {
  buildAnswerChanges,
  buildTeamProgress,
  compareSection,
  formatGap,
  gapDirection,
  initialsOf,
  listGroups,
  memberHighlights,
} from "./inventory-progress";
import type { AnswerChangeRow, SectionProgressRow } from "./schemas";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";
const D = "00000000-0000-4000-8000-00000000000d";

function row(
  participant: string,
  section: string,
  position: number,
  baseline: number | null,
  end: number | null,
  gap: number | null = baseline !== null && end !== null ? end - baseline : null,
  extra: Partial<SectionProgressRow> = {},
): SectionProgressRow {
  return {
    participant_id: participant,
    iteration_id: 1,
    team_id: 10,
    section,
    section_position: position,
    baseline_score: baseline,
    end_score: end,
    inventory_gap: gap,
    compared_question_count: gap === null ? 0 : 4,
    ...extra,
  };
}

const NAMES = new Map([
  [A, "Ayşe Kara"],
  [B, "Barış Ak"],
  [C, "Cem Su"],
  [D, "Deniz Gök"],
]);

describe("formatGap and gapDirection", () => {
  it("writes a signed value with one decimal", () => {
    expect(formatGap(0.55)).toBe("+0,6");
    expect(formatGap(-0.34)).toBe("−0,3");
    expect(formatGap(0.04)).toBe("0,0");
    expect(formatGap(-0.04)).toBe("0,0");
  });

  it("uses the rounded value for the direction", () => {
    expect(gapDirection(0.2)).toBe("up");
    expect(gapDirection(-0.2)).toBe("down");
    expect(gapDirection(0.04)).toBe("same");
  });
});

describe("initialsOf", () => {
  it("takes the first and last name's first letters", () => {
    expect(initialsOf("deniz arslan")).toBe("DA");
    expect(initialsOf("Ali Veli Can")).toBe("AC");
    expect(initialsOf("İpek")).toBe("İ");
  });
});

describe("listGroups", () => {
  it("lists each iteration and team once, newest iteration first", () => {
    const rows = [
      row(A, "X", 1, 3, 4, 1, { iteration_id: 1 }),
      row(B, "X", 1, 3, 4, 1, { iteration_id: 2 }),
      row(C, "X", 1, 3, 4, 1, { iteration_id: 2 }),
    ];
    expect(listGroups(rows).map((group) => group.key)).toEqual(["2-10", "1-10"]);
  });
});

describe("buildTeamProgress", () => {
  const rows = [
    row(A, "İletişim", 1, 3, 4),
    row(A, "Teknik", 5, 2, 2.5),
    row(B, "İletişim", 1, 3.5, 3),
    row(B, "Teknik", 5, 3, 3.5),
    // C: no end inventory.
    row(C, "İletişim", 1, 3, null),
    row(C, "Teknik", 5, 3, null),
    // D: both inventories but nothing comparable.
    row(D, "İletişim", 1, 3, 4, null),
  ];
  const progress = buildTeamProgress(rows, NAMES);

  it("orders sections by position and members by name", () => {
    expect(progress.sections.map((s) => s.section)).toEqual(["İletişim", "Teknik"]);
    expect(progress.members.map((m) => m.name)).toEqual(["Ayşe Kara", "Barış Ak", "Cem Su", "Deniz Gök"]);
  });

  it("gives every member every section and a status", () => {
    const deniz = progress.members.find((m) => m.participantId === D);
    expect(deniz?.sections).toHaveLength(2);
    expect(deniz?.sections[1]).toEqual({ section: "Teknik", baseline: null, end: null, gap: null, comparedQuestions: 0 });
    expect(progress.members.map((m) => m.status)).toEqual(["compared", "compared", "no_end", "not_comparable"]);
  });

  it("averages gaps only where a gap exists", () => {
    expect(progress.members[0].averageGap).toBeCloseTo(0.75);
    expect(progress.members[1].averageGap).toBeCloseTo(0);
    expect(progress.members[2].averageGap).toBeNull();
    expect(progress.comparedMemberCount).toBe(2);
    expect(progress.teamAverageGap).toBeCloseTo(0.375);
  });

  it("finds the section with the highest average gap", () => {
    expect(progress.sections[0].averageGap).toBeCloseTo(0.25);
    expect(progress.sections[1].averageGap).toBeCloseTo(0.5);
    expect(progress.bestSections.map((s) => s.section)).toEqual(["Teknik"]);
  });

  it("shows a placeholder for a member without a name", () => {
    const result = buildTeamProgress([row(A, "X", 1, 3, 4)], new Map());
    expect(result.members[0].name).toBe("Ad bilgisi yok");
  });

  it("has no best section when nothing is comparable", () => {
    const result = buildTeamProgress([row(C, "X", 1, 3, null)], NAMES);
    expect(result.bestSections).toEqual([]);
    expect(result.teamAverageGap).toBeNull();
  });
});

describe("compareSection", () => {
  it("ranks members by gap and leaves out the ones without a gap with a reason (AC4)", () => {
    const progress = buildTeamProgress(
      [
        row(A, "İletişim", 1, 3, 4),
        row(B, "İletişim", 1, 3.5, 3),
        row(C, "İletişim", 1, 3, null),
        row(D, "İletişim", 1, 3, 4, null),
        row(D, "Teknik", 2, 3, 4),
      ],
      NAMES,
    );
    const result = compareSection(progress, "İletişim");
    expect(result.ranked.map((m) => m.name)).toEqual(["Ayşe Kara", "Barış Ak"]);
    expect(result.mostImproved.map((m) => m.name)).toEqual(["Ayşe Kara"]);
    expect(result.mostDeclined.map((m) => m.name)).toEqual(["Barış Ak"]);
    expect(result.excluded).toEqual([
      { participantId: C, name: "Cem Su", reason: "Bitiş envanteri sonucu yok" },
      { participantId: D, name: "Deniz Gök", reason: "Bu bölümde karşılaştırılabilir soru yok" },
    ]);
  });

  it("lists every member when they tie on the shown value", () => {
    const progress = buildTeamProgress(
      [row(A, "X", 1, 3, 3.62, 0.62), row(B, "X", 1, 3, 3.58, 0.58), row(C, "X", 1, 3, 3.2, 0.2)],
      NAMES,
    );
    const result = compareSection(progress, "X");
    expect(result.mostImproved.map((m) => m.name)).toEqual(["Ayşe Kara", "Barış Ak"]);
    expect(result.mostDeclined).toEqual([]);
  });

  it("names no one when no gap is above or below zero", () => {
    const progress = buildTeamProgress([row(A, "X", 1, 3, 3, 0), row(B, "X", 1, 4, 4, 0)], NAMES);
    const result = compareSection(progress, "X");
    expect(result.mostImproved).toEqual([]);
    expect(result.mostDeclined).toEqual([]);
    expect(result.ranked).toHaveLength(2);
  });

  it("says why a member without a baseline is left out", () => {
    const progress = buildTeamProgress([row(A, "X", 1, null, 4)], NAMES);
    expect(compareSection(progress, "X").excluded[0].reason).toBe("Başlangıç envanteri sonucu yok");
  });
});

describe("memberHighlights", () => {
  it("returns the best and worst sections, ties included", () => {
    const progress = buildTeamProgress(
      [row(A, "X", 1, 3, 4), row(A, "Y", 2, 3, 4), row(A, "Z", 3, 3, 3)],
      NAMES,
    );
    const result = memberHighlights(progress.members[0]);
    expect(result.best.map((c) => c.section)).toEqual(["X", "Y"]);
    expect(result.worst.map((c) => c.section)).toEqual(["Z"]);
  });

  it("has no worst section when all gaps are equal", () => {
    const progress = buildTeamProgress([row(A, "X", 1, 3, 4), row(A, "Y", 2, 2, 3)], NAMES);
    expect(memberHighlights(progress.members[0]).worst).toEqual([]);
  });
});

describe("buildAnswerChanges", () => {
  it("orders by position and joins multiple answers", () => {
    const rows: AnswerChangeRow[] = [
      {
        participant_id: A,
        iteration_id: 1,
        section: "Teknik",
        position: 2,
        inventory_question_id: "q2",
        question_text: "Araçlar?",
        baseline_answers: ["Git", "Figma"],
        end_answers: ["Git", "Figma", "Jira"],
        is_changed: true,
      },
      {
        participant_id: A,
        iteration_id: 1,
        section: "Teknik",
        position: 1,
        inventory_question_id: "q1",
        question_text: "Alan?",
        baseline_answers: ["Frontend"],
        end_answers: null,
        is_changed: null,
      },
    ];
    expect(buildAnswerChanges(rows)).toEqual([
      { questionId: "q1", section: "Teknik", question: "Alan?", before: "Frontend", after: null, changed: null },
      {
        questionId: "q2",
        section: "Teknik",
        question: "Araçlar?",
        before: "Git, Figma",
        after: "Git, Figma, Jira",
        changed: true,
      },
    ]);
  });
});
