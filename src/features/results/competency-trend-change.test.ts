import { describe, expect, it } from "vitest";

import type { CompetencyTrendPeriodPoint, TrendPointStatus } from "./competency-trend";
import { seriesChange } from "./competency-trend-change";

const series = (score: number | null, status: TrendPointStatus = "comparable") => ({
  score,
  status,
  deltaFromPrevious: null,
  isProgress: false,
});

const point = (title: string, self: ReturnType<typeof series>): CompetencyTrendPeriodPoint => ({
  periodId: title,
  periodTitle: title,
  source: "system",
  sourceLabel: "Sistem",
  dateIso: "2026-12-01",
  dateLabel: "01.12.2026",
  scaleKey: "1-5",
  self,
  peer: series(null, "missing"),
  mentor: series(null, "missing"),
  programTeam: series(null, "missing"),
});

describe("seriesChange", () => {
  it("ilk ve son karşılaştırılabilir puan arasındaki farkı verir; uygun olmayan dönemleri atlar", () => {
    const result = seriesChange(
      [
        point("Başlangıç", series(2.5)),
        point("Sprint 1", series(4, "scale_mismatch")),
        point("Sprint 2", series(3.25)),
        point("Sprint 3", series(null, "missing")),
      ],
      "self",
    );
    expect(result).toEqual({ firstTitle: "Başlangıç", lastTitle: "Sprint 2", first: 2.5, last: 3.25, delta: 0.75 });
  });

  it("iki karşılaştırılabilir dönem yoksa null döner", () => {
    expect(seriesChange([point("A", series(3))], "self")).toBeNull();
    expect(seriesChange([point("A", series(3)), point("B", series(3))], "peer")).toBeNull();
  });
});
