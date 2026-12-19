// Dönem sonuçlarını hesaplayıp kaydetme (US 3.1.2, T3.1.2-1 ve T3.1.2-3).
// Yalnızca kurallar: Supabase'e gereken her şey `deps` ile gelir, testte sahtesi verilir.
// Gerçek `deps` actions.ts'dedir.
//
// Program ekibi dönem kapandıktan sonra sonuç ekranındaki butonla başlatır. Onaylanmış ya da
// yayımlanmış dönem bu butonla yeniden hesaplanmaz; düzeltme sonrası güncelleme
// recalculate-results.ts'dedir (T3.1.4-1).
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import { buildTeamResults, type TeamResultInsert } from "./build-team-results";
import {
  buildPeriodResults,
  type ParticipantTypeScoreInsert,
  type PeriodResultInsert,
  type PeriodResults,
} from "./build-period-results";
import {
  type ExternalTypeScore,
  inventoryScoreRowsSchema,
  inventoryScores,
  isExternalEvaluationType,
  technicalScoreRowsSchema,
  technicalScores,
} from "./external-type-scores";
import { RESULT_MESSAGES } from "./messages";
import type { PeriodScoreRow } from "./period-scores";
import type { ParticipantResultInsert } from "./result-rows";

export type ComputedRows = {
  participantResults: ParticipantResultInsert[];
  typeScores: ParticipantTypeScoreInsert[];
  /** Sprint toplamı, ortalaması ve katılımcı sayıları (deg360.period_results, AC8). */
  periodResult: PeriodResultInsert;
  /** Dönem × ekip × yetkinlik ortalaması (deg360.team_results); dönemin ekibi yoksa boş. */
  teamResults: TeamResultInsert[];
};

/** Hesaplamanın okuduğu kaynaklar; düzeltme sonrası yeniden hesaplama da (T3.1.4-1) aynılarını okur. */
export interface ResultSourceDeps {
  /** deg360.get_period_scores satırları. */
  listScores(periodId: string): Promise<unknown>;
  /** Dönem soruları: id, weight. */
  listQuestionWeights(periodId: string): Promise<unknown>;
  /** deg360.score_levels satırları. */
  listScoreLevels(periodId: string): Promise<unknown>;
  /** deg360.period_type_weights satırları. */
  listTypeWeights(periodId: string): Promise<unknown>;
  /** Dönemde değerlendirilen katılımcılar: kaldırılmamış atamaların ratee_id'si. */
  listParticipantIds(periodId: string): Promise<unknown>;
  /**
   * rev25b, yalnız "technical" ağırlıklıysa çağrılır: deg360.participant_technical_areas
   * (participant_id, technical_score). Verilmezse teknik puan eksik sayılır.
   */
  listTechnicalScores?(periodId: string): Promise<unknown>;
  /**
   * rev25b, yalnız envanter türü ağırlıklıysa çağrılır: o türün envanter dönemlerindeki genel puanlar
   * (participant_id, period_id, score, iteration_id, ends_at). Verilmezse envanter puanı eksik sayılır.
   */
  listInventoryScores?(kind: "baseline_inventory" | "end_inventory"): Promise<unknown>;
  /** rev25b: dönemin iterasyonu (deg360.periods.iteration_id); aynı iterasyonun envanteri seçilir. */
  getIterationId?(periodId: string): Promise<number | null>;
}

export interface ComputeResultsDeps extends ResultSourceDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'participant_results', 'create'). */
  canWriteResults(): Promise<boolean>;
  /** Dönem satırı (status, result_status, team_id); yoksa ya da okunamıyorsa null. */
  getPeriod(periodId: string): Promise<unknown>;
  /** Sonuç hesaplama kilidini alır (deg360.start_result_computation). */
  startComputation(periodId: string): Promise<boolean>;
  /** Sonuç hesaplama kilidini bırakır (deg360.finish_result_computation). */
  finishComputation(periodId: string): Promise<void>;
  /** Üç sonuç tablosundan birinde satır var mı (onlyIfNotComputed için). */
  hasComputedResults?(periodId: string): Promise<boolean>;
  /** Dönemin eski sonuçlarını silip yenilerini yazar. */
  replaceResults(periodId: string, rows: ComputedRows): Promise<void>;
  logError?(error: unknown): void;
}

export type ComputeSummary = {
  participantCount: number;
  scoredCount: number;
  skipped?: boolean;
};

export type ComputeResultsOptions = {
  /** Yalnız sonuç henüz hesaplanmamışsa hesaplar (ilk açılış otomatik hesabı). */
  onlyIfNotComputed?: boolean;
};

const periodIdSchema = z.guid();

const periodSchema = z.object({
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
  team_id: z.number().nullish(),
});

const raterTypeSchema = z.enum([
  "self",
  "teammate",
  "mentor",
  "program_team",
  "member_to_mentor",
  "member_to_program_team",
]);

const scoreRowsSchema = z.array(
  z.object({
    participant_id: z.string(),
    rater_type: raterTypeSchema,
    rater_key: z.string(),
    // Envanter setinden gelen soruda boş.
    competency_id: z.string().nullable(),
    period_question_id: z.string(),
    score: z.coerce.number(),
    // Yalnız mentor ve program_team'de dolu; akranda boş gelir (tip "string" dese de).
    rater_id: z.string().nullish(),
  }),
);

const questionWeightRowsSchema = z.array(z.object({ id: z.string(), weight: z.coerce.number() }));

const levelRowsSchema = z.array(
  z.object({
    id: z.string(),
    label: z.string(),
    min_score: z.coerce.number(),
    max_score: z.coerce.number(),
    rater_type: raterTypeSchema.nullish().transform((value) => value ?? null),
  }),
);

