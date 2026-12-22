// US 9.2.2: mentorun ekip envanter gelişimi ekranının saf kuralları.
// Veritabanına bağlanmaz; satırlar get_inventory_section_progress ve
// get_inventory_answer_changes RPC'lerinden gelir (bkz. data.ts).
import type { AnswerChangeRow, PeriodSprintRow, SectionProgressRow } from "./schemas";

/** Bir üyenin envanter durumu: karşılaştırma yapılabildi mi, yapılamadıysa neden? */
export type MemberStatus = "compared" | "no_end" | "no_baseline" | "not_comparable";

export type MemberSectionCell = {
  section: string;
  baseline: number | null;
  end: number | null;
  /** Yalnızca iki envanterde de puanlanmış sorulardan; karşılaştırılamıyorsa null. */
  gap: number | null;
  comparedQuestions: number;
};

export type MemberProgress = {
  participantId: string;
  name: string;
  initials: string;
  status: MemberStatus;
  /** Bölüm farklarının ortalaması; hiç fark yoksa null. */
  averageGap: number | null;
  /** Grubun bütün bölümleri, bölüm sırasıyla. */
  sections: MemberSectionCell[];
};

export type SectionSummary = {
  section: string;
  position: number;
  /** Üyelerin bu bölümdeki farklarının ortalaması. */
  averageGap: number | null;
  /** Üyelerin bu bölümdeki bitiş puanlarının ortalaması. */
  averageEnd: number | null;
};

export type TeamProgress = {
  members: MemberProgress[];
  sections: SectionSummary[];
  comparedMemberCount: number;
  /** Karşılaştırılabilen üyelerin ortalama farklarının ortalaması. */
  teamAverageGap: number | null;
  /** Ortalama farkı en yüksek bölüm(ler); fark yoksa boş. */
  bestSections: SectionSummary[];
};

export type RankedMember = {
  participantId: string;
  name: string;
  baseline: number;
  end: number;
  gap: number;
  comparedQuestions: number;
};

export type ExcludedMember = {
  participantId: string;
  name: string;
  reason: string;
};

export type SectionComparison = {
  section: string;
  /** Farkı büyükten küçüğe. */
  ranked: RankedMember[];
  /** En çok gelişen(ler): fark sıfırdan büyükse, eşitlerin hepsi. */
  mostImproved: RankedMember[];
  /** En çok gerileyen(ler): fark sıfırdan küçükse, eşitlerin hepsi. */
  mostDeclined: RankedMember[];
  /** Sıralamaya girmeyenler ve nedeni. */
  excluded: ExcludedMember[];
};

export const EXCLUSION_REASONS: Record<Exclude<MemberStatus, "compared">, string> = {
  no_end: "Bitiş envanteri sonucu yok",
  no_baseline: "Başlangıç envanteri sonucu yok",
  not_comparable: "Bu bölümde karşılaştırılabilir soru yok",
};

