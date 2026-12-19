// Düzeltme sonrası sonuçları güncelleme (US 3.1.4, T3.1.4-1).
// Yalnızca kurallar: Supabase'e gereken her şey `deps` ile gelir, testte sahtesi verilir.
// Gerçek `deps` recalculate-results-deps.ts'dedir.
//
// Bir değerlendirme düzeltildiğinde (ör. aktarılmış cevabın düzeltilmesi, US 2.4.5) düzeltmeyi
// yapan iş bu fonksiyonu düzeltilen katılımcılarla çağırır:
// - AC1: Sonuçlar güncel cevaplardan yeniden hesaplanır; eski değer hiçbir satırda kalmaz.
// - AC2: Yetkinlik × ilişki satırları, tür puanları, ağırlıklı genel puan ve sprint özeti birlikte
//   güncellenir. Karşılaştırma ekranları aynı tablolardan okuduğu için onlar da güncellenir.
// - AC3: Yalnızca verilen katılımcıların satırları silinip yeniden yazılır; diğerlerine dokunulmaz.
// - AC4: deg360.periods.results_updated_at yazılır; ekranlar bu zamanı gösterir.
//
// Yayımlanmış sonuç güncellenmez: veritabanı da yayımlanmış dönemde düzeltmeye izin vermez
// (correct_imported_response). Önce yayından kaldırılır (US 3.1.7), düzeltilir, sonra yeniden yayımlanır.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import type { PeriodResults } from "./build-period-results";
import { buildTeamResults } from "./build-team-results";
import { buildResultsFromSources, type ComputedRows, type ResultSourceDeps } from "./compute-results";
import { RESULT_MESSAGES } from "./messages";

export interface RecalculateResultsDeps extends ResultSourceDeps {
  getUserId(): Promise<string | null>;
  /** ortak.has_permission('degerlendirme', 'participant_results', 'create'). */
  canWriteResults(periodId?: unknown): Promise<boolean>;
  /** Dönem satırı (status, result_status, team_id); yoksa ya da okunamıyorsa null. */
  getPeriod(periodId: string): Promise<unknown>;
  /** Dönemin sonuçları daha önce hesaplandı mı (sonuç tablolarından birinde satır var mı). */
  hasComputedResults(periodId: string): Promise<boolean>;
  /**
   * Yalnızca `participantIds`'in sonuç satırlarını silip `rows`'u yazar, dönem özetini günceller ve
   * deg360.periods.results_updated_at = `updatedAt` yazar.
   */
  replaceParticipantResults(
    periodId: string,
    participantIds: readonly string[],
    rows: ComputedRows,
    updatedAt: string,
  ): Promise<void>;
  now(): Date;
  logError?(error: unknown): void;
}

export type RecalculateSummary =
  /** Sonuçlar güncellendi. */
  | { recalculated: true; participantCount: number; updatedAt: string }
  /** Sonuçlar henüz hesaplanmamış: güncellenecek bir şey yok, ilk hesaplama düzeltilmiş cevabı kullanır. */
  | { recalculated: false };

const inputSchema = z.object({
  periodId: z.guid(),
  participantIds: z.array(z.guid()).min(1),
});

const periodSchema = z.object({
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
  team_id: z.number().nullish(),
});

/**
 * Hesaplanmış dönem sonuçlarından yalnızca verilen katılımcılara ait satırları alır.
 * Dönem özeti (sprint toplamı, ortalama) ve ekip ortalaması bütün katılımcılardan hesaplandığı için
 * süzülmez: ekip satırları dönemin tüm katılımcılarının sonuçlarından üretilir.
 */
export function pickParticipantRows(
  results: PeriodResults,
  participantIds: readonly string[],
  teamId: number | null | undefined = null,
): ComputedRows {
  const ids = new Set(participantIds);
  return {
    participantResults: results.participantResults.filter((row) => ids.has(row.participant_id)),
    typeScores: results.typeScores.filter((row) => ids.has(row.participant_id)),
    periodResult: results.periodResult,
    teamResults: buildTeamResults(results.participantResults, results.periodResult.period_id, teamId),
  };
}

