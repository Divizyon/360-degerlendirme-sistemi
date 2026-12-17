// Tekil akran değerlendirme kayıtları sayfasının verisi (US 6.3.2, T6.3.2-01, CU-z8r3feba69).
// Saf iş kuralı: Supabase'e bağlanan kod data.ts'tedir; burada bağımlılıklar dışarıdan verilir.
//
// Sıra: rol kontrolü (program ekibi) → akran inceleme yetkisi → dönem → kayıtlar.
// Yetkisi olmayanın isteği log_access_denied ile kayda geçer (AC6); başarılı okumayı veritabanı yazar.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { PEER_REVIEW_RECORDS_MESSAGES as M, isAccessDeniedError, isPeriodNotFoundError } from "./rules";

export type AuthorizeResult = { ok: true; userId: string } | { ok: false; message: string };

export type PeriodRow = { id: string; title: string | null; starts_at: string };

/** get_peer_review_records satırı. Yanıtsız atamada soru kolonları boş gelir (left join). */
const recordRowSchema = z.object({
  assignment_id: z.string(),
  rater_id: z.string(),
  ratee_id: z.string(),
  completed_at: z.string().nullable(),
  period_question_id: z.string().nullable(),
  question_position: z.number().nullable(),
  option_id: z.string().nullable(),
  score: z.number().nullable(),
  text_answer: z.string().nullable(),
  cannot_evaluate: z.boolean().nullable(),
});
export type RecordRow = z.infer<typeof recordRowSchema>;

export type QuestionRow = { id: string; body: string; position: number; competencyName: string | null };
export type OptionRow = { id: string; label: string };
export type UserRow = { id: string; name: string | null; surname: string | null };

export interface PeerReviewRecordsDeps {
  /** Rol kontrolü; reddedilen istek burada kayda geçer (lib/auth/guard). */
  authorize(periodId: string | null): Promise<AuthorizeResult>;
  /** deg360.has_peer_review_access(): program ekibinde ve aktif yetkisi var mı. */
  hasAccess(): Promise<boolean>;
  /** Akran inceleme yetkisi olmadığı için reddedilen isteği audit_log'a yazar. */
  logDenied(periodId: string | null): Promise<void>;
  listPeriods(): Promise<PeriodRow[]>;
  getRecords(periodId: string): Promise<unknown[]>;
  listQuestions(questionIds: string[]): Promise<QuestionRow[]>;
  listOptions(optionIds: string[]): Promise<OptionRow[]>;
  listUsers(userIds: string[]): Promise<UserRow[]>;
  logError?(error: unknown): void;
}

export type AnswerView = { position: number | null; question: string; competency: string | null; answer: string };

export type EvaluationView = {
  assignmentId: string;
  raterName: string;
  completedAt: string | null;
  answers: AnswerView[];
};

export type RateeView = { rateeId: string; rateeName: string; evaluations: EvaluationView[] };

export type PeriodOption = { id: string; title: string };

export type PeerReviewRecordsPageData =
  | { kind: "no-periods" }
  | { kind: "not-found" }
  | { kind: "ok"; periods: PeriodOption[]; selectedPeriodId: string; ratees: RateeView[] };

const periodIdSchema = z.guid();
const collator = new Intl.Collator("tr", { sensitivity: "base" });
const scoreFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });

export function personName(user: UserRow | undefined): string {
  const name = [user?.name, user?.surname].map((part) => part?.trim()).filter(Boolean).join(" ");
  return name || M.unknownPerson;
}

/** Bir sorunun yanıt satırlarını tek metne çevirir; çoklu seçimde seçenekler virgülle birleşir. */
export function formatAnswer(rows: RecordRow[], optionLabels: Map<string, string>): string {
  if (rows.some((row) => row.cannot_evaluate === true)) return M.cannotEvaluate;
  const labels = rows
    .map((row) => (row.option_id ? optionLabels.get(row.option_id) : undefined))
    .filter((label): label is string => Boolean(label));
  const scores = rows.map((row) => row.score).filter((score): score is number => score !== null);
  const texts = rows.map((row) => row.text_answer?.trim()).filter((text): text is string => Boolean(text));

  const parts: string[] = [];
  if (labels.length > 0) {
    const score = labels.length === 1 && scores.length === 1 ? ` (${scoreFormat.format(scores[0])})` : "";
    parts.push(labels.join(", ") + score);
  } else if (scores.length > 0) {
    parts.push(scores.map((score) => scoreFormat.format(score)).join(", "));
  }
  parts.push(...texts);
  return parts.length > 0 ? parts.join(" · ") : M.emptyAnswer;
}

