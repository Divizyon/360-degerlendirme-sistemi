// Katılımcının "Genel bakış" sayfasının saf kuralları: kalan formlar, takvim, tür ilerlemesi, son yorum.
// Veritabanına bağlanmaz; veriyi sayfa (src/app/ozetim) okur.
import type { AssignedEvaluationItem } from "@/features/evaluation/assigned-evaluations";
import { RELATION_SHORT_LABELS } from "@/features/evaluation/assigned-evaluations-groups";
import { buildTaskPeriods } from "@/features/evaluation/participant-tasks";
import { formatNotificationDeadline } from "@/features/evaluation/reminder-notifications";
import { formatScore } from "@/features/results/calculate-results";
import type { MyPeriodResultView } from "@/features/results/load-my-results";
import { RATER_TYPES, type RaterType } from "@/lib/rater-types";

const DAY_MS = 86_400_000;

const ISTANBUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" });
const SHORT_DAY = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "short" });

/** Türkiye takvimindeki gün, gün farkı hesaplamak için. */
function dayNumber(ms: number): number {
  return Date.parse(`${ISTANBUL_DAY.format(ms)}T00:00:00Z`) / DAY_MS;
}

export type TypeProgress = { relation: RaterType; label: string; done: number; total: number };

export type FormsSummary = {
  total: number;
  done: number;
  /** Doldurulabilir formlar (bekleyen ve devam eden). */
  left: number;
  /** Dönemi açık ama süresi geçmiş formlar. */
  expired: number;
  /** The form the main button opens: a started one first, else the first pending one; null when none is left. */
  nextFormId: string | null;
  /** Diğer açık dönemlerde doldurulabilecek formlar. */
  otherLeft: number;
  percent: number;
  /** "3 formun kaldı, 9 gün var" gibi. */
  headline: string;
  description: string;
  calendar: {
    /** Dönemin ne kadarı geçti (0–100). */
    percent: number;
    todayLabel: string;
    startLabel: string;
    endLabel: string;
  } | null;
  types: TypeProgress[];
};

/** Bugün bitiyorsa 0, yarın bitiyorsa 1. Gece yarısı biten dönem bir önceki günün sonunda biter. */
export function daysUntilEnd(endsAt: string, nowMs: number): number | null {
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return null;
  return Math.max(0, dayNumber(end - 1) - dayNumber(nowMs));
}

