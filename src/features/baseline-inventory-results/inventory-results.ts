// Baseline inventory results for one participant (US 2.1.2, T2.1.2-1).
// Rules only, no database access: Supabase comes in through `deps` (see data.ts).
//
// The inventory is imported into the latest period with source
// "baseline_inventory", as a self assignment of each participant (US 2.1.1).
// Scored answers come from deg360.get_period_scores and open answers from
// get_period_comments: both read only completed, not removed assignments.
// Competency scores use the same rule as the period results
// (calculateCompetencyResults: question averages, weighted by question).
// An empty value is never shown as zero (AC4).
import type { ActionResult } from "@/lib/action-result";
import { formatIstanbulDateTime } from "@/features/period/date-time";
import { calculateCompetencyResults, formatScore } from "@/features/results/calculate-results";
import { toAnswerInputs, type PeriodScoreRow, type QuestionWeights } from "@/features/results/period-scores";

export type CompetencyType = "common" | "domain_specific";

export const SOURCE_LABEL = "Başlangıç Envanteri";

const COMPETENCY_GROUPS: { type: CompetencyType; label: string }[] = [
  { type: "common", label: "Ortak yetkinlikler" },
  { type: "domain_specific", label: "Alana özgü yetkinlikler" },
];

export const INVENTORY_RESULT_MESSAGES = {
  notLoggedIn: "Bu sayfayı görmek için giriş yapın.",
  forbidden: "Başlangıç envanteri sonuçlarını görme yetkiniz yok.",
  loadFailed: "Başlangıç envanteri sonuçları yüklenemedi. Lütfen sayfayı yenileyin.",
  noPeriod: "Başlangıç envanteri dönemi tanımlı değil; henüz sonuç yok.",
  notImported: "Bu katılımcının başlangıç envanteri aktarılmamış; sonuç yok.",
  notCompleted: "Bu katılımcının envanter görevi var ama cevapları kaydedilmemiş; sonuç yok.",
  noScoredAnswer: "Bu yetkinlikte puanlanabilen cevap yok.",
  unscoredAnswer: "Puanlanamadı: cevap boş ya da “Değerlendiremiyorum”.",
  noTextAnswer: "Cevap yok.",
  noScoredSection: "Bu bölümde puanlanabilen cevap yok.",
  notScoredQuestion: "Bu soru puanlanmaz.",
} as const;

// ---------------------------------------------------------------------------
// Inputs (rows as the data layer returns them)

export type InventoryPeriodRow = { id: string; title: string | null };

export type InventoryAssignmentRow = {
  ratee_id: string;
  status: string;
  completed_at: string | null;
};

export type ParticipantRow = { id: string; name: string; surname: string };

export type InventoryQuestionRow = {
  id: string;
  body: string;
  position: number;
  /** Null for a question of the iteration's inventory set: then `section` is filled. */
  competency_id: string | null;
  section?: string | null;
  question_type: string;
  weight: number;
  question_options?: { score: number | null }[];
};

export type CompetencyRow = { id: string; name: string; type: CompetencyType };

export type PeriodCommentRow = {
  participant_id: string;
  competency_id: string | null;
  rater_type: string;
  texts: string[];
};

export interface LoadInventoryResultsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'participant_results', 'read'). */
  canReadResults(): Promise<boolean>;
  /** The latest period with source "baseline_inventory", or null. */
  getInventoryPeriod(): Promise<InventoryPeriodRow | null>;
  /** Self assignments of the period that are not removed. */
  listInventoryAssignments(periodId: string): Promise<InventoryAssignmentRow[]>;
  listParticipants(ids: string[]): Promise<ParticipantRow[]>;
  listQuestions(periodId: string): Promise<InventoryQuestionRow[]>;
  listCompetencies(): Promise<CompetencyRow[]>;
  listScores(periodId: string): Promise<PeriodScoreRow[]>;
  listComments(periodId: string): Promise<PeriodCommentRow[]>;
  logError?(error: unknown): void;
}

// ---------------------------------------------------------------------------
// Output (what the page shows)

export type ParticipantOption = { id: string; name: string };

export type AnswerView = {
  code: string;
  body: string;
  /** The answer as text: the score for scored items, null when there is none. */
  answer: string | null;
  /** Why there is no answer (AC4), or null. */
  reason: string | null;
};

export type CompetencyResultView = {
  id: string;
  name: string;
  /** Formatted score ("3,7"), or null: then `reason` says why (AC4). */
  score: string | null;
  reason: string | null;
  answers: AnswerView[];
  /** Open answers of this competency (get_period_comments groups them by competency). */
  texts: string[];
};

export type CompetencyGroupView = { label: string; competencies: CompetencyResultView[] };

