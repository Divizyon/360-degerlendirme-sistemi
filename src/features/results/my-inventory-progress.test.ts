import { describe, expect, it } from "vitest";

import {
  buildMyInventoryProgress,
  inventoryChangeLabel,
  listMyInventoryGroups,
  myAnswerChangeRowsSchema,
  myInventoryHighlights,
  selectMyInventoryGroup,
  type MyAnswerChangeRow,
  type MyInventoryGroup,
} from "./my-inventory-progress";
import type { MemberSectionCell } from "@/features/mentor-inventory-progress/inventory-progress";
import type { SectionProgressRow } from "@/features/mentor-inventory-progress/schemas";

const USER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";

function sectionRow(
  participantId: string,
  section: string,
  position: number,
  baseline: number | null,
  end: number | null,
  gap: number | null,
  extra: Partial<SectionProgressRow> = {},
): SectionProgressRow {
  return {
    participant_id: participantId,
    iteration_id: 7,
    team_id: 9,
    section,
    section_position: position,
    baseline_score: baseline,
    end_score: end,
    inventory_gap: gap,
    compared_question_count: gap === null ? 0 : 2,
    ...extra,
  };
}

function answerRow(
  participantId: string,
  questionId: string,
  position: number,
  changed: boolean | null,
  extra: Partial<MyAnswerChangeRow> = {},
): MyAnswerChangeRow {
  return {
    participant_id: participantId,
    iteration_id: 7,
    team_id: 9,
    section: "İletişim",
    position,
    inventory_question_id: questionId,
    question_text: "Soru " + questionId,
    baseline_answers: ["önce"],
    end_answers: ["sonra"],
    is_changed: changed,
    ...extra,
  };
}

function cell(section: string, gap: number | null): MemberSectionCell {
  return { section, baseline: 3, end: gap === null ? null : 3 + gap, gap, comparedQuestions: gap === null ? 0 : 2 };
}

const GROUP: MyInventoryGroup = {
  key: "7-9",
  iterationId: 7,
  teamId: 9,
  label: "İterasyon 7",
};

describe("listMyInventoryGroups and selectMyInventoryGroup", () => {
  it("lists distinct iteration-team groups newest first and labels multiple teams", () => {
    const rows = [
      sectionRow(USER, "A", 1, 2, 3, 1, { iteration_id: 6, team_id: 9 }),
      sectionRow(USER, "A", 1, 2, 3, 1, { iteration_id: 7, team_id: 9 }),
      sectionRow(USER, "A", 1, 2, 3, 1, { iteration_id: 7, team_id: 10 }),
    ];
    const groups = listMyInventoryGroups(rows, {
      iterations: new Map([[6, "Bahar"], [7, "Güz"]]),
      teams: new Map([[9, "Mobil"], [10, "Web"]]),
    });

    expect(groups.map(({ key, label }) => [key, label])).toEqual([
      ["7-9", "Güz · Mobil"],
      ["7-10", "Güz · Web"],
      ["6-9", "Bahar · Mobil"],
    ]);
  });

  it("lists each sprint's inventory pair on its own, with only that pair's rows", () => {
    const rows = [
      sectionRow(USER, "A", 1, 2, 3, 1, { baseline_period_id: "b1", end_period_id: "e1" }),
      sectionRow(USER, "A", 1, 5, null, null, { baseline_period_id: "b2", end_period_id: null }),
    ];
    const groups = listMyInventoryGroups(rows, {
      iterations: new Map([[7, "Güz"]]),
      teams: new Map(),
      periodSprints: [
        { period_id: "b1", sprint_name: "Sprint 1", starts_on: "2026-11-25" },
        { period_id: "b2", sprint_name: "Sprint 2", starts_on: "2026-12-04" },
      ],
    });
    expect(groups.map((group) => group.label)).toEqual(["Güz · Sprint 2", "Güz · Sprint 1"]);
    expect(buildMyInventoryProgress(USER, groups[1], rows, [])?.sections).toMatchObject([{ baseline: 2, end: 3, gap: 1 }]);
    expect(buildMyInventoryProgress(USER, groups[0], rows, [])?.status).toBe("no_end");
  });

  it("uses the first array query value, falls back to newest for unknown values, and returns null when empty", () => {
    const groups = [
      { ...GROUP, key: "8-9", iterationId: 8 },
      { ...GROUP, key: "7-9", iterationId: 7 },
    ];
    expect(selectMyInventoryGroup(groups, ["7-9", "8-9"])?.key).toBe("7-9");
    expect(selectMyInventoryGroup(groups, "missing")?.key).toBe("8-9");
    expect(selectMyInventoryGroup([], "7-9")).toBeNull();
  });
});

