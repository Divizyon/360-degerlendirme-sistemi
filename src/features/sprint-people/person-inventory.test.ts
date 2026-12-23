import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildPersonInventory } from "./person-inventory";
import { INVENTORY_LOAD_FAILED, NO_INVENTORY_TEXT, PersonInventorySection } from "./person-inventory-section";

const ME = "u-1";
const section = (overrides: Record<string, unknown>) => ({
  participant_id: ME,
  iteration_id: 7,
  team_id: 3,
  section: "İletişim",
  section_position: 1,
  baseline_score: 3,
  end_score: 3.6,
  inventory_gap: 0.6,
  compared_question_count: 4,
  ...overrides,
});
const names = { iterations: new Map([[7, "Güz 2026"]]), teams: new Map([[3, "Çınar"]]) };

describe("buildPersonInventory (kişi sayfası envanter)", () => {
  it("iki sprint çifti: kişi sayfasının sprintinin çifti, yoksa en son çift", () => {
    const pairRows = [
      section({ baseline_score: 2, end_score: 3, inventory_gap: 1, baseline_period_id: "b1", end_period_id: "e1" }),
      section({ baseline_score: 4, end_score: 4.5, inventory_gap: 0.5, baseline_period_id: "b2", end_period_id: "e2" }),
    ];
    const periods = new Map([
      ["b1", { sprintId: 122, startsAt: "2026-12-03T09:00:00Z" }],
      ["e1", { sprintId: 122, startsAt: "2026-12-16T09:00:00Z" }],
      ["b2", { sprintId: 236, startsAt: "2026-12-18T09:00:00Z" }],
      ["e2", { sprintId: 236, startsAt: "2026-12-30T09:00:00Z" }],
    ]);
    const base = { participantId: ME, iterationId: 7, sectionRows: pairRows, typeRows: [], periodOrder: [], names };
    const cell = (sprintId: number) =>
      buildPersonInventory({ ...base, pairs: { sprintId, periods } }).groups[0]?.sections[0];
    expect(cell(122)).toMatchObject({ baseline: 2, end: 3 });
    expect(cell(236)).toMatchObject({ baseline: 4, end: 4.5 });
    expect(cell(999)).toMatchObject({ baseline: 4, end: 4.5 });
  });

  it("keeps the person's rows of the sprint's iteration and the latest stored inventory type scores", () => {
    const inventory = buildPersonInventory({
      participantId: ME,
      iterationId: 7,
      sectionRows: [
        section({}),
        section({ section: "Takım", section_position: 2, end_score: null, inventory_gap: null }),
        section({ iteration_id: 8 }),
        section({ participant_id: "u-2" }),
      ],
      typeRows: [
        { period_id: "p1", evaluation_type: "baseline_inventory", score: 2 },
        { period_id: "p2", evaluation_type: "baseline_inventory", score: "3.1" },
        { period_id: "p2", evaluation_type: "self", score: 5 },
      ],
      periodOrder: ["p1", "p2"],
      names,
    });
    expect(inventory.overall).toEqual({ baseline: 3.1, end: null });
    expect(inventory.groups).toHaveLength(1);
    expect(inventory.groups[0].sections.map((cell) => cell.section)).toEqual(["İletişim", "Takım"]);
  });

  it("renders the section table, the empty text and the load error", () => {
    const inventory = buildPersonInventory({
      participantId: ME,
      iterationId: 7,
      sectionRows: [section({})],
      typeRows: [],
      periodOrder: [],
      names,
    });
    const html = renderToStaticMarkup(createElement(PersonInventorySection, { inventory }));
    expect(html).toContain("Envanter testi sonuçları");
    expect(html).toContain("3,6");
    expect(html).toMatch(/lucide-arrow-up[\s\S]*?\+0,6/);

    const empty = buildPersonInventory({ participantId: ME, iterationId: 7, sectionRows: [], typeRows: [], periodOrder: [], names });
    expect(renderToStaticMarkup(createElement(PersonInventorySection, { inventory: empty }))).toContain(NO_INVENTORY_TEXT);
    expect(renderToStaticMarkup(createElement(PersonInventorySection, { inventory: null }))).toContain(INVENTORY_LOAD_FAILED);
  });
});