export type ParticipantResultView =
  | { status: "noResult"; id: string; name: string; reason: string }
  | {
      status: "ready";
      id: string;
      name: string;
      sourceLabel: string;
      /** When the answers were saved (assignment completed_at), formatted; AC3. */
      dateLabel: string | null;
      groups: CompetencyGroupView[];
    };

export type InventoryResultsPage = {
  period: InventoryPeriodRow | null;
  /** Shown when there is no inventory period. */
  emptyMessage: string | null;
  participants: ParticipantOption[];
  selected: ParticipantResultView | null;
};

// ---------------------------------------------------------------------------

export async function loadInventoryResults(
  participantId: string | null,
  deps: LoadInventoryResultsDeps,
): Promise<ActionResult<InventoryResultsPage>> {
  try {
    // 1. Session and permission, before reading anything else.
    if (!(await deps.getUserId())) return { ok: false, message: INVENTORY_RESULT_MESSAGES.notLoggedIn };
    if (!(await deps.canReadResults())) return { ok: false, message: INVENTORY_RESULT_MESSAGES.forbidden };

    const period = await deps.getInventoryPeriod();
    if (!period) {
      return {
        ok: true,
        data: { period: null, emptyMessage: INVENTORY_RESULT_MESSAGES.noPeriod, participants: [], selected: null },
      };
    }

    // 2. Participants: those with an inventory assignment in the period.
    const assignments = await deps.listInventoryAssignments(period.id);
    const assignmentByParticipant = new Map(assignments.map((row) => [row.ratee_id, row]));
    const participantRows = await deps.listParticipants([...assignmentByParticipant.keys()]);
    const participants = participantRows
      .map((row) => ({ id: row.id, name: fullName(row) }))
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));

    const page: InventoryResultsPage = { period, emptyMessage: null, participants, selected: null };
    if (participantId === null) return { ok: true, data: page };

    // 3. The selected participant. One the user cannot see is "not imported":
    // the page never tells whether a hidden person exists.
    const participant = participants.find((option) => option.id === participantId);
    const assignment = assignmentByParticipant.get(participantId);
    if (!participant || !assignment) {
      return {
        ok: true,
        data: {
          ...page,
          selected: {
            status: "noResult",
            id: participantId,
            name: participant?.name ?? "Katılımcı",
            reason: INVENTORY_RESULT_MESSAGES.notImported,
          },
        },
      };
    }
    if (assignment.status !== "completed") {
      return {
        ok: true,
        data: {
          ...page,
          selected: {
            status: "noResult",
            id: participant.id,
            name: participant.name,
            reason: INVENTORY_RESULT_MESSAGES.notCompleted,
          },
        },
      };
    }

    const [questions, competencies, scores, comments] = await Promise.all([
      deps.listQuestions(period.id),
      deps.listCompetencies(),
      deps.listScores(period.id),
      deps.listComments(period.id),
    ]);

    return {
      ok: true,
      data: {
        ...page,
        selected: {
          status: "ready",
          id: participant.id,
          name: participant.name,
          sourceLabel: SOURCE_LABEL,
          dateLabel: assignment.completed_at ? formatIstanbulDateTime(assignment.completed_at) : null,
          groups: [
            ...buildCompetencyGroups(participant.id, questions, competencies, scores, comments),
            ...buildSectionGroups(participant.id, questions, scores, comments),
          ],
        },
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: INVENTORY_RESULT_MESSAGES.loadFailed };
  }
}

/**
 * The participant's answers and competency scores, common competencies first
 * (AC2). Only the participant's own (self) answers count: the inventory is a
 * self assessment. Competencies without questions in the period are left out.
 */
export function buildCompetencyGroups(
  participantId: string,
  questions: readonly InventoryQuestionRow[],
  competencies: readonly CompetencyRow[],
  scores: readonly PeriodScoreRow[],
  comments: readonly PeriodCommentRow[],
): CompetencyGroupView[] {
  const ownScores = scores.filter((row) => row.participant_id === participantId && row.rater_type === "self");
  const weights: QuestionWeights = new Map(questions.map((question) => [question.id, question.weight]));
  const results = calculateCompetencyResults(toAnswerInputs(ownScores, weights)).filter(
    (result) => result.relation === "self" && result.raterId === undefined,
  );
  const scoreByCompetency = new Map(results.map((result) => [result.competencyId, result]));
  const scoreByQuestion = new Map(ownScores.map((row) => [row.period_question_id, Number(row.score)]));

  const textsByCompetency = new Map<string | null, string[]>();
  for (const row of comments) {
    if (row.participant_id !== participantId || row.rater_type !== "self") continue;
    const texts = row.texts.map((text) => text.trim()).filter((text) => text !== "");
    textsByCompetency.set(row.competency_id, [...(textsByCompetency.get(row.competency_id) ?? []), ...texts]);
  }

  const sortedQuestions = questions.toSorted((a, b) => a.position - b.position);
  const questionsByCompetency = Map.groupBy(sortedQuestions, (question) => question.competency_id);

  return COMPETENCY_GROUPS.map(({ type, label }) => ({
    label,
    competencies: competencies
      .filter((competency) => competency.type === type && questionsByCompetency.has(competency.id))
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"))
      .map((competency): CompetencyResultView => {
        const result = scoreByCompetency.get(competency.id);
        const scored = result?.score ?? null;
        const texts = textsByCompetency.get(competency.id) ?? [];
        return {
          id: competency.id,
          name: competency.name,
          score: scored === null ? null : formatScore(scored),
          reason: scored === null ? INVENTORY_RESULT_MESSAGES.noScoredAnswer : null,
          answers: (questionsByCompetency.get(competency.id) ?? []).map((question) =>
            toAnswerView(question, scoreByQuestion.get(question.id), texts.length > 0),
          ),
          texts,
        };
      }),
  })).filter((group) => group.competencies.length > 0);
}