/** Saf: kayıt satırlarını değerlendirilen → değerlendiren → soru düzenine çevirir. */
export function buildRateeViews(
  rows: RecordRow[],
  questions: QuestionRow[],
  optionLabels: Map<string, string>,
  users: UserRow[],
): RateeView[] {
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const userById = new Map(users.map((user) => [user.id, user]));

  const evaluations = new Map<string, { ratee: string; rater: string; completedAt: string | null; rows: RecordRow[] }>();
  for (const row of rows) {
    const current = evaluations.get(row.assignment_id) ?? {
      ratee: row.ratee_id,
      rater: row.rater_id,
      completedAt: row.completed_at,
      rows: [],
    };
    if (row.period_question_id) current.rows.push(row);
    evaluations.set(row.assignment_id, current);
  }

  const ratees = new Map<string, RateeView>();
  for (const [assignmentId, evaluation] of evaluations) {
    const byQuestion = new Map<string, RecordRow[]>();
    for (const row of evaluation.rows) {
      const key = row.period_question_id!;
      byQuestion.set(key, [...(byQuestion.get(key) ?? []), row]);
    }
    const answers: AnswerView[] = [...byQuestion].map(([questionId, questionRows]) => {
      const question = questionById.get(questionId);
      return {
        position: question?.position ?? questionRows[0].question_position,
        question: question?.body ?? M.unknownQuestion,
        competency: question?.competencyName ?? null,
        answer: formatAnswer(questionRows, optionLabels),
      };
    });
    answers.sort((a, b) => (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER));

    const ratee = ratees.get(evaluation.ratee) ?? {
      rateeId: evaluation.ratee,
      rateeName: personName(userById.get(evaluation.ratee)),
      evaluations: [],
    };
    ratee.evaluations.push({
      assignmentId,
      raterName: personName(userById.get(evaluation.rater)),
      completedAt: evaluation.completedAt,
      answers,
    });
    ratees.set(evaluation.ratee, ratee);
  }

  const result = [...ratees.values()];
  for (const ratee of result) ratee.evaluations.sort((a, b) => collator.compare(a.raterName, b.raterName));
  return result.sort((a, b) => collator.compare(a.rateeName, b.rateeName));
}

function periodOptions(periods: PeriodRow[]): PeriodOption[] {
  return [...periods]
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .map((period) => ({ id: period.id, title: period.title?.trim() || "Adsız dönem" }));
}

export async function loadPeerReviewRecords(
  deps: PeerReviewRecordsDeps,
  periodParam: unknown,
): Promise<ActionResult<PeerReviewRecordsPageData>> {
  const requested = typeof periodParam === "string" && periodParam !== "" ? periodParam : null;
  const periodIdForLog = requested !== null && periodIdSchema.safeParse(requested).success ? requested : null;

  const auth = await deps.authorize(periodIdForLog);
  if (!auth.ok) return { ok: false, message: auth.message };

  try {
    // AC1: sonuç görme izni yetmez; akran inceleme yetkisi ayrıca aranır.
    if (!(await deps.hasAccess())) {
      await deps.logDenied(periodIdForLog);
      return { ok: false, message: M.noAccess };
    }

    const periods = periodOptions(await deps.listPeriods());
    if (periods.length === 0) return { ok: true, data: { kind: "no-periods" } };

    let selectedPeriodId: string;
    if (requested === null) {
      selectedPeriodId = periods[0].id;
    } else if (periodIdForLog !== null && periods.some((period) => period.id === periodIdForLog)) {
      selectedPeriodId = periodIdForLog;
    } else {
      return { ok: true, data: { kind: "not-found" } };
    }

    let rows: RecordRow[];
    try {
      rows = z.array(recordRowSchema).parse(await deps.getRecords(selectedPeriodId));
    } catch (error) {
      // Yetki sayfa açıkken geri alınmış olabilir: veritabanı da reddeder, red kayda geçer.
      if (isAccessDeniedError(error)) {
        await deps.logDenied(selectedPeriodId);
        return { ok: false, message: M.noAccess };
      }
      if (isPeriodNotFoundError(error)) return { ok: true, data: { kind: "not-found" } };
      throw error;
    }

    const unique = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => value !== null))];
    const questionIds = unique(rows.map((row) => row.period_question_id));
    const optionIds = unique(rows.map((row) => row.option_id));
    const userIds = unique(rows.flatMap((row) => [row.rater_id, row.ratee_id]));

    const [questions, options, users] = await Promise.all([
      questionIds.length > 0 ? deps.listQuestions(questionIds) : Promise.resolve([]),
      optionIds.length > 0 ? deps.listOptions(optionIds) : Promise.resolve([]),
      userIds.length > 0 ? deps.listUsers(userIds) : Promise.resolve([]),
    ]);

    const optionLabels = new Map(options.map((option) => [option.id, option.label]));
    return {
      ok: true,
      data: { kind: "ok", periods, selectedPeriodId, ratees: buildRateeViews(rows, questions, optionLabels, users) },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.loadFailed };
  }
}
