// Ekip detayı alt satırı: "N değerlendiren · %X katılım" (prototip PAGES.sonuc, CU-z8r3fedk9n).
// Saf kural: görev (assignments) satırlarından türetilir, veritabanına bağlanmaz.
//
// Değerlendirme takibi ekranıyla aynı hesap (results/completion.ts): kaldırılan görev sayılmaz,
// oran = tamamlanan görev / atanan görev. Değerlendiren = en az bir görevini tamamlamış farklı kişi.
import { calculateCompletionRate } from "@/features/results/completion";

export type ParticipationAssignmentRow = {
  periodId: string;
  raterId: string;
  status: string;
  removedAt: string | null;
};

export type TeamParticipation = {
  /** En az bir görevini tamamlamış farklı değerlendiren sayısı; yalnızca toplu RPC geldiyse null. */
  raterCount: number | null;
  /** Tamamlanma yüzdesi; dönemde görev yoksa null. */
  percent: number | null;
};

export type ParticipationRpcRow = {
  periodId: string;
  assignedCount: number;
  completedCount: number;
  participationRate: number | null;
};

/** Dönem kimliğine göre katılım özeti; görevi olmayan dönem haritada yer almaz. */
export function summarizeTeamParticipation(
  rows: readonly ParticipationAssignmentRow[],
): Map<string, TeamParticipation> {
  const byPeriod = new Map<string, { assigned: number; completed: number; raters: Set<string> }>();
  for (const row of rows) {
    if (row.removedAt !== null) continue;
    const entry = byPeriod.get(row.periodId) ?? { assigned: 0, completed: 0, raters: new Set<string>() };
    entry.assigned += 1;
    if (row.status === "completed") {
      entry.completed += 1;
      entry.raters.add(row.raterId);
    }
    byPeriod.set(row.periodId, entry);
  }

  const result = new Map<string, TeamParticipation>();
  for (const [periodId, entry] of byPeriod) {
    result.set(periodId, {
      raterCount: entry.raters.size,
      percent: calculateCompletionRate(entry.completed, entry.assigned).percent,
    });
  }
  return result;
}

/**
 * `deg360.get_team_participation` toplu satırlarını dönem bazında katılım yüzdesine çevirir.
 * Direktörlükte `assignments` tablosu kapalı olduğu için kişi sayısı dönmez (`raterCount: null`).
 */
export function summarizeTeamParticipationRpc(
  rows: readonly ParticipationRpcRow[],
): Map<string, TeamParticipation> {
  const byPeriod = new Map<string, { assigned: number; completed: number }>();
  for (const row of rows) {
    if (row.assignedCount <= 0) continue;
    const entry = byPeriod.get(row.periodId) ?? { assigned: 0, completed: 0 };
    entry.assigned += row.assignedCount;
    entry.completed += row.completedCount;
    byPeriod.set(row.periodId, entry);
  }

  const result = new Map<string, TeamParticipation>();
  for (const [periodId, entry] of byPeriod) {
    result.set(periodId, {
      raterCount: null,
      percent: calculateCompletionRate(entry.completed, entry.assigned).percent,
    });
  }
  return result;
}

/** "N değerlendiren · %X katılım"; veri yoksa "—" (uydurma sayı yok). */
export function participationLabel(participation: TeamParticipation | null): string {
  if (participation === null) return "— değerlendiren · %— katılım";
  const rater = participation.raterCount === null ? "—" : String(participation.raterCount);
  const percent = participation.percent === null ? "%—" : `%${participation.percent}`;
  return `${rater} değerlendiren · ${percent} katılım`;
}
