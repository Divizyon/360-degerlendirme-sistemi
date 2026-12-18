import type { BankCompetency, BankQuestionView } from "./question-bank";
import { QUESTION_TYPE_LABELS, type BankQuestionType } from "./schemas";

export type CompetencyCount = {
  name: string;
  count: number;
  colorVar: string;
};

export type QuestionTypeCount = {
  type: BankQuestionType;
  label: string;
  count: number;
  percent: number;
  colorVar: string;
};

export type PeriodQuestionLink = {
  bankQuestionId: string;
  periodId: string;
};

export type QuestionBankStats = {
  activeCount: number;
  archivedCount: number;
  /**
   * Distinct period count per bank_question_id (period_questions rows that
   * came from the bank). null when it could not be read: the list then shows
   * "—", never a made-up 0.
   */
  usageByQuestionId: Record<string, number> | null;
};

export const COMPETENCY_COLORS = [
  "var(--accent-default)",
  "var(--status-info-fg)",
  "var(--status-success-fg)",
  "var(--chart-self)",
  "var(--status-warning-fg)",
  "var(--chart-lead)",
] as const;

export const TYPE_COLORS: Record<BankQuestionType, string> = {
  scale: "var(--accent-default)",
  multiple_choice: "var(--status-info-fg)",
  open_ended: "var(--status-success-fg)",
  true_false: "var(--chart-lead)",
};

/** Assigns a stable palette token to each competency name for pills, donut, and tags. */
export function buildCompetencyColorMap(
  competencies: readonly BankCompetency[],
  questions: readonly BankQuestionView[],
): Record<string, string> {
  const map: Record<string, string> = {};
  let index = 0;
  for (const c of competencies) {
    if (!(c.name in map)) {
      map[c.name] = COMPETENCY_COLORS[index % COMPETENCY_COLORS.length];
      index += 1;
    }
  }
  for (const q of questions) {
    if (!(q.competencyName in map)) {
      map[q.competencyName] = COMPETENCY_COLORS[index % COMPETENCY_COLORS.length];
      index += 1;
    }
  }
  return map;
}

/** Counts distinct periods in which each bank question has been used. */
export function countUsagePerQuestion(links: readonly PeriodQuestionLink[]): Record<string, number> {
  const periodsByQuestion = new Map<string, Set<string>>();
  for (const link of links) {
    let set = periodsByQuestion.get(link.bankQuestionId);
    if (!set) {
      set = new Set<string>();
      periodsByQuestion.set(link.bankQuestionId, set);
    }
    set.add(link.periodId);
  }
  const counts: Record<string, number> = {};
  for (const [id, periods] of periodsByQuestion.entries()) {
    counts[id] = periods.size;
  }
  return counts;
}

/** Finds the most-used question among the given list (usage > 0). */
export function findMostUsedQuestion(
  questions: readonly BankQuestionView[],
  usageByQuestionId: Record<string, number>,
): { body: string; count: number } | null {
  let best: { body: string; count: number } | null = null;
  for (const q of questions) {
    const count = usageByQuestionId[q.id] ?? 0;
    if (count > 0 && (best === null || count > best.count)) {
      best = { body: q.body, count };
    }
  }
  return best;
}

/** Computes competency counts sorted descending for the donut chart and legend. */
export function buildCompetencyDistribution(
  questions: readonly BankQuestionView[],
  colorMap?: Record<string, string>,
): CompetencyCount[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    counts.set(q.competencyName, (counts.get(q.competencyName) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count], index) => ({
      name,
      count,
      colorVar: colorMap?.[name] ?? COMPETENCY_COLORS[index % COMPETENCY_COLORS.length],
    }));
}

/** Computes question type counts and percentages for the 3 core bars (+ true_false if present). */
export function buildQuestionTypeDistribution(questions: readonly BankQuestionView[]): QuestionTypeCount[] {
  const total = questions.length;
  const counts = new Map<BankQuestionType, number>();
  for (const q of questions) {
    counts.set(q.questionType, (counts.get(q.questionType) ?? 0) + 1);
  }
  const core: BankQuestionType[] = ["scale", "multiple_choice", "open_ended"];
  const types: BankQuestionType[] =
    (counts.get("true_false") ?? 0) > 0 ? [...core, "true_false"] : core;
  return types.map((type) => {
    const count = counts.get(type) ?? 0;
    return {
      type,
      label: QUESTION_TYPE_LABELS[type],
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
      colorVar: TYPE_COLORS[type],
    };
  });
}

/** Finds active competencies that have 0 or 1 question in the given list. */
export function findLowCompetencies(
  competencies: readonly BankCompetency[],
  questions: readonly BankQuestionView[],
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    counts.set(q.competencyName, (counts.get(q.competencyName) ?? 0) + 1);
  }
  return competencies
    .filter((c) => c.isActive)
    .map((c) => ({ name: c.name, count: counts.get(c.name) ?? 0 }))
    .filter((c) => c.count <= 1)
    .sort((a, b) => a.count - b.count);
}
