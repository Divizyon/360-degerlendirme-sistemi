import { describe, expect, it } from "vitest";

import type { AssignedEvaluationItem } from "./assigned-evaluations";
import {
  formatShortDateTime,
  formatTimeLeft,
  groupAssignedEvaluations,
  initials,
  isAnonymousRelation,
  taskPercent,
} from "./assigned-evaluations-groups";

function item(
  id: string,
  status: AssignedEvaluationItem["status"],
  periodStatus: AssignedEvaluationItem["periodStatus"],
): AssignedEvaluationItem {
  return {
    id,
    rateeName: "Ayşe",
    relation: "teammate",
    relationLabel: "Akran değerlendirmesi",
    periodId: "p",
    periodTitle: "Dönem",
    periodStatus,
    periodEndsAt: "2026-12-21T15:00:00Z",
    periodStartsAt: null,
    completedAt: null,
    status,
    statusLabel: status,
    progress: null,
  };
}

describe("groupAssignedEvaluations", () => {
  it("görev yoksa yüzde 0 olur", () => {
    expect(groupAssignedEvaluations([]).percent).toBe(0);
  });

  it("açık ve kapalı dönemleri ayırır, sayaçları yalnız açık dönemden alır", () => {
    const result = groupAssignedEvaluations([
      item("1", "submitted", "active"),
      item("2", "draft", "active"),
      item("3", "assigned", "active"),
      item("4", "assigned", "active"),
      item("5", "submitted", "closed"),
    ]);
    expect(result.current).toHaveLength(4);
    expect(result.past.map((i) => i.id)).toEqual(["5"]);
    expect(result.counts).toEqual({ assigned: 2, draft: 1, submitted: 1, not_completed: 0 });
    expect(result.percent).toBe(25);
  });
});

describe("yardımcılar", () => {
  it("anonim ilişkileri tanır", () => {
    expect(isAnonymousRelation("teammate")).toBe(true);
    expect(isAnonymousRelation("member_to_mentor")).toBe(true);
    expect(isAnonymousRelation("mentor")).toBe(false);
    expect(isAnonymousRelation("self")).toBe(false);
  });

  it("görev yüzdesini soru sayısından hesaplar", () => {
    expect(taskPercent({ status: "draft", progress: { answered: 3, total: 8 } })).toBe(38);
    expect(taskPercent({ status: "submitted", progress: null })).toBe(100);
    expect(taskPercent({ status: "assigned", progress: null })).toBe(0);
  });

  it("kalan süreyi gün, saat ya da dakika olarak yazar", () => {
    const now = Date.parse("2026-12-18T15:00:00Z");
    expect(formatTimeLeft("2026-12-21T16:00:00Z", now)).toBe("3 gün");
    expect(formatTimeLeft("2026-12-18T20:30:00Z", now)).toBe("5 saat");
    expect(formatTimeLeft("2026-12-18T15:40:00Z", now)).toBe("40 dk");
    expect(formatTimeLeft("2026-12-18T14:00:00Z", now)).toBe("Kapandı");
  });

  it("kısa tarih Türkiye saatiyle yazılır", () => {
    expect(formatShortDateTime("2026-12-21T15:00:00Z")).toBe("21 Ara 18:00");
  });

  it("baş harfleri alır", () => {
    expect(initials("Ayşe Nur Yılmaz")).toBe("AY");
    expect(initials("ilker")).toBe("İ");
    expect(initials("  ")).toBe("?");
  });
});