export async function recalculateResults(
  input: unknown,
  deps: RecalculateResultsDeps,
): Promise<ActionResult<RecalculateSummary>> {
  try {
    // 1. Oturum ve yetki, girdiden ve veritabanından önce.
    if (!(await deps.getUserId())) return { ok: false, message: RESULT_MESSAGES.notSignedIn };
    const rawPeriodId = typeof input === "object" && input !== null ? (input as { periodId?: unknown }).periodId : undefined;
    if (!(await deps.canWriteResults(rawPeriodId))) {
      return { ok: false, message: RESULT_MESSAGES.forbidden };
    }

    // 2. Girdi.
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) {
      const periodOk = z.object({ periodId: z.guid() }).safeParse(input).success;
      return { ok: false, message: periodOk ? RESULT_MESSAGES.noCorrectedParticipants : RESULT_MESSAGES.periodNotFound };
    }
    const periodId = parsed.data.periodId;
    const participantIds = [...new Set(parsed.data.participantIds)];

    // 3. Dönem kapanmış ve sonuçlar yayımlanmamış olmalı.
    const periodRow = await deps.getPeriod(periodId);
    if (periodRow === null) return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);
    if (period.status !== "closed") return { ok: false, message: RESULT_MESSAGES.periodNotClosed };
    if (period.result_status === "published") return { ok: false, message: RESULT_MESSAGES.recalculatePublished };

    // Hiç hesaplanmamış sonuç güncellenmez; ilk hesaplama zaten güncel cevapları okur.
    if (!(await deps.hasComputedResults(periodId))) return { ok: true, data: { recalculated: false } };

    // 4. Hesaplama (saf fonksiyon). Bütün dönem hesaplanır: sprint toplamı herkesin puanına bağlıdır.
    const results = await buildResultsFromSources(periodId, deps);
    if (results === null) return { ok: false, message: RESULT_MESSAGES.noTypeWeights };

    // 5. Yalnızca düzeltilen katılımcılar yazılır (AC3).
    const updatedAt = deps.now().toISOString();
    await deps.replaceParticipantResults(periodId, participantIds, pickParticipantRows(results, participantIds, period.team_id), updatedAt);

    return { ok: true, data: { recalculated: true, participantCount: participantIds.length, updatedAt } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.recalculateFailed };
  }
}

export type PeriodRecalculateSummary =
  | { recalculated: true; participantCount: number; updatedAt: string }
  /** Nothing to update: the period is not closed or has no computed results yet (the first computation reads the new weights). */
  | { recalculated: false };

/**
 * Efe rev25b (karar #90): after the type weights change, every participant of the period is
 * recalculated with the same path as a correction (rows replaced, results_updated_at written).
 * - Published results never change: refused here and the weights page is locked then too.
 * - A draft or active period, or a closed one not computed yet, has nothing to update.
 * - Participants: everyone the period's results cover (its assignments and answers), so the
 *   period summary and team averages stay consistent.
 */
export async function recalculatePeriodResults(
  periodId: unknown,
  deps: RecalculateResultsDeps,
): Promise<ActionResult<PeriodRecalculateSummary>> {
  try {
    if (!(await deps.getUserId())) return { ok: false, message: RESULT_MESSAGES.notSignedIn };
    if (!(await deps.canWriteResults(periodId))) return { ok: false, message: RESULT_MESSAGES.forbidden };

    const id = z.guid().safeParse(periodId);
    if (!id.success) return { ok: false, message: RESULT_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: RESULT_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);
    if (period.result_status === "published") return { ok: false, message: RESULT_MESSAGES.recalculatePublished };
    if (period.status !== "closed") return { ok: true, data: { recalculated: false } };
    if (!(await deps.hasComputedResults(id.data))) return { ok: true, data: { recalculated: false } };

    const results = await buildResultsFromSources(id.data, deps);
    if (results === null) return { ok: false, message: RESULT_MESSAGES.noTypeWeights };

    const participantIds = results.overall.map((item) => item.participantId);
    const updatedAt = deps.now().toISOString();
    await deps.replaceParticipantResults(
      id.data,
      participantIds,
      pickParticipantRows(results, participantIds, period.team_id),
      updatedAt,
    );
    return { ok: true, data: { recalculated: true, participantCount: participantIds.length, updatedAt } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.recalculateFailed };
  }
}
