// Değerlendirmelerim ekranı için saf gruplama ve biçimleme: açık dönem görevleri, geçmiş dönemler, sayaçlar.

import type { AssignedEvaluationItem, EvaluationTaskStatus, TaskRelation } from "./assigned-evaluations";

export type AssignedEvaluationGroups = {
  current: AssignedEvaluationItem[];
  past: AssignedEvaluationItem[];
  /** Yalnız açık dönemdeki görevlerin durum sayıları. */
  counts: Record<EvaluationTaskStatus, number>;
  /** Açık dönem görevlerinde tamamlanma yüzdesi (görev yoksa 0). */
  percent: number;
};

export function groupAssignedEvaluations(items: AssignedEvaluationItem[]): AssignedEvaluationGroups {
  const current = items.filter((item) => item.periodStatus === "active");
  const past = items.filter((item) => item.periodStatus !== "active");
  const counts: Record<EvaluationTaskStatus, number> = {
    assigned: 0,
    draft: 0,
    submitted: 0,
    not_completed: 0,
  };
  for (const item of current) counts[item.status] += 1;
  const percent = current.length === 0 ? 0 : Math.round((counts.submitted / current.length) * 100);
  return { current, past, counts, percent };
}

/** Değerlendirilen kişinin yanıtı adıyla göremediği ilişkiler (AGENTS.md §6 Anonimlik). */
const ANONYMOUS_RELATIONS: ReadonlySet<TaskRelation> = new Set<TaskRelation>([
  "teammate",
  "member_to_mentor",
  "member_to_program_team",
]);

export function isAnonymousRelation(relation: TaskRelation): boolean {
  return ANONYMOUS_RELATIONS.has(relation);
}

/** İlerleme yüzdesi; soru sayısı bilinmiyorsa gönderilmiş görev %100, diğerleri %0. */
export function taskPercent(item: Pick<AssignedEvaluationItem, "progress" | "status">): number {
  if (item.progress && item.progress.total > 0) {
    return Math.round((Math.min(item.progress.answered, item.progress.total) / item.progress.total) * 100);
  }
  return item.status === "submitted" ? 100 : 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Kapanışa kalan süre, büyük gösterim için: "3 gün", "5 saat", "40 dk", "Kapandı". */
export function formatTimeLeft(endsAt: string, nowMs: number): string {
  const left = Date.parse(endsAt) - nowMs;
  if (Number.isNaN(left) || left <= 0) return "Kapandı";
  if (left >= DAY_MS) return `${Math.floor(left / DAY_MS)} gün`;
  if (left >= HOUR_MS) return `${Math.floor(left / HOUR_MS)} saat`;
  return `${Math.max(1, Math.floor(left / 60000))} dk`;
}

const SHORT_FORMATTER = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** "21 Ara 18:00" (Türkiye saati). */
export function formatShortDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return SHORT_FORMATTER.format(date).replace(",", "");
}

/** Ad soyadın baş harfleri (avatar): "Ayşe Yılmaz" → "AY". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part.charAt(0).toLocaleUpperCase("tr")).join("") || "?";
}

/** Prototipteki kısa ilişki adları (görev kartı, geçmiş tablo, form üstü). */
export const RELATION_SHORT_LABELS: Record<TaskRelation, string> = {
  self: "Öz değerlendirme",
  teammate: "Akran",
  mentor: "Mentor → üye",
  member_to_mentor: "Üye → mentor",
  program_team: "Program ekibi → üye",
  member_to_program_team: "Üye → program ekibi",
};

export type TaskListAudience = "participant" | "mentor";

/** Sayfa açıklaması (prototip PAGES.kdeg / PAGES.mdeg). */
export const TASK_LIST_DESCRIPTIONS: Record<TaskListAudience, string> = {
  participant:
    "Bu dönem doldurman gereken değerlendirmeler. Akran ve üye → mentor / program ekibi değerlendirmelerin anonimdir.",
  mentor:
    "Ekibindeki üyeler için doldurman gereken mentor değerlendirmeleri. Mentor değerlendirmesi üyeye adınla gösterilir.",
};
