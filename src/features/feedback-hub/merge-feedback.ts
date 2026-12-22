// "Tüm ekipler" on the received tab: the published feedback of every team in one sprint as one. Pure.
import type { MyFeedbackPageData } from "@/features/my-feedback/load-my-feedback";

function mean(values: readonly (number | null)[]): number | null {
  const scores = values.filter((value): value is number => value !== null);
  return scores.length === 0 ? null : scores.reduce((sum, value) => sum + value, 0) / scores.length;
}

/**
 * Scores: plain mean of the teams' scores (the database gives one average per team, not the number of raters);
 * a missing score is left out, never 0. Comments are put in text order, so their place does not tell the team.
 */
export function mergeFeedback(parts: readonly MyFeedbackPageData[], label: string): MyFeedbackPageData {
  const [first] = parts;
  const competencies = new Map<string, { name: string; scores: (number | null)[] }>();
  for (const item of parts.flatMap((part) => part.competencies)) {
    const entry = competencies.get(item.competencyId) ?? { name: item.name, scores: [] };
    entry.scores.push(item.score);
    competencies.set(item.competencyId, entry);
  }
  return {
    ...first,
    selectedPeriod: first.selectedPeriod ? { ...first.selectedPeriod, label } : null,
    hasFeedback: parts.some((part) => part.hasFeedback),
    overallScore: mean(parts.map((part) => part.overallScore)),
    competencies: [...competencies]
      .map(([competencyId, { name, scores }]) => ({ competencyId, name, score: mean(scores) }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr")),
    comments: parts.flatMap((part) => part.comments).sort((a, b) => a.text.localeCompare(b.text, "tr")),
  };
}