const typeWeightRowsSchema = z.array(
  z.object({ evaluation_type: z.string(), weight: z.coerce.number() }),
);

const participantRowsSchema = z.array(z.object({ ratee_id: z.string() }));

export async function computeResults(
  periodId: unknown,
  deps: ComputeResultsDeps,
  options?: ComputeResultsOptions,
): Promise<ActionResult<ComputeSummary>> {
  try {
    // 1. Oturum ve yetki, girdiden ve veritabanından önce.
    if (!(await deps.getUserId())) return { ok: false, message: RESULT_MESSAGES.notSignedIn };
    if (!(await deps.canWriteResults())) {
      return { ok: false, message: RESULT_MESSAGES.forbidden };
    }

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: RESULT_MESSAGES.periodNotFound };

    // 2. Dönem kapanmış ve sonuçları henüz onaylanmamış olmalı.
    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);
    if (period.status !== "closed") return { ok: false, message: RESULT_MESSAGES.periodNotClosed };
    if (period.result_status !== "pending") return { ok: false, message: RESULT_MESSAGES.resultsLocked };

    // 3. Otomatik hesapta sonuç zaten varsa kilide gerek kalmadan çık.
    if (options?.onlyIfNotComputed && deps.hasComputedResults && (await deps.hasComputedResults(id.data))) {
      return { ok: true, data: { participantCount: 0, scoredCount: 0, skipped: true } };
    }

    // 4. Tek kazananlı kilit (US 1.4.4 AC3); alınamazsa başka oturum hesaplıyordur.
    if (!(await deps.startComputation(id.data))) {
      return { ok: false, message: RESULT_MESSAGES.computeInProgress };
    }

    try {
      // Kilit beklerken başka oturum tamamladıysa yeniden hesaplama.
      if (options?.onlyIfNotComputed && deps.hasComputedResults && (await deps.hasComputedResults(id.data))) {
        return { ok: true, data: { participantCount: 0, scoredCount: 0, skipped: true } };
      }

      // 5. Hesaplama (saf fonksiyon).
      const results = await buildResultsFromSources(id.data, deps);
      if (results === null) return { ok: false, message: RESULT_MESSAGES.noTypeWeights };

      // 6. Kaydetme.
      await deps.replaceResults(id.data, {
        participantResults: results.participantResults,
        typeScores: results.typeScores,
        periodResult: results.periodResult,
        teamResults: buildTeamResults(results.participantResults, id.data, period.team_id),
      });

      return {
        ok: true,
        data: {
          participantCount: results.overall.length,
          scoredCount: results.overall.filter((o) => o.overall.status === "scored").length,
        },
      };
    } finally {
      try {
        await deps.finishComputation(id.data);
      } catch (finishError) {
        deps.logError?.(finishError);
      }
    }
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.computeFailed };
  }
}

/**
 * Dönemin bütün kaynaklarını okuyup sonuçları hesaplar. Değerlendirme türü ağırlığı yoksa null döner
 * (genel puan hesaplanamaz). Okuma hatası fırlatılır; çağıran yakalar.
 */
export async function buildResultsFromSources(periodId: string, deps: ResultSourceDeps): Promise<PeriodResults | null> {
  const [scoreRows, questionRows, levelRows, typeWeightRows, participantRows] = await Promise.all([
    deps.listScores(periodId),
    deps.listQuestionWeights(periodId),
    deps.listScoreLevels(periodId),
    deps.listTypeWeights(periodId),
    deps.listParticipantIds(periodId),
  ]);

  const typeWeights = typeWeightRowsSchema
    .parse(typeWeightRows)
    .map((w) => ({ typeId: w.evaluation_type, weight: w.weight }));
  if (typeWeights.length === 0) return null;

  const externalTypeScores = await readExternalTypeScores(periodId, typeWeights.map((w) => w.typeId), deps);

  return buildPeriodResults({
    periodId,
    participantIds: participantRowsSchema.parse(participantRows).map((r) => r.ratee_id),
    scoreRows: scoreRowsSchema.parse(scoreRows) as PeriodScoreRow[],
    questionWeights: new Map(questionWeightRowsSchema.parse(questionRows).map((q) => [q.id, q.weight])),
    levels: levelRowsSchema
      .parse(levelRows)
      .map((l) => ({ id: l.id, label: l.label, minScore: l.min_score, maxScore: l.max_score, raterType: l.rater_type })),
    typeWeights,
    externalTypeScores,
  });
}

/** Teknik ve envanter puanları; yalnız ağırlığı olan türler okunur (yetki ve sorgu gereksiz yere istenmez). */
async function readExternalTypeScores(
  periodId: string,
  weightedTypes: readonly string[],
  deps: ResultSourceDeps,
): Promise<ExternalTypeScore[]> {
  const types = weightedTypes.filter(isExternalEvaluationType);
  if (types.length === 0) return [];

  const scores: ExternalTypeScore[] = [];
  if (types.includes("technical") && deps.listTechnicalScores) {
    scores.push(...technicalScores(technicalScoreRowsSchema.parse(await deps.listTechnicalScores(periodId))));
  }
  const kinds = types.filter((type) => type !== "technical");
  if (kinds.length > 0 && deps.listInventoryScores) {
    const iterationId = (await deps.getIterationId?.(periodId)) ?? null;
    for (const kind of kinds) {
      scores.push(...inventoryScores(kind, inventoryScoreRowsSchema.parse(await deps.listInventoryScores(kind)), iterationId));
    }
  }
  return scores;
}
