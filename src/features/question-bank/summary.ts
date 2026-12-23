import type { BankCompetency, BankQuestionView } from "./question-bank";
import { EDITABLE_QUESTION_TYPES, QUESTION_TYPE_LABELS, type BankQuestionType } from "./schemas";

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

// Efe (23 Ara): eight tones that can be told apart; the same list as the team rings (RING_COLORS in
// results/team-overview-charts.tsx, a client file, so its values cannot be read on the server).
export const COMPETENCY_COLORS = [
  "var(--accent-default)",
  "var(--status-info-fg)",
  "var(--status-success-fg)",
  "var(--status-error-fg)",
  "var(--type-technical)",
  "var(--type-peer)",
  "var(--chart-lead)",
  "var(--type-self)",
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

/**
 * With more competencies than colours two of the shown ones can share a colour: the later one gets
 * an unused colour, as long as there is one. The colours that do not clash stay as they are.
 */
export function separateShownColors(
  colors: Readonly<Record<string, string>>,
  shownNames: readonly string[],
): Record<string, string> {
  const result = { ...colors };
  const used = new Set<string>();
  const clashing: string[] = [];
  for (const name of shownNames) {
    if (used.has(result[name])) clashing.push(name);
    else used.add(result[name]);
  }
  for (const name of clashing) {
    const free = COMPETENCY_COLORS.find((color) => !used.has(color));
    if (!free) break;
    result[name] = free;
    used.add(free);
  }
  return result;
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

/**
 * Counts and percentages for every type the bank form offers, in EDITABLE_QUESTION_TYPES order,
 * zeros included (Efe, 21 Ara: "tüm soru türleri"; Doğru / yanlış was dropped, so it is not shown).
 * A type added to the form shows up here by itself.
 */
export function buildQuestionTypeDistribution(questions: readonly BankQuestionView[]): QuestionTypeCount[] {
  const total = questions.length;
  const counts = new Map<BankQuestionType, number>();
  for (const q of questions) {
    counts.set(q.questionType, (counts.get(q.questionType) ?? 0) + 1);
  }
  return EDITABLE_QUESTION_TYPES.map((type) => {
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
