// US 5.2.1 – aktarımla açılan görevlere katılımcının dönem açılışındaki ekibini yazar.
// Saf fonksiyonlar; veritabanına bağlanmaz (bağlantı participant-teams-supabase.ts'de).
//
// Kural (Program İzleme sözleşmesi pizle_360_v1 §5.1.1, PO 10 Aralık): sonuç, katılımcının
// dönem açılışında kaydedilen ekibiyle verilir. Aktarılan dönemde periods.team_id boştur;
// görünüm ekibi atamanın ratee_team_id'sinden alır. Bu yüzden görev açılırken kişinin
// dönem başlangıç günündeki ekibi (ortak.squad_members, rol "uye") yazılır.
// - Dönemin ekibi varsa (periods.team_id) herkes için o kullanılır.
// - O gün kişinin tek bir ekibi yoksa (hiç yok ya da birden çok) ekip boş bırakılır.

export type SquadMembership = {
  userId: string;
  squadId: number;
  /** YYYY-MM-DD */
  joinedOn: string;
  /** YYYY-MM-DD; boş: hâlâ ekipte. */
  leftOn: string | null;
};

const istanbulDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Istanbul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Zamanın Türkiye saatine göre günü (YYYY-MM-DD). */
export function istanbulDate(value: Date | string): string {
  return istanbulDay.format(typeof value === "string" ? new Date(value) : value);
}

/** Kişi → o gün üyesi olduğu tek ekip. Ekibi olmayan ya da birden çok ekibi olan kişi listede yoktur. */
export function teamsOnDate(memberships: readonly SquadMembership[], date: string): Map<string, number> {
  const squads = new Map<string, Set<number>>();
  for (const row of memberships) {
    if (row.joinedOn > date) continue;
    if (row.leftOn !== null && row.leftOn < date) continue;
    const set = squads.get(row.userId) ?? new Set<number>();
    set.add(row.squadId);
    squads.set(row.userId, set);
  }

  const teams = new Map<string, number>();
  for (const [userId, set] of squads) {
    if (set.size === 1) teams.set(userId, [...set][0]);
  }
  return teams;
}

export type TeamLookup = (userId: string | null) => number | null;

/** Dönemin ekibi varsa onu, yoksa kişinin o günkü ekibini veren arama. */
export function teamLookup(periodTeamId: number | null, teams: ReadonlyMap<string, number>): TeamLookup {
  return (userId) => {
    if (periodTeamId !== null) return periodTeamId;
    if (userId === null) return null;
    return teams.get(userId) ?? null;
  };
}

/** insert_assignments satırlarına rater_team_id ve ratee_team_id ekler. */
export function withTeams<T extends { rater_id: string | null; ratee_id: string }>(
  rows: readonly T[],
  teamOf: TeamLookup,
): (T & { rater_team_id: number | null; ratee_team_id: number | null })[] {
  return rows.map((row) => ({
    ...row,
    rater_team_id: teamOf(row.rater_id),
    ratee_team_id: teamOf(row.ratee_id),
  }));
}
