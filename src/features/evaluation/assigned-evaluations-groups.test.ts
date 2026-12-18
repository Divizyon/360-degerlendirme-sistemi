import { describe, expect, it } from "vitest";

import type { AssignedEvaluationItem } from "./assigned-evaluations";
import { groupAssignedEvaluations } from "./assigned-evaluations-groups";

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
    status,
    statusLabel: status,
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
