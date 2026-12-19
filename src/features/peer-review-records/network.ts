import type { AnswerView, RateeView } from "./load-peer-review-records";

export type EvaluationRow = {
  assignmentId: string;
  raterName: string;
  rateeId: string;
  rateeName: string;
  completedAt: string | null;
  answers: AnswerView[];
  numericAverage: number | null;
};

export type NetworkNode = {
  name: string;
  initials: string;
  receivedCount: number;
};

export type NetworkEdge = {
  fromIndex: number;
  toIndex: number;
};

export type PeerReviewNetwork = {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("tr");
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase("tr");
}

/** Computes the average of numeric 1–5 answers if at least one exists. */
export function computeNumericAverage(answers: readonly AnswerView[]): number | null {
  let sum = 0;
  let count = 0;
  for (const a of answers) {
    const trimmed = a.answer.trim();
    if (/^[1-5]$/.test(trimmed)) {
      sum += Number(trimmed);
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

/** Flattens ratee-grouped evaluations into table rows with numeric averages. */
export function flattenEvaluationRows(ratees: readonly RateeView[]): EvaluationRow[] {
  const rows: EvaluationRow[] = [];
  for (const ratee of ratees) {
    for (const evaluation of ratee.evaluations) {
      rows.push({
        assignmentId: evaluation.assignmentId,
        raterName: evaluation.raterName,
        rateeId: ratee.rateeId,
        rateeName: ratee.rateeName,
        completedAt: evaluation.completedAt,
        answers: evaluation.answers,
        numericAverage: computeNumericAverage(evaluation.answers),
      });
    }
  }
  return rows;
}

/** Builds a directed graph of rater -> ratee evaluations from the loaded ratees. */
export function buildPeerReviewNetwork(rows: readonly EvaluationRow[]): PeerReviewNetwork {
  const indexByName = new Map<string, number>();
  const nodes: NetworkNode[] = [];
  const edges: NetworkEdge[] = [];

  function ensureNode(name: string): number {
    const existing = indexByName.get(name);
    if (existing !== undefined) return existing;
    const idx = nodes.length;
    indexByName.set(name, idx);
    nodes.push({ name, initials: getInitials(name), receivedCount: 0 });
    return idx;
  }

  for (const row of rows) {
    const fromIndex = ensureNode(row.raterName);
    const toIndex = ensureNode(row.rateeName);
    nodes[toIndex].receivedCount += 1;
    edges.push({ fromIndex, toIndex });
  }

  return { nodes, edges };
}
