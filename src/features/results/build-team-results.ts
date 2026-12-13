// Ekip sonuçları: dönem × ekip × yetkinlik (deg360.team_results). Saf fonksiyon: veritabanına bağlanmaz.
// Girdi, buildPeriodResults'ın ürettiği participant_results satırlarıdır; bu yüzden ekip ortalaması
// her zaman dönemin bütün katılımcılarından hesaplanır (düzeltme sonrası yol dahil).
import type { Database } from "@/types/database";

import { MIN_ANONYMOUS_RATER_COUNT, type ParticipantResultInsert, toStoredScore } from "./result-rows";

export type TeamResultInsert = Database["deg360"]["Tables"]["team_results"]["Insert"];

/**
 * Her yetkinlik için ekip satırı. Yalnızca birleşik satırlar (rater_type ve rater_id boş) girer;
 * avg_score boş ya da hidden_by_threshold = true olanlar ortalamaya alınmaz (sıfır sayılmaz).
 * - avg_score: katılımcı puanlarının ortalaması, iki ondalığa yuvarlanır.
 * - rater_count: ortalamaya giren katılımcı sayısı. 3'ten azsa satır yazılmaz (ekip puanından
 *   tek tek katılımcı çıkarılamasın).
 * - self_avg ve others_avg boş kalır.
 * Dönemin ekibi yoksa (teamId boş) satır yazılmaz.
 */
export function buildTeamResults(
  participantResults: readonly ParticipantResultInsert[],
  periodId: string,
  teamId: number | null | undefined,
): TeamResultInsert[] {
  if (teamId === null || teamId === undefined) return [];

  const scoresByCompetency = new Map<string, number[]>();
  for (const row of participantResults) {
    if (row.rater_type != null || row.rater_id != null) continue;
    if (!row.competency_id) continue;
    if (row.avg_score == null || row.hidden_by_threshold === true) continue;
    const scores = scoresByCompetency.get(row.competency_id) ?? [];
    scores.push(row.avg_score);
    scoresByCompetency.set(row.competency_id, scores);
  }

  const rows: TeamResultInsert[] = [];
  for (const [competencyId, scores] of scoresByCompetency) {
    if (scores.length < MIN_ANONYMOUS_RATER_COUNT) continue;
    const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    rows.push({
      period_id: periodId,
      team_id: teamId,
      competency_id: competencyId,
      avg_score: toStoredScore(mean),
      rater_count: scores.length,
      self_avg: null,
      others_avg: null,
    });
  }
  return rows;
}
