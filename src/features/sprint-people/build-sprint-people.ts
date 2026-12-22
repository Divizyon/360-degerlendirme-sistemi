// "Sprintin kişileri" (Sonuçlar, program ekibi): saf hesaplar. Veritabanına bağlanmaz; satırlar
// data.ts'den gelir. Puan hesabı yapılmaz: sprint genel puanı, kayıtlı genel puanların
// (participant_type_scores, evaluation_type boş) ortalamasıdır. Seviye (Efe, 22 Ara): bu puan programın seviye
// listesine (iteration_levels) göre pickIterationLevel ile seçilir, kişi sayfasının üstündeki değerle aynı;
// participant_results.level_id kullanılmaz.
import { pickIterationLevel, type IterationLevel } from "@/features/program-levels/iteration-levels-rules";

export type SprintPeriodRef = { periodId: string; teamName: string };

export type ParticipantRow = { period_id: string; participant_id: string; removed_at: string | null };
export type UserRow = { id: string; name: string | null; surname: string | null };
export type TypeScoreRow = { period_id: string; participant_id: string; evaluation_type: string | null; score: number | null };
export type AssignmentRow = { period_id: string; rater_id: string | null; status: string; removed_at: string | null };

export type SprintPerson = {
  participantId: string;
  name: string;
  /** Kişinin bu sprintteki ekip(ler)i; birden çok değerlendirmede aynı ad bir kez yazılır. */
  teamNames: string[];
  /** Sprintteki yayımlanmış değerlendirmelerdeki genel puanların ortalaması; yoksa null. */
  score: number | null;
  completedTasks: number;
  totalTasks: number;
  /** Sprint genel puanının programın seviye aralığındaki seviyesi; puan, liste ya da uygun aralık yoksa null. */
  levelLabel: string | null;
  /** Seviyenin listedeki sırası (1 = en düşük) ve seviye sayısı; yıldızlar için. */
  levelRank: { rank: number; total: number } | null;
};

export const UNKNOWN_PERSON = "Adı bilinmeyen katılımcı";

export function fullName(user: UserRow | undefined): string {
  const name = `${user?.name ?? ""} ${user?.surname ?? ""}`.trim();
  return name || UNKNOWN_PERSON;
}

/** "Çınar · 2. değerlendirme" → "Çınar": kişi listesinde ekip adı bir kez yazılır. */
export function baseTeamName(teamName: string): string {
  return teamName.replace(/ · \d+\. değerlendirme$/, "");
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function buildSprintPeople(input: {
  periods: readonly SprintPeriodRef[];
  participants: readonly ParticipantRow[];
  users: readonly UserRow[];
  typeScores: readonly TypeScoreRow[];
  assignments: readonly AssignmentRow[];
  /** Programın seviye listesi (iteration_levels); okunamazsa null (seviye boş kalır). */
  levels: readonly IterationLevel[] | null;
}): SprintPerson[] {
  const teamByPeriod = new Map(input.periods.map((p) => [p.periodId, p.teamName]));
  const usersById = new Map(input.users.map((u) => [u.id, u]));

  const people = new Map<string, { periods: Set<string> }>();
  for (const row of input.participants) {
    if (row.removed_at !== null || !teamByPeriod.has(row.period_id)) continue;
    const entry = people.get(row.participant_id) ?? { periods: new Set<string>() };
    entry.periods.add(row.period_id);
    people.set(row.participant_id, entry);
  }

  const result: SprintPerson[] = [];
  for (const [participantId, { periods }] of people) {
    const scores = input.typeScores
      .filter(
        (s) =>
          s.participant_id === participantId &&
          s.evaluation_type === null &&
          s.score !== null &&
          periods.has(s.period_id),
      )
      .map((s) => Number(s.score));
    // Görevler: kişinin değerlendirici olduğu, kaldırılmamış görevler.
    const tasks = input.assignments.filter(
      (a) => a.rater_id === participantId && a.removed_at === null && periods.has(a.period_id),
    );
    const score = average(scores);
    const pick = input.levels === null ? null : pickIterationLevel(score, input.levels);
    result.push({
      participantId,
      name: fullName(usersById.get(participantId)),
      teamNames: [...new Set([...periods].map((id) => baseTeamName(teamByPeriod.get(id) as string)))],
      score,
      completedTasks: tasks.filter((t) => t.status === "completed").length,
      totalTasks: tasks.length,
      levelLabel: pick?.status === "ok" ? pick.level.label : null,
      levelRank: pick?.status === "ok" ? { rank: pick.index + 1, total: input.levels?.length ?? 0 } : null,
    });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export type SprintPeopleSort = "name" | "score" | "tasks";

/** Arama (ad ya da ekip) ve sıralama; puanı olmayan sona gider. */
export function filterAndSortPeople(
  people: readonly SprintPerson[],
  query: string,
  sort: SprintPeopleSort,
): SprintPerson[] {
  const q = query.trim().toLocaleLowerCase("tr");
  const filtered = q
    ? people.filter((p) => `${p.name} ${p.teamNames.join(" ")}`.toLocaleLowerCase("tr").includes(q))
    : [...people];
  const byName = (a: SprintPerson, b: SprintPerson) => a.name.localeCompare(b.name, "tr");
  if (sort === "score") {
    return filtered.sort((a, b) => {
      if (a.score === null || b.score === null) return a.score === null ? (b.score === null ? byName(a, b) : 1) : -1;
      return b.score - a.score || byName(a, b);
    });
  }
  if (sort === "tasks") {
    const ratio = (p: SprintPerson) => (p.totalTasks === 0 ? -1 : p.completedTasks / p.totalTasks);
    return filtered.sort((a, b) => ratio(a) - ratio(b) || byName(a, b));
  }
  return filtered.sort(byName);
}
