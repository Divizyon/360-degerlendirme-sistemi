// Program düzeyi genel ve yetkinlik puanları (US 6.3.1, T6.3.1-02). Saf fonksiyon:
// veritabanına bağlanmaz, yalnızca sunucuda çağrılır. Ara adımlarda yuvarlama yapılmaz;
// gösterimde formatScore kullanılır.
//
// PO kararları (Büşra, 11 Aralık 2026):
// - Yalnız seçili dönemde sonuçları yayımlanmış ekipler hesaba girer; yayından kaldırılan
//   ekip ortalamadan çıkar. Kapsam "5 ekipten 3'ünün sonuçları yayımlandı" diye gösterilir.
// - Her geçerli katılımcı puanı bir kez ve eşit ağırlıkla girer:
//   ortalama = geçerli puanların toplamı ÷ o puana sahip katılımcı sayısı.
// - Her yetkinlik için ayrı ortalama alınır; boş puan yalnız o yetkinliğin paydasından çıkar.
// - Eksik ya da eşik nedeniyle gizlenen puan sıfır sayılmaz; geçerli puan yoksa alan boş (null).
//
// Hangi puanın geçerli olduğuna (eksik veri, akran eşiği) yükleyici karar verir ve
// geçersiz puanı null olarak verir; bu fonksiyon yalnızca toplar.

// Girdi zaten ortalama olduğu için tam sayı olmak zorunda değildir; yalnız 1–5 aralığı denetlenir.
const MIN_SCORE = 1;
const MAX_SCORE = 5;
// Ağırlıklı ortalama sınırda küçük kayma üretebilir (33,3 + 33,3 + 33,4 ile 1 → 0,9999999999999999);
// calculate-overall-score.ts'teki WEIGHT_TOLERANCE ile aynı pay.
const SCORE_TOLERANCE = 1e-9;

function assertValidAverageScore(value: number): void {
  if (!Number.isFinite(value) || value < MIN_SCORE - SCORE_TOLERANCE || value > MAX_SCORE + SCORE_TOLERANCE) {
    throw new RangeError(`Geçersiz puan: ${value}. Puan ${MIN_SCORE} ile ${MAX_SCORE} arasında olmalıdır.`);
  }
}

export type ProgramParticipantScores = {
  participantId: string;
  /** Katılımcının genel dönem puanı; geçerli değilse null. */
  overallScore: number | null;
  /** Yetkinlik puanları; geçerli değilse score null. */
  competencyScores: { competencyId: string; score: number | null }[];
};

export type ProgramTeamResults = {
  teamId: number;
  /** Ekibin seçili dönemdeki sonuçları yayımlandı mı. */
  published: boolean;
  participants: ProgramParticipantScores[];
};

export type ProgramAverage = {
  /** Geçerli puanların ortalaması; geçerli puan yoksa null. */
  average: number | null;
  /** Ortalamaya giren katılımcı sayısı. */
  count: number;
};

export type ProgramScores = {
  /** Seçili dönemdeki ekip sayısı. */
  teamCount: number;
  /** Sonuçları yayımlanmış, hesaba giren ekip sayısı. */
  publishedTeamCount: number;
  overall: ProgramAverage;
  /** Yetkinlik ortalamaları, yetkinliğin girdide ilk görüldüğü sırayla. */
  competencies: ({ competencyId: string } & ProgramAverage)[];
};

type Sum = { total: number; count: number };

function addScore(sum: Sum, score: number | null): void {
  if (score === null) return;
  assertValidAverageScore(score);
  sum.total += score;
  sum.count += 1;
}

function toAverage({ total, count }: Sum): ProgramAverage {
  return { average: count === 0 ? null : total / count, count };
}

export function calculateProgramScores(teams: readonly ProgramTeamResults[]): ProgramScores {
  const seenTeams = new Set<number>();
  const seenParticipants = new Set<string>();
  const overall: Sum = { total: 0, count: 0 };
  const competencies = new Map<string, Sum>();
  let publishedTeamCount = 0;

  for (const { teamId, published, participants } of teams) {
    if (seenTeams.has(teamId)) {
      throw new RangeError(`Aynı ekip birden fazla kez verildi: ${teamId}.`);
    }
    seenTeams.add(teamId);
    if (!published) continue;
    publishedTeamCount += 1;

    for (const { participantId, overallScore, competencyScores } of participants) {
      if (seenParticipants.has(participantId)) {
        throw new RangeError(`Aynı katılımcı birden fazla kez verildi: ${participantId}.`);
      }
      seenParticipants.add(participantId);
      addScore(overall, overallScore);

      const seenCompetencies = new Set<string>();
      for (const { competencyId, score } of competencyScores) {
        if (seenCompetencies.has(competencyId)) {
          throw new RangeError(
            `Aynı yetkinlik bir katılımcı için birden fazla kez verildi: ${participantId}, ${competencyId}.`,
          );
        }
        seenCompetencies.add(competencyId);
        let sum = competencies.get(competencyId);
        if (!sum) {
          sum = { total: 0, count: 0 };
          competencies.set(competencyId, sum);
        }
        addScore(sum, score);
      }
    }
  }

  return {
    teamCount: teams.length,
    publishedTeamCount,
    overall: toAverage(overall),
    competencies: [...competencies].map(([competencyId, sum]) => ({ competencyId, ...toAverage(sum) })),
  };
}