describe("myInventoryHighlights", () => {
  it("returns all sections tied for the largest positive and negative shown differences", () => {
    const result = myInventoryHighlights([
      cell("Gelişim A", 0.4),
      cell("Gelişim B", 0.44),
      cell("Gerileme A", -0.3),
      cell("Gerileme B", -0.31),
      cell("Sabit", 0),
      cell("Eksik", null),
    ]);

    expect(result.mostImproved.map((item) => item.section)).toEqual(["Gelişim A", "Gelişim B"]);
    expect(result.mostDeclined.map((item) => item.section)).toEqual(["Gerileme A", "Gerileme B"]);
  });

  it("does not call all-negative values improvements or all-zero values changes", () => {
    const negative = myInventoryHighlights([cell("A", -0.3), cell("B", -0.3)]);
    const zero = myInventoryHighlights([cell("A", 0), cell("B", 0), cell("C", null)]);

    expect(negative.mostImproved).toEqual([]);
    expect(negative.mostDeclined.map((item) => item.section)).toEqual(["A", "B"]);
    expect(zero).toEqual({ mostImproved: [], mostDeclined: [] });
  });

  it("does not return highlights when no section has a comparable difference", () => {
    expect(myInventoryHighlights([cell("A", null)])).toEqual({
      mostImproved: [],
      mostDeclined: [],
    });
  });
});

describe("inventoryChangeLabel", () => {
  it.each([
    [0, "Değişmedi"],
    [0.04, "Değişmedi"],
    [0.05, "Artış"],
    // Same rounding as the rest of the project (formatScore / mentor roundOne:
    // Math.round((x + EPSILON) * 10) / 10), so −0,05 shows as 0,0 here as on
    // the mentor screen (Kararlar 5: the same on both screens).
    [-0.05, "Değişmedi"],
    [-0.06, "Azalış"],
  ])("labels the displayed rounded gap %s", (gap, expected) => {
    expect(inventoryChangeLabel(gap)).toBe(expected);
  });
});

describe("buildMyInventoryProgress", () => {
  it("reports missing baseline, missing end, and no common scored questions without inventing a difference", () => {
    const cases = [
      {
        section: sectionRow(USER, "Başlangıç yok", 1, null, 4, null),
        expected: "no_baseline",
      },
      {
        section: sectionRow(USER, "Bitiş yok", 2, 3, null, null),
        expected: "no_end",
      },
      {
        section: sectionRow(USER, "Ortak puan yok", 3, 3, 3, null),
        expected: "not_comparable",
      },
    ] as const;

    for (const item of cases) {
      const result = buildMyInventoryProgress(USER, GROUP, [item.section], []);
      expect(result?.status).toBe(item.expected);
      expect(result?.sections[0].gap).toBeNull();
      expect(result?.highlights).toEqual({ mostImproved: [], mostDeclined: [] });
    }
  });

  it("returns null when the selected group has no rows for this participant", () => {
    expect(buildMyInventoryProgress(USER, GROUP, [], [])).toBeNull();
    expect(
      buildMyInventoryProgress(
        USER,
        GROUP,
        [sectionRow(OTHER, "Başka kişi", 1, 2, 4, 2)],
        [],
      ),
    ).toBeNull();
  });

  it("keeps only this participant and the selected iteration-team in sections and answer changes", () => {
    const sections = [
      sectionRow(USER, "Kendi bölümüm", 1, 2, 3, 1),
      sectionRow(OTHER, "Gizli bölüm", 2, 1, 5, 4),
      sectionRow(USER, "Başka grup", 3, 2, 5, 3, { team_id: 10 }),
    ];
    const answers = [
      answerRow(USER, "q1", 1, true),
      answerRow(USER, "q2", 2, false),
      answerRow(USER, "q3", 3, null),
      answerRow(OTHER, "private", 0, true),
      answerRow(USER, "other-team", 0, true, { team_id: 10 }),
    ];

    const result = buildMyInventoryProgress(USER, GROUP, sections, answers);

    expect(result?.sections.map((item) => item.section)).toEqual(["Kendi bölümüm"]);
    expect(result?.answers.map((item) => [item.questionId, item.changed])).toEqual([
      ["q1", true],
      ["q2", false],
      ["q3", null],
    ]);
  });
});

describe("myAnswerChangeRowsSchema", () => {
  it("requires team_id to be a number or null", () => {
    const valid = answerRow(USER, "q1", 1, true);
    expect(myAnswerChangeRowsSchema.safeParse([valid]).success).toBe(true);
    expect(myAnswerChangeRowsSchema.safeParse([{ ...valid, team_id: null }]).success).toBe(true);
    const missingTeam = Object.fromEntries(Object.entries(valid).filter(([key]) => key !== "team_id"));
    expect(myAnswerChangeRowsSchema.safeParse([missingTeam]).success).toBe(false);
    expect(myAnswerChangeRowsSchema.safeParse([{ ...valid, team_id: "9" }]).success).toBe(false);
  });
});
