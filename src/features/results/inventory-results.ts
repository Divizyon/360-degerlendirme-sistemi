// Soruları setten gelen envanter döneminin sonuç ekranı (CU-z8r3fecdtp). Yalnızca kurallar; gerçek `deps`
// inventory-results-data.ts'dedir. Bu dönemde hesaplama ve ağırlık yoktur: bölüm puanlarını ve gelişim
// farkını veritabanı cevaplardan hesaplar (get_inventory_section_progress), burada yeniden hesaplanmaz.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import type { ResultsApproval } from "./load-results";
import { RESULT_MESSAGES } from "./messages";

export type InventorySectionView = {
  section: string;
  /** Yuvarlanmamış bölüm puanları; o envanter yoksa null. */
  baselineScore: number | null;
  endScore: number | null;
  /** Bitiş − başlangıç; iki envanterde de puanlanan soru yoksa null (sıfır değil). */
  gap: number | null;
  comparedQuestionCount: number;
};

export type InventoryAnswerView = {
  questionId: string;
  questionText: string;
  baselineAnswers: string[] | null;
  endAnswers: string[] | null;
  /** İki cevaptan biri yoksa null. */
  isChanged: boolean | null;
};

export type InventoryParticipantView = {
  id: string;
  name: string;
  sections: InventorySectionView[];
  answers: InventoryAnswerView[];
};

export type InventoryResultsData = {
  period: { id: string; title: string | null };
  isClosed: boolean;
  canApprove: boolean;
  canPublish: boolean;
  canUnpublish: boolean;
  approval: ResultsApproval | null;
  publishedAt: string | null;
  /** Dönemde cevabı tamamlanmış katılımcılar; dönem kapanmadıysa boş. */
  participants: InventoryParticipantView[];
};

export interface LoadInventoryResultsDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'participant_results', 'read'); ret bir kez kaydedilir. */
  canReadResults(): Promise<boolean>;
  /** ortak.has_permission('degerlendirme', 'periods', 'update'). */
  canApproveResults(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  /** Dönemin soruları envanter soru setinden mi geliyor? */
  hasSetQuestions(periodId: string): Promise<boolean>;
  /** Tamamlanmış, kaldırılmamış öz değerlendirmelerin ratee_id'si. */
  listAnsweredParticipantIds(periodId: string): Promise<string[]>;
  /** get_inventory_section_progress: başlangıcı ya da bitişi bu dönem olan satırlar. */
  listSectionProgress(periodId: string): Promise<unknown>;
  /** get_inventory_answer_changes: başlangıcı ya da bitişi bu dönem olan satırlar. */
  listAnswerChanges(periodId: string): Promise<unknown>;
  listUsers(ids: string[]): Promise<unknown>;
  logError?(error: unknown): void;
}

const periodIdSchema = z.guid();

const periodSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  source: z.string(),
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
  approved_by: z.string().nullish(),
  approved_at: z.string().nullish(),
  published_at: z.string().nullish(),
});

const sectionRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    section: z.string(),
    section_position: z.number(),
    baseline_score: z.number().nullable(),
    end_score: z.number().nullable(),
    inventory_gap: z.number().nullable(),
    compared_question_count: z.number(),
  }),
);

const answerRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    position: z.number(),
    inventory_question_id: z.string(),
    question_text: z.string(),
    baseline_answers: z.array(z.string()).nullable(),
    end_answers: z.array(z.string()).nullable(),
    is_changed: z.boolean().nullable(),
  }),
);

const userRowsSchema = z.array(z.object({ id: z.string(), name: z.string(), surname: z.string() }));

const INVENTORY_SOURCES: ReadonlySet<string> = new Set(["baseline_inventory", "end_inventory"]);

/** Soruları setten gelen bir envanter dönemi değilse `data: null`; o dönemi load-results.ts gösterir. */
export async function loadInventoryResults(
  periodId: unknown,
  deps: LoadInventoryResultsDeps,
): Promise<ActionResult<InventoryResultsData | null>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: RESULT_MESSAGES.notSignedIn };
    if (!(await deps.canReadResults())) return { ok: false, message: RESULT_MESSAGES.forbidden };

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: RESULT_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);
    if (!INVENTORY_SOURCES.has(period.source) || !(await deps.hasSetQuestions(id.data))) {
      return { ok: true, data: null };
    }

    const isClosed = period.status === "closed";
    const [canApprove, participantIds, sectionRows, answerRows] = await Promise.all([
      deps.canApproveResults(),
      isClosed ? deps.listAnsweredParticipantIds(id.data) : [],
      isClosed ? deps.listSectionProgress(id.data) : [],
      isClosed ? deps.listAnswerChanges(id.data) : [],
    ]);
    const sections = sectionRowsSchema.parse(sectionRows);
    const answers = answerRowsSchema.parse(answerRows);

    const approverId = period.result_status !== "pending" ? period.approved_by : null;
    const userIds = [...new Set([...participantIds, ...(approverId ? [approverId] : [])])];
    const users = userRowsSchema.parse(userIds.length > 0 ? await deps.listUsers(userIds) : []);
    const names = new Map(users.map((user) => [user.id, `${user.name} ${user.surname}`.trim()]));

    const participants = [...new Set(participantIds)]
      .map((participantId) => ({
        id: participantId,
        name: names.get(participantId) || "Adı bilinmeyen kişi",
        sections: sections
          .filter((row) => row.participant_id === participantId)
          .toSorted((a, b) => a.section_position - b.section_position)
          .map((row) => ({
            section: row.section,
            baselineScore: row.baseline_score,
            endScore: row.end_score,
            gap: row.inventory_gap,
            comparedQuestionCount: row.compared_question_count,
          })),
        answers: answers
          .filter((row) => row.participant_id === participantId)
          .toSorted((a, b) => a.position - b.position)
          .map((row) => ({
            questionId: row.inventory_question_id,
            questionText: row.question_text,
            baselineAnswers: row.baseline_answers,
            endAnswers: row.end_answers,
            isChanged: row.is_changed,
          })),
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr"));

    const canDecide = canApprove && isClosed;
    return {
      ok: true,
      data: {
        period: { id: period.id, title: period.title },
        isClosed,
        // Cevabı olmayan dönem onaylanmaz; sunucu da aynı şartı arar (hasInventoryAnswers).
        canApprove: canDecide && period.result_status === "pending" && participants.length > 0,
        canPublish: canDecide && period.result_status === "approved",
        canUnpublish: canDecide && period.result_status === "published",
        approval:
          period.result_status !== "pending" && period.approved_at
            ? { approvedAt: period.approved_at, approverName: (approverId && names.get(approverId)) || null }
            : null,
        publishedAt: period.result_status === "published" ? (period.published_at ?? null) : null,
        participants,
      },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.loadFailed };
  }
}