/** Ekranda bir ondalıkla gösterilen değer; eşitlik ve sıralama da bununla yapılır. */
export function roundOne(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/** Farkı işaretli ve bir ondalıkla yazar: +0,6 · −0,3 · 0,0. */
export function formatGap(gap: number): string {
  const rounded = roundOne(gap);
  const text = Math.abs(rounded).toFixed(1).replace(".", ",");
  if (rounded > 0) return `+${text}`;
  if (rounded < 0) return `−${text}`;
  return "0,0";
}

/** Farkın yönü: ok ikonu ve renk için. */
export function gapDirection(gap: number): "up" | "down" | "same" {
  const rounded = roundOne(gap);
  if (rounded > 0) return "up";
  if (rounded < 0) return "down";
  return "same";
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase("tr-TR");
}

type PairRow = {
  iteration_id: number;
  team_id?: number | null;
  baseline_period_id?: string | null;
  end_period_id?: string | null;
};

const pairIdsOf = (row: PairRow): string[] =>
  [row.baseline_period_id, row.end_period_id].filter((id): id is string => typeof id === "string");

/**
 * Bir iterasyonun bir ekibinin bir envanter çifti (başlangıç + bitiş). Her sprintin kendi
 * envanteri olduğundan bir ekibin birden çok çifti olabilir; o zaman `sprintName` doludur.
 */
export type ProgressGroup = {
  key: string;
  iterationId: number;
  teamId: number | null;
  /** Çiftin dönemleri; satırlarda dönem kimliği yoksa boş. */
  periodIds: string[];
  sprintName: string | null;
};

/** Satır bu grubun mu? Dönem kimliği olmayan satır iterasyon ve ekibe göre eşleşir. */
export function isInGroup(
  row: PairRow,
  group: Pick<ProgressGroup, "iterationId" | "teamId"> & { periodIds?: readonly string[] },
): boolean {
  if (row.iteration_id !== group.iterationId) return false;
  if (row.team_id !== undefined && row.team_id !== group.teamId) return false;
  const ids = pairIdsOf(row);
  const periodIds = group.periodIds ?? [];
  return ids.length === 0 || periodIds.length === 0 || ids.some((id) => periodIds.includes(id));
}

/**
 * Satırlardaki gruplar; en yeni iterasyon, aynı ekipte en yeni sprint önce. Yalnız başlangıcı ya da
 * yalnız bitişi olan üye, ortak dönem üzerinden aynı çifte girer. Ekibin tek çifti varsa anahtar
 * "iterasyon-ekip"tir (eski bağlantılar çalışır); birden çoksa sonuna dönem kimliği eklenir.
 */
export function listGroups(
  rows: readonly SectionProgressRow[],
  periodSprints: readonly PeriodSprintRow[] = [],
): ProgressGroup[] {
  const teams = Map.groupBy(rows, (row) => `${row.iteration_id}-${row.team_id ?? 0}`);
  const sprintOf = new Map(periodSprints.map((item) => [item.period_id, item]));

  const groups = [...teams].flatMap(([teamKey, teamRows]) => {
    let pairs: Set<string>[] = [];
    for (const row of teamRows) {
      const ids = pairIdsOf(row);
      if (ids.length === 0) continue;
      const touching = pairs.filter((pair) => ids.some((id) => pair.has(id)));
      pairs = [
        ...pairs.filter((pair) => !touching.includes(pair)),
        new Set([...touching.flatMap((pair) => [...pair]), ...ids]),
      ];
    }
    const { iteration_id: iterationId, team_id: teamId } = teamRows[0];
    if (pairs.length <= 1) {
      return [{ key: teamKey, iterationId, teamId, periodIds: [...(pairs[0] ?? [])].sort(), sprintName: null, startsOn: "" }];
    }
    return pairs.map((pair) => {
      const periodIds = [...pair].sort();
      const sprint = periodIds.map((id) => sprintOf.get(id)).find((item) => item !== undefined);
      return {
        key: `${teamKey}-${periodIds[0]}`,
        iterationId,
        teamId,
        periodIds,
        sprintName: sprint?.sprint_name ?? null,
        startsOn: sprint?.starts_on ?? "",
      };
    });
  });

  return groups
    .sort(
      (x, y) =>
        y.iterationId - x.iterationId ||
        (x.teamId ?? 0) - (y.teamId ?? 0) ||
        y.startsOn.localeCompare(x.startsOn) ||
        x.key.localeCompare(y.key),
    )
    .map(({ key, iterationId, teamId, periodIds, sprintName }) => ({ key, iterationId, teamId, periodIds, sprintName }));
}

/** "Güz 2026 · Mobil ekip · Sprint 2"; ekip ve sprint yalnız birden çoksa yazılır. */
export function groupLabels(
  groups: readonly ProgressGroup[],
  names: { iterations: ReadonlyMap<number, string>; teams: ReadonlyMap<number, string> },
): { iterationName: string; teamName: string | null; label: string }[] {
  const manyTeams = new Set(groups.map((group) => group.teamId)).size > 1;
  const sameTeam = (x: ProgressGroup) => (y: ProgressGroup) => x.iterationId === y.iterationId && x.teamId === y.teamId;
  return groups.map((group) => {
    const iterationName = names.iterations.get(group.iterationId) ?? "İterasyon";
    const teamName = group.teamId === null ? null : (names.teams.get(group.teamId) ?? null);
    const siblings = groups.filter(sameTeam(group));
    // Sprint adı okunamadıysa çiftler yine de ayırt edilsin.
    const pairName =
      siblings.length > 1 ? (group.sprintName ?? `Envanter ${siblings.length - siblings.indexOf(group)}`) : null;
    return {
      iterationName,
      teamName,
      label: [iterationName, manyTeams ? teamName : null, pairName].filter(Boolean).join(" · "),
    };
  });
}

/** Bir ekibin birden çok çifti varsa sprint adları okunmalıdır: çiftlerin dönemleri, yoksa boş. */
export function periodsToName(groups: readonly ProgressGroup[]): string[] {
  const count = Map.groupBy(groups, (group) => `${group.iterationId}-${group.teamId ?? 0}`);
  return [...count.values()].filter((items) => items.length > 1).flatMap((items) => items.flatMap((item) => item.periodIds));
}

function memberStatus(cells: readonly MemberSectionCell[]): MemberStatus {
  if (cells.some((cell) => cell.gap !== null)) return "compared";
  if (cells.every((cell) => cell.end === null)) return "no_end";
  if (cells.every((cell) => cell.baseline === null)) return "no_baseline";
  return "not_comparable";
}

/**
 * Bir grubun (iterasyon + ekip + envanter çifti) satırlarından üye ve bölüm özetlerini kurar.
 * `names`: katılımcı kimliği → ad soyad. Adı bulunamayan üye "Ad bilgisi yok" olur.
 */
export function buildTeamProgress(
  rows: readonly SectionProgressRow[],
  names: ReadonlyMap<string, string>,
): TeamProgress {
  const positions = new Map<string, number>();
  for (const row of rows) {
    const current = positions.get(row.section);
    if (current === undefined || row.section_position < current) positions.set(row.section, row.section_position);
  }
  const sectionOrder = [...positions.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "tr"))
    .map(([section]) => section);

  const byMember = new Map<string, Map<string, SectionProgressRow>>();
  for (const row of rows) {
    const cells = byMember.get(row.participant_id) ?? new Map<string, SectionProgressRow>();
    cells.set(row.section, row);
    byMember.set(row.participant_id, cells);
  }

  const members: MemberProgress[] = [...byMember.entries()].map(([participantId, cellsBySection]) => {
    const sections = sectionOrder.map((section): MemberSectionCell => {
      const row = cellsBySection.get(section);
      return {
        section,
        baseline: row?.baseline_score ?? null,
        end: row?.end_score ?? null,
        gap: row?.inventory_gap ?? null,
        comparedQuestions: row?.compared_question_count ?? 0,
      };
    });
    const name = names.get(participantId) ?? "Ad bilgisi yok";
    return {
      participantId,
      name,
      initials: initialsOf(name),
      status: memberStatus(sections),
      averageGap: average(sections.flatMap((cell) => (cell.gap === null ? [] : [cell.gap]))),
      sections,
    };
  });
  members.sort((a, b) => a.name.localeCompare(b.name, "tr"));

  const sections = sectionOrder.map((section): SectionSummary => {
    const cells = members.map((member) => member.sections.find((cell) => cell.section === section));
    return {
      section,
      position: positions.get(section) ?? 0,
      averageGap: average(cells.flatMap((cell) => (cell?.gap == null ? [] : [cell.gap]))),
      averageEnd: average(cells.flatMap((cell) => (cell?.end == null ? [] : [cell.end]))),
    };
  });

  const withGap = sections.filter((section) => section.averageGap !== null);
  const bestGap = withGap.length > 0 ? Math.max(...withGap.map((s) => roundOne(s.averageGap ?? 0))) : null;

  return {
    members,
    sections,
    comparedMemberCount: members.filter((member) => member.status === "compared").length,
    teamAverageGap: average(members.flatMap((m) => (m.averageGap === null ? [] : [m.averageGap]))),
    bestSections:
      bestGap === null ? [] : withGap.filter((section) => roundOne(section.averageGap ?? 0) === bestGap),
  };
}

