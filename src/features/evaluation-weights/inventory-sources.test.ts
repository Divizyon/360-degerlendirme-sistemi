import { describe, expect, it } from "vitest";

import { checkInventorySources, INVENTORY_SOURCE_MESSAGES, toInventoryOptions } from "./inventory-sources";

describe("toInventoryOptions (karar #94)", () => {
  it("groups the team's inventory periods by type, newest first, and marks the ones not closed", () => {
    expect(
      toInventoryOptions([
        { id: "b1", title: "Başlangıç Ekim", source: "baseline_inventory", status: "closed", starts_at: "2026-10-01" },
        { id: "b2", title: null, source: "baseline_inventory", status: "closed", starts_at: "2026-11-01" },
        { id: "e1", title: "Bitiş", source: "end_inventory", status: "active", starts_at: "2026-12-01" },
        { id: "s1", title: "Sprint", source: "system", status: "closed", starts_at: "2026-12-01" },
      ]),
    ).toEqual({
      baseline_inventory: [
        { id: "b2", label: "Adsız envanter dönemi" },
        { id: "b1", label: "Başlangıç Ekim" },
      ],
      end_inventory: [{ id: "e1", label: "Bitiş (henüz kapanmadı)" }],
    });
  });
});

describe("checkInventorySources", () => {
  const options = { baseline_inventory: [{ id: "b1", label: "B" }], end_inventory: [{ id: "e1", label: "E" }] };

  it("accepts a period of the right type and no source at all", () => {
    expect(
      checkInventorySources(
        [
          { evaluationType: "baseline_inventory", sourcePeriodId: "b1" },
          { evaluationType: "end_inventory", sourcePeriodId: null },
          { evaluationType: "self" },
        ],
        options,
      ),
    ).toBeNull();
  });

  it("refuses a period of the other type or another team", () => {
    expect(checkInventorySources([{ evaluationType: "baseline_inventory", sourcePeriodId: "e1" }], options)).toBe(
      INVENTORY_SOURCE_MESSAGES.invalid,
    );
    expect(checkInventorySources([{ evaluationType: "end_inventory", sourcePeriodId: "x" }], options)).toBe(
      INVENTORY_SOURCE_MESSAGES.invalid,
    );
  });
});
