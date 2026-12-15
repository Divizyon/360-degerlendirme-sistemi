import { describe, expect, it } from "vitest";

import { initialPeriodId, type InventoryPeriodRow, toInventoryPeriodOptions } from "./inventory-periods";

const row: InventoryPeriodRow = {
  id: "period-1",
  title: null,
  sprint_id: 3,
  team_id: 7,
  starts_at: "2026-11-01T09:00:00+03:00",
  ends_at: "2026-11-15T18:00:00+03:00",
  status: "draft",
  result_status: "pending",
};
const sprints = [{ id: 3, name: "Sprint 3" }];
const teams = [
  { id: 7, name: "Squad A" },
  { id: 8, name: "Squad B" },
];

describe("toInventoryPeriodOptions", () => {
  it("tells the periods of two squads in the same sprint apart", () => {
    const options = toInventoryPeriodOptions([row, { ...row, id: "period-2", team_id: 8 }], sprints, teams);
    expect(options).toEqual([
      { id: "period-1", label: "Sprint 3 · Squad A · 1 Kas 2026 – 15 Kas 2026 · Taslak" },
      { id: "period-2", label: "Sprint 3 · Squad B · 1 Kas 2026 – 15 Kas 2026 · Taslak" },
    ]);
  });

  it("uses the title of an older period without sprint and squad", () => {
    const [option] = toInventoryPeriodOptions(
      [{ ...row, title: "Eski envanter", sprint_id: null, team_id: null, status: "closed", result_status: "published" }],
      sprints,
      teams,
    );
    expect(option.label).toBe("Eski envanter · 1 Kas 2026 – 15 Kas 2026 · Yayımlandı");
  });

  it("leaves out a sprint or squad name that cannot be read", () => {
    const [option] = toInventoryPeriodOptions([row], [], []);
    expect(option.label).toBe("1 Kas 2026 – 15 Kas 2026 · Taslak");
  });
});

describe("initialPeriodId", () => {
  it("preselects only when there is a single period", () => {
    const one = { id: "period-1", label: "A" };
    expect(initialPeriodId([one])).toBe("period-1");
    expect(initialPeriodId([one, { id: "period-2", label: "B" }])).toBe("");
    expect(initialPeriodId([])).toBe("");
  });

  it("preselects the period of the address only when it is in the list", () => {
    const periods = [{ id: "period-1", label: "A" }, { id: "period-2", label: "B" }];
    expect(initialPeriodId(periods, "period-2")).toBe("period-2");
    expect(initialPeriodId(periods, "period-3")).toBe("");
    expect(initialPeriodId(periods, ["period-2"])).toBe("");
  });
});
