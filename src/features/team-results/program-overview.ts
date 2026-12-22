// Ekip sonuçları ekranındaki "Program Geneli" bölümünün verisi (US 6.3.1, T6.3.1-02). Saf fonksiyon:
// veritabanına bağlanmaz; satırları seçer ve ortalamayı calculateProgramScores'a bırakır.
//
// Kararlar:
// - Hesaba yalnız seçili sprintte sonucu yayımlanmış ekipler girer; kapsam "5 ekipten 3'ü" diye gösterilir
//   (PO Büşra, 11 Aralık).
// - Sprintin yayımlanmış bütün değerlendirmeleri girer; bir ekip aynı sprintte birden fazla kez (ara, sonu)
//   yayımlandıysa hepsi sayılır (Efe, 21 Aralık; önceki "yalnız en son dönem" kuralının yerine). Genel puan
//   böylece Sprint karşılaştırmasındaki sprintScore ile aynıdır.
// - Genel puan: ekip kartıyla aynı kural ve aynı kaynak. Her dönemin period_results satırındaki geçerli
//   katılımcı puanlarının toplamı (total_score) ve sayısı (scored_count) toplanır; ortalama = Σ toplam ÷ Σ sayı.
//   Böylece her geçerli katılımcı eşit ağırlıkla bir kez girer ve 3'ten az akran kuralı sprint-total.ts'ten gelir.
// - Yetkinlik puanı: katılımcının tür ağırlıklı birleşik satırı (participant_results, rater_type ve
//   rater_id boş). Puanı yoksa ya da akran eşiği nedeniyle gizliyse geçersizdir.
// - Aynı kişi bir sprintte iki ekip döneminde yer alırsa her dönemde ayrı sayılır (ekip kartı ve
//   period_results da böyle sayar).
import { calculateProgramScores, type ProgramScores } from "@/features/results/program-scores";

export type ProgramOverviewPeriod = {
  periodId: string;
  teamId: number;
  published: boolean;
  /** Yayımlanma zamanı (ISO); yayımlanmamış dönemde null. */
  publishedAt: string | null;
};

export type ProgramOverviewInput = {
  /** Seçili sprintin bütün ekip dönemleri (yayımlanmamışlar dahil, envanter hariç). */
  periods: readonly ProgramOverviewPeriod[];
  /** Dönem sonuçları: geçerli katılımcı genel puanlarının toplamı ve sayısı (period_results). */
  periodTotals: readonly { periodId: string; totalScore: number | null; scoredCount: number }[];
  /** participant_results birleşik satırları (relation null); başka satırlar yok sayılır. */
  participantResults: readonly {
    periodId: string;
    participantId: string;
    competencyId: string | null;
    relation: string | null;
    score: number | null;
    hiddenByThreshold: boolean;
  }[];
  competencies: readonly { id: string; name: string }[];
};

export type ProgramOverview = {
  teamCount: number;
  publishedTeamCount: number;
  overall: ProgramScores["overall"];
  /** Yetkinlik ortalamaları, yetkinlik adına göre sıralı. */
  competencies: ({ competencyId: string; name: string } & ProgramScores["overall"])[];
};

export function buildProgramOverview(input: ProgramOverviewInput): ProgramOverview {
  const countedPeriods = new Set(input.periods.flatMap((p) => (p.published ? [p.periodId] : [])));
  const countedPeriodsByTeam = new Map<number, string[]>();
  for (const period of input.periods) {
    if (!period.published) continue;
    countedPeriodsByTeam.set(period.teamId, [...(countedPeriodsByTeam.get(period.teamId) ?? []), period.periodId]);
  }
  const teamIds = new Set(input.periods.map((p) => p.teamId));

  type Participant = {
    participantId: string;
    overallScore: null;
    competencyScores: { competencyId: string; score: number | null }[];
  };
  const participantsByPeriod = new Map<string, Map<string, Participant>>();
  const participant = (periodId: string, participantId: string): Participant => {
    let byId = participantsByPeriod.get(periodId);
    if (!byId) {
      byId = new Map();
      participantsByPeriod.set(periodId, byId);
    }
    let p = byId.get(participantId);
    if (!p) {
      // Kimlik dönemle birlikte verilir: aynı kişi iki ekip döneminde olursa her dönemde bir kez sayılır.
      p = { participantId: `${periodId}:${participantId}`, overallScore: null, competencyScores: [] };
      byId.set(participantId, p);
    }
    return p;
  };

  for (const row of input.participantResults) {
    if (row.relation !== null || row.competencyId === null || !countedPeriods.has(row.periodId)) continue;
    participant(row.periodId, row.participantId).competencyScores.push({
      competencyId: row.competencyId,
      score: row.hiddenByThreshold ? null : row.score,
    });
  }

  const scores = calculateProgramScores(
    [...teamIds].map((teamId) => {
      const periodIds = countedPeriodsByTeam.get(teamId) ?? [];
      return {
        teamId,
        published: periodIds.length > 0,
        participants: periodIds.flatMap((periodId) => [...(participantsByPeriod.get(periodId)?.values() ?? [])]),
      };
    }),
  );

  let total = 0;
  let count = 0;
  for (const row of input.periodTotals) {
    if (!countedPeriods.has(row.periodId) || row.totalScore === null || row.scoredCount === 0) continue;
    total += row.totalScore;
    count += row.scoredCount;
  }

  const nameById = new Map(input.competencies.map((c) => [c.id, c.name]));
  return {
    teamCount: scores.teamCount,
    publishedTeamCount: scores.publishedTeamCount,
    overall: { average: count === 0 ? null : total / count, count },
    competencies: scores.competencies
      .map((c) => ({ ...c, name: nameById.get(c.competencyId) ?? "Adı bulunamayan yetkinlik" }))
      .toSorted((a, b) => a.name.localeCompare(b.name, "tr")),
  };
}