/**
 * Questions of the iteration's inventory set have a section instead of a
 * competency. Section score: the same rule as a competency (weighted question
 * averages; the copies all weigh 1, so every question counts equally).
 * get_period_comments does not say which section an open answer belongs to, so
 * the open answers are listed once, in their own card.
 */
export function buildSectionGroups(
  participantId: string,
  questions: readonly InventoryQuestionRow[],
  scores: readonly PeriodScoreRow[],
  comments: readonly PeriodCommentRow[],
): CompetencyGroupView[] {
  const sectionQuestions = questions
    .filter((question) => question.competency_id === null)
    .toSorted((a, b) => a.position - b.position);
  if (sectionQuestions.length === 0) return [];

  const sectionOf = (question: InventoryQuestionRow) => question.section?.trim() || "Diğer";
  const sectionByQuestion = new Map(sectionQuestions.map((question) => [question.id, sectionOf(question)]));
  const ownScores = scores.filter(
    (row) =>
      row.participant_id === participantId && row.rater_type === "self" && sectionByQuestion.has(row.period_question_id),
  );
  const weights: QuestionWeights = new Map(sectionQuestions.map((question) => [question.id, question.weight]));
  const scoreBySection = new Map(
    calculateCompetencyResults(
      // The section takes the place of the competency.
      toAnswerInputs(ownScores, weights).map((answer) => ({
        ...answer,
        competencyId: sectionByQuestion.get(answer.questionId) ?? null,
      })),
    )
      .filter((result) => result.relation === "self")
      .map((result) => [result.competencyId, result.score]),
  );
  const scoreByQuestion = new Map(ownScores.map((row) => [row.period_question_id, Number(row.score)]));
  const texts = comments
    .filter((row) => row.participant_id === participantId && row.rater_type === "self" && row.competency_id === null)
    .flatMap((row) => row.texts.map((text) => text.trim()).filter((text) => text !== ""));

  // Sections in form order (first question of each section).
  const cards = [...Map.groupBy(sectionQuestions, sectionOf)].map(([section, rows]): CompetencyResultView => {
    const scored = scoreBySection.get(section) ?? null;
    return {
      id: `section:${section}`,
      name: section,
      score: scored === null ? null : formatScore(scored),
      reason: scored === null ? INVENTORY_RESULT_MESSAGES.noScoredSection : null,
      answers: rows.map((question) => toAnswerView(question, scoreByQuestion.get(question.id), texts.length > 0)),
      texts: [],
    };
  });
  if (texts.length > 0) {
    cards.push({ id: "section-texts", name: "Yazılı cevaplar", score: null, reason: null, answers: [], texts });
  }
  return [{ label: "Envanter bölümleri", competencies: cards }];
}

/** Item codes follow the import template (US 2.1.1): "M" + position. */
export function itemCode(position: number): string {
  return `M${position}`;
}

function toAnswerView(question: InventoryQuestionRow, score: number | undefined, hasTexts: boolean): AnswerView {
  const base = { code: itemCode(question.position), body: question.body };
  if (score !== undefined) return { ...base, answer: String(score).replace(".", ","), reason: null };

  // Open answers are listed under the competency: get_period_comments does not
  // say which question they belong to.
  if (question.question_type === "open_ended") {
    return { ...base, answer: null, reason: hasTexts ? null : INVENTORY_RESULT_MESSAGES.noTextAnswer };
  }
  const options = question.question_options ?? [];
  if (options.length > 0 && options.every((option) => option.score === null)) {
    return { ...base, answer: null, reason: INVENTORY_RESULT_MESSAGES.notScoredQuestion };
  }
  return { ...base, answer: null, reason: INVENTORY_RESULT_MESSAGES.unscoredAnswer };
}

function fullName(row: ParticipantRow): string {
  return `${row.name} ${row.surname}`.trim() || "Katılımcı";
}
