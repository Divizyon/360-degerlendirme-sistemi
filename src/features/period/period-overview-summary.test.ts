import { describe, expect, it } from "vitest";

import { overviewSummaryText } from "./period-overview-summary";
import type { PeriodListStatus } from "./period-status";

const rows = (...statuses: PeriodListStatus[]) => statuses.map((status) => ({ status }));

describe("overviewSummaryText", () => {
  it("counts the rows and each status in the design order, labels in lower case", () => {
    expect(overviewSummaryText(rows("draft", "closed", "active", "closed", "draft", "closed"))).toBe(
      "6 değerlendirme · 3 kapandı · 1 açık · 2 taslak",
    );
  });

  it("leaves out statuses with no row", () => {
    expect(overviewSummaryText(rows("active", "active"))).toBe("2 değerlendirme · 2 açık");
  });

  it("names approved, published and unknown with the shared labels", () => {
    expect(overviewSummaryText(rows("approved", "published", "unknown"))).toBe(
      "3 değerlendirme · 1 onaylandı · 1 yayımlandı · 1 bilinmiyor",
    );
  });

  it("shows only the total for an empty list", () => {
    expect(overviewSummaryText([])).toBe("0 değerlendirme");
  });
});
