import { describe, expect, it } from "vitest";

import {
  INVENTORY_RESULTS_PATH,
  inventoryResultsHref,
  ITERATION_PARAM,
  parseAnswerFilter,
  parseInventoryQuery,
  PARTICIPANT_PARAM,
  SECTION_PARAM,
  SQUAD_PARAM,
  STATUS_PARAM,
  TAB_PARAM,
} from "./params";

const ID = "11111111-1111-4111-8111-111111111111";

describe("parseInventoryQuery", () => {
  it("reads the filters and the tab from the URL", () => {
    expect(
      parseInventoryQuery({ [ITERATION_PARAM]: "2", [SQUAD_PARAM]: "89", [PARTICIPANT_PARAM]: ID, [TAB_PARAM]: "cevaplar" }),
    ).toEqual({ iterationId: 2, squadId: 89, participantId: ID, tab: "answers" });
  });

  it("ignores a missing, repeated or invalid value", () => {
    expect(parseInventoryQuery({})).toEqual({ iterationId: null, squadId: null, participantId: null, tab: "baseline" });
    expect(
      parseInventoryQuery({
        [ITERATION_PARAM]: ["2", "3"],
        [SQUAD_PARAM]: "-1",
        [PARTICIPANT_PARAM]: "abc",
        [TAB_PARAM]: "other",
      }),
    ).toEqual({ iterationId: null, squadId: null, participantId: null, tab: "baseline" });
    expect(parseInventoryQuery({ [ITERATION_PARAM]: "", [SQUAD_PARAM]: "1.5" })).toMatchObject({
      iterationId: null,
      squadId: null,
    });
  });
});

describe("parseAnswerFilter", () => {
  it("reads the section and the status of the raw answers", () => {
    expect(parseAnswerFilter({ [SECTION_PARAM]: "Öz yönetim", [STATUS_PARAM]: "eksik" })).toEqual({
      section: "Öz yönetim",
      status: "missing",
    });
    expect(parseAnswerFilter({ [SECTION_PARAM]: ["a", "b"], [STATUS_PARAM]: "missing" })).toEqual({
      section: null,
      status: null,
    });
  });
});

describe("inventoryResultsHref", () => {
  const query = { iterationId: 2, squadId: 89, participantId: ID, tab: "baseline" as const };

  it("keeps the filters and leaves out the default tab", () => {
    expect(inventoryResultsHref(query)).toBe(
      `${INVENTORY_RESULTS_PATH}?gorunum=envanter&iterasyon=2&squad=89&katilimci=${ID}`,
    );
    expect(inventoryResultsHref(query, "end")).toBe(
      `${INVENTORY_RESULTS_PATH}?gorunum=envanter&iterasyon=2&squad=89&katilimci=${ID}&sekme=bitis`,
    );
  });

  it("opens the inventory view of the Results page when nothing is chosen", () => {
    expect(inventoryResultsHref({ iterationId: null, squadId: null, participantId: null, tab: "baseline" })).toBe(
      "/sonuclar/ekipler?gorunum=envanter",
    );
  });
});
