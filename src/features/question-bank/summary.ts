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
  /** Distinct period count per bank_question_id. */
  usageByQuestionId: Record<string, number>;
};

const COMPETENCY_COLORS = [
  "var(--accent-default)",
  "var(--status-info-fg)",
  "var(--status-success-fg)",
  "var(--chart-self)",
  "var(--chart-lead)",
  "var(--chart-peer)",
] as const;

const TYPE_COLORS: Record<BankQuestionType, string> = {
  scale: "var(--accent-default)",
  multiple_choice: "var(--status-info-fg)",
  open_ended: "var(--status-success-fg)",
  true_false: "var(--chart-lead)",
};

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
export function buildCompetencyDistribution(questions: readonly BankQuestionView[]): CompetencyCount[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    counts.set(q.competencyName, (counts.get(q.competencyName) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count], index) => ({
      name,
      count,
      colorVar: COMPETENCY_COLORS[index % COMPETENCY_COLORS.length],
    }));
}

/** Computes question type counts and percentages for the progress bars. */
export function buildQuestionTypeDistribution(questions: readonly BankQuestionView[]): QuestionTypeCount[] {
  const total = questions.length;
  if (total === 0) return [];
  const counts = new Map<BankQuestionType, number>();
  for (const q of questions) {
    counts.set(q.questionType, (counts.get(q.questionType) ?? 0) + 1);
  }
  const order: BankQuestionType[] = ["scale", "multiple_choice", "open_ended", "true_false"];
  return order
    .filter((type) => (counts.get(type) ?? 0) > 0)
    .map((type) => {
      const count = counts.get(type) ?? 0;
      return {
        type,
        label: QUESTION_TYPE_LABELS[type],
        count,
        percent: Math.round((count / total) * 100),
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