/** Bir bölümde üyeleri farka göre sıralar; karşılaştırılamayanları nedeniyle ayırır (AC3, AC4). */
export function compareSection(progress: TeamProgress, section: string): SectionComparison {
  const ranked: RankedMember[] = [];
  const excluded: ExcludedMember[] = [];

  for (const member of progress.members) {
    const cell = member.sections.find((item) => item.section === section);
    if (cell && cell.gap !== null && cell.baseline !== null && cell.end !== null) {
      ranked.push({
        participantId: member.participantId,
        name: member.name,
        baseline: cell.baseline,
        end: cell.end,
        gap: cell.gap,
        comparedQuestions: cell.comparedQuestions,
      });
      continue;
    }
    const status = member.status === "compared" ? "not_comparable" : member.status;
    excluded.push({ participantId: member.participantId, name: member.name, reason: EXCLUSION_REASONS[status] });
  }

  ranked.sort((a, b) => b.gap - a.gap || a.name.localeCompare(b.name, "tr"));

  const top = ranked.length > 0 ? roundOne(ranked[0].gap) : null;
  const bottom = ranked.length > 0 ? roundOne(ranked[ranked.length - 1].gap) : null;

  return {
    section,
    ranked,
    mostImproved: top !== null && top > 0 ? ranked.filter((m) => roundOne(m.gap) === top) : [],
    mostDeclined: bottom !== null && bottom < 0 ? ranked.filter((m) => roundOne(m.gap) === bottom) : [],
    excluded,
  };
}

export type AnswerChange = {
  questionId: string;
  section: string;
  question: string;
  before: string | null;
  after: string | null;
  /** İki envanterde de cevap yoksa null (karşılaştırılamaz). */
  changed: boolean | null;
};

/** Puanlanmayan soruların cevap değişimleri; soru sırasıyla. */
export function buildAnswerChanges(rows: readonly AnswerChangeRow[]): AnswerChange[] {
  const join = (answers: readonly string[] | null) =>
    answers === null || answers.length === 0 ? null : answers.join(", ");
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .map((row) => ({
      questionId: row.inventory_question_id,
      section: row.section,
      question: row.question_text,
      before: join(row.baseline_answers),
      after: join(row.end_answers),
      changed: row.is_changed,
    }));
}

export type MemberHighlights = {
  best: MemberSectionCell[];
  worst: MemberSectionCell[];
};

/** Üyenin en çok ve en az geliştiği bölümler (eşitlerin hepsi). */
export function memberHighlights(member: MemberProgress): MemberHighlights {
  const withGap = member.sections.filter((cell) => cell.gap !== null);
  if (withGap.length === 0) return { best: [], worst: [] };
  const values = withGap.map((cell) => roundOne(cell.gap ?? 0));
  const max = Math.max(...values);
  const min = Math.min(...values);
  return {
    best: withGap.filter((cell) => roundOne(cell.gap ?? 0) === max),
    worst: max === min ? [] : withGap.filter((cell) => roundOne(cell.gap ?? 0) === min),
  };
}