function buildCalendar(item: AssignedEvaluationItem, nowMs: number): FormsSummary["calendar"] {
  const start = item.periodStartsAt ? Date.parse(item.periodStartsAt) : Number.NaN;
  const end = Date.parse(item.periodEndsAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  return {
    percent: Math.round(Math.min(1, Math.max(0, (nowMs - start) / (end - start))) * 100),
    todayLabel: `Bugün, ${SHORT_DAY.format(nowMs)}`,
    startLabel: `${SHORT_DAY.format(start)} başladı`,
    endLabel: `${SHORT_DAY.format(end - 1)} kapanıyor`,
  };
}

/**
 * Değerlendirmelerim'in varsayılan olarak açtığı açık dönemin özeti; açık dönemde hiç form yoksa null.
 * Birden çok dönem açıksa sayılar iki sayfada aynı dönemi anlatır, kalanlar `otherLeft` ile yazılır.
 */
export function buildFormsSummary(items: readonly AssignedEvaluationItem[], nowMs: number): FormsSummary | null {
  const [period, ...others] = buildTaskPeriods(items).filter((candidate) => candidate.isOpen);
  if (!period) return null;
  const current = period.items;

  const done = current.filter((item) => item.status === "submitted").length;
  const canFill = (item: AssignedEvaluationItem) => item.status === "assigned" || item.status === "draft";
  const open = current.filter(canFill);
  const expired = current.length - done - open.length;

  const otherLeft = others.flatMap((other) => other.items).filter(canFill).length;
  const next = open[0] ?? null;
  const days = next ? daysUntilEnd(next.periodEndsAt, nowMs) : null;

  let headline: string;
  let description: string;
  if (next) {
    const time = days === null ? "" : days === 0 ? ", bugün son gün" : `, ${days} gün var`;
    headline = `${open.length} formun kaldı${time}`;
    description = [next.periodTitle, formatNotificationDeadline(next.periodEndsAt)].filter(Boolean).join(" · ");
  } else if (expired > 0) {
    headline = "Doldurabileceğin form kalmadı";
    description = "Sonuçlar yayımlanınca bildirim gelecek.";
  } else {
    headline = "Bütün formların bitti";
    description = "Dönem kapanıp sonuçlar yayımlanınca bildirim gelecek.";
  }

  return {
    total: current.length,
    done,
    left: open.length,
    expired,
    nextFormId: (open.find((item) => item.status === "draft") ?? next)?.id ?? null,
    otherLeft,
    percent: Math.round((done / current.length) * 100),
    headline,
    description,
    calendar: next ? buildCalendar(next, nowMs) : null,
    types: RATER_TYPES.flatMap((relation): TypeProgress[] => {
      const own = current.filter((item) => item.relation === relation);
      if (own.length === 0) return [];
      return [
        {
          relation,
          label: RELATION_SHORT_LABELS[relation],
          done: own.filter((item) => item.status === "submitted").length,
          total: own.length,
        },
      ];
    }),
  };
}

export type OverviewComment = {
  /** Yorumun geldiği dönem; "Yorumları gör" onu açar. */
  periodId: string;
  text: string;
  author: string;
  competency: string;
};

/**
 * Son sonuçlardan bir yorum. Kişinin kendi yazdığı (öz) yorum gösterilmez; akran yorumu her zaman
 * "Akran · anonim" yazar. Yorumların tarihi yoktur, o yüzden "en yeni" denmez. Sayfa yenilenince
 * değişmesin diye metne göre ilk yorum seçilir; önce güçlü yönlere bakılır.
 */
export function pickComment(view: MyPeriodResultView | null): OverviewComment | null {
  if (!view) return null;
  const all = view.competencies.flatMap((competency) =>
    competency.comments
      .filter((group) => group.relation !== "self")
      .flatMap((group) =>
        group.texts
          .map((text) => text.trim())
          .filter(Boolean)
          .map((text) => ({
            text,
            strength: group.kind === "strength",
            author:
              group.relation === "teammate"
                ? "Akran · anonim"
                : [group.relation === "mentor" ? "Mentor" : "Program ekibi", group.raterName].filter(Boolean).join(" · "),
            competency: competency.name,
          })),
      ),
  );
  const pool = all.some((comment) => comment.strength) ? all.filter((comment) => comment.strength) : all;
  const first = pool.toSorted((a, b) => a.text.localeCompare(b.text, "tr"))[0];
  return first ? { periodId: view.period.id, text: first.text, author: first.author, competency: first.competency } : null;
}

const SPRINT_NAME = /\b(?:sprint|spr)[\s-]*\d+/i;

/**
 * Çizginin altındaki kısa ad, başlığın sprinti söyleyen parçasıdır: "SPR-04 – Divizyon Günlüğü" → "SPR-04",
 * "Program İzleme · Sprint 1" → "Sprint 1". Sprint yazmıyorsa ilk parça kalır. Aynı sprintin birden çok
 * değerlendirmesi karışmasın diye sırası kalır: "SPR-04 · 2. değerlendirme" → "SPR-04 · 2.".
 */
export function shortPeriodTitle(title: string): string {
  const parts = title.split(/\s+[–·-]\s+/);
  const base = parts.find((part) => SPRINT_NAME.test(part)) ?? (parts[0] || title);
  const round = /·\s+(\d+\.) değerlendirme$/.exec(title)?.[1];
  return round ? `${base} · ${round}` : base;
}

export function formatChange(change: number): string {
  if (change === 0) return "0,0";
  return `${change > 0 ? "+" : "−"}${formatScore(Math.abs(change))}`;
}
