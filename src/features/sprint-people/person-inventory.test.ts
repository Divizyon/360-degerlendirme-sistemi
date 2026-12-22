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
    expect(html).toContain("+0,6 · Artış");

    const empty = buildPersonInventory({ participantId: ME, iterationId: 7, sectionRows: [], typeRows: [], periodOrder: [], names });
    expect(renderToStaticMarkup(createElement(PersonInventorySection, { inventory: empty }))).toContain(NO_INVENTORY_TEXT);
    expect(renderToStaticMarkup(createElement(PersonInventorySection, { inventory: null }))).toContain(INVENTORY_LOAD_FAILED);
  });
});
