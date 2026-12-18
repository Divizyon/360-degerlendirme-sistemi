// Değerlendirmelerim ekranı için saf gruplama: açık dönem görevleri, geçmiş dönemler ve sayaçlar.

import type { AssignedEvaluationItem, EvaluationTaskStatus } from "./assigned-evaluations";

export type AssignedEvaluationGroups = {
  current: AssignedEvaluationItem[];
  past: AssignedEvaluationItem[];
  /** Yalnız açık dönemdeki görevlerin durum sayıları. */
  counts: Record<EvaluationTaskStatus, number>;
  /** Açık dönem görevlerinde tamamlanma yüzdesi (görev yoksa 0). */
  percent: number;
};

export function groupAssignedEvaluations(items: AssignedEvaluationItem[]): AssignedEvaluationGroups {
  const current = items.filter((item) => item.periodStatus === "active");
  const past = items.filter((item) => item.periodStatus !== "active");
  const counts: Record<EvaluationTaskStatus, number> = {
    assigned: 0,
    draft: 0,
    submitted: 0,
    not_completed: 0,
  };
  for (const item of current) counts[item.status] += 1;
  const percent = current.length === 0 ? 0 : Math.round((counts.submitted / current.length) * 100);
  return { current, past, counts, percent };
}
