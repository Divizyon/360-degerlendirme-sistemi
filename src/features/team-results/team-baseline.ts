// Ekip kartının önceki dönem tabanı (Tech Lead ve PO kararı, 23 Aralık). Saf kural: veritabanına bağlanmaz.
//
// Ekipler başka bir uygulamada yazılır ve sprint bitince değişebilir: ya yeni ekip kimliği gelir ya da aynı kimlik farklı
// üyelerle kalır. Bu yüzden bir önceki dönemde (iterasyon) ekibin karşılaştırılacağı puan şu sırayla seçilir:
//   a) aynı team_id o dönemde yayımlanmış puana sahipse ekibin o dönemdeki puanı ("Kasım'da 4,08");
//   b) değilse kartın değerlendirilen kişilerinin o dönemdeki puanlarının ortalaması: kişi başına önce ortalama, sonra
//      kişilerin ortalaması ("Üyelerin Kasım puanı 4,05");
//   c) o da yoksa taban yoktur: kartta "Yeni ekip" yazar, değişim gösterilmez.
// Aynı kural genel puana (participant_type_scores) ve yetkinlik puanlarına (participant_results) uygulanır.

/** Tabanın kaynağı: a) ekibin kendi puanı, b) üyelerin puanı. */
export type BaselineSource = "team" | "members";

export type TeamBaseline = { value: number; source: BaselineSource };

const isScore = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Kişilerin ortalaması: önce kişi başına ortalama (bir kişinin o dönemde birden çok satırı olabilir), sonra kişilerin
 * düz ortalaması. Yalnız `memberIds` içindeki kişiler ve geçerli puanlar sayılır; puanı olan kişi yoksa null.
 */
export function membersAverage(
  memberIds: Iterable<string>,
  scores: readonly { participantId: string; score: number | null }[],
): number | null {
  const members = new Set(memberIds);
  const sums = new Map<string, { total: number; count: number }>();
  for (const row of scores) {
    if (!members.has(row.participantId) || !isScore(row.score)) continue;
    const sum = sums.get(row.participantId) ?? { total: 0, count: 0 };
    sum.total += row.score;
    sum.count += 1;
    sums.set(row.participantId, sum);
  }
  if (sums.size === 0) return null;
  let total = 0;
  for (const sum of sums.values()) total += sum.total / sum.count;
  return total / sums.size;
}

/**
 * Bir önceki dönem için ekibin tabanı (a → b → c). `teamScore`: aynı team_id'nin o dönemdeki puanı (yayımlanmış sonucu
 * yoksa ya da puanı hesaplanmadıysa null). `memberScores`: o dönemin yayımlanmış sprint dönemlerindeki kişi puanları
 * (bütün ekipler); yalnız `memberIds` sayılır.
 */
export function resolveTeamBaseline(input: {
  teamScore: number | null | undefined;
  memberIds: Iterable<string>;
  memberScores: readonly { participantId: string; score: number | null }[];
}): TeamBaseline | null {
  if (isScore(input.teamScore)) return { value: input.teamScore, source: "team" };
  const members = membersAverage(input.memberIds, input.memberScores);
  return members === null ? null : { value: members, source: "members" };
}
