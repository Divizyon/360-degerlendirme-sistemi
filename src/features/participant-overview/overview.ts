// Katılımcının "Genel bakış" sayfasının saf kuralları: kalan formlar, son gün, tür ilerlemesi, son yorum.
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
  /** Diğer açık dönemlerde doldurulabilecek formlar. */
  otherLeft: number;
  percent: number;
  /** "1 formun kaldı", "Bütün formların tamam" gibi. */
  headline: string;
  /** The period the numbers are about, e.g. "360° Değerlendirme · 2026 Güz Dönemi". */
  periodTitle: string;
  /** "18 gün var" / "Bugün son gün"; null when the end date cannot be read. */
  daysLabel: string | null;
  /** "Son gün: 10 Ocak, 23:59"; empty when the end date cannot be read. */
  deadlineLabel: string;
  types: TypeProgress[];
};

/** Bugün bitiyorsa 0, yarın bitiyorsa 1. Gece yarısı biten dönem bir önceki günün sonunda biter. */
export function daysUntilEnd(endsAt: string, nowMs: number): number | null {
  const end = Date.parse(endsAt);
  if (Number.isNaN(end)) return null;
  return Math.max(0, dayNumber(end - 1) - dayNumber(nowMs));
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
  const days = daysUntilEnd(period.endsAt, nowMs);

  const headline =
    open.length > 0 ? `${open.length} formun kaldı` : expired > 0 ? "Doldurabileceğin form kalmadı" : "Bütün formların tamam";

  return {
    total: current.length,
    done,
    left: open.length,
    expired,
    otherLeft,
    percent: Math.round((done / current.length) * 100),
    headline,
    periodTitle: period.title,
    daysLabel: days === null ? null : days === 0 ? "Bugün son gün" : `${days} gün var`,
    deadlineLabel: formatNotificationDeadline(period.endsAt) ?? "",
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
