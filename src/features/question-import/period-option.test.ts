import { describe, expect, it } from "vitest";

import { toPeriodOption } from "./period-option";

describe("toPeriodOption", () => {
  it("shows the title with the dates in Istanbul time", () => {
    expect(
      toPeriodOption({
        id: "p1",
        title: " Sprint 3 ",
        // 21:30 UTC on 30 Nov is already 1 Dec in Istanbul.
        starts_at: "2026-11-30T21:30:00Z",
        ends_at: "2026-12-14T20:59:00Z",
      }),
    ).toEqual({ id: "p1", label: "Sprint 3 (01.12.2026 – 14.12.2026)" });
  });

  it("uses the dates alone when there is no title", () => {
    expect(
      toPeriodOption({ id: "p2", title: null, starts_at: "2026-12-01T09:00:00Z", ends_at: "2026-12-14T09:00:00Z" })
        .label,
    ).toBe("Dönem 01.12.2026 – 14.12.2026");
  });
});
