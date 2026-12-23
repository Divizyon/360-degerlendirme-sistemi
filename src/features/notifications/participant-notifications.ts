// Katılımcının bildirim metinleri ve aynı dönemin bildirimlerini birleştirme. Saf: veritabanına bağlanmaz.
// Kalan form ve son gün, bildirimin yazıldığı andaki değil şu anki görevlerden gelir (bildirim eskiyebilir).
import type { AssignedEvaluationItem } from "@/features/evaluation/assigned-evaluations";
import { taskPeriodHref } from "@/features/evaluation/participant-tasks";
import {
  formatNotificationDeadline,
  formatNotificationRaterTypes,
  formatReminderNotification,
} from "@/features/evaluation/reminder-notifications";
import { myResultsPeriodLink } from "@/features/results/my-results-period-param";
import type { ScoreTrendPoint } from "@/features/results/my-score-trend";
import type { RaterType } from "@/lib/rater-types";

import type { NotificationFilter, NotificationItem } from "./notifications";

/** Katılımcının süzgeçleri; adreste başka bir tür varsa (eski bağlantı) hepsi gösterilir. */
export type ParticipantNotificationFilter = "all" | "unread";

export function toParticipantFilter(filter: NotificationFilter): ParticipantNotificationFilter {
  return filter === "unread" ? "unread" : "all";
}

type PeriodForms = {
  title: string;
  /** Dönem açık ve süresi geçmemiş; form doldurulabilir. */
  canFill: boolean;
  endsAt: string;
  total: number;
  submitted: number;
  openCount: number;
  openTypes: RaterType[];
  allTypes: RaterType[];
};

export type ParticipantNotification = {
  id: string;
  emoji: string;
  title: string;
  message: string | null;
  /** "Son gün: 31 Aralık, 23:59" gibi; yoksa null. */
  deadline: string | null;
  href: string | null;
  /** Ayrı düğmesi olan bildirimlerde düğme yazısı. */
  actionLabel: string | null;
  score: { value: number; previous: number | null; change: number | null } | null;
  createdAt: string;
  unread: boolean;
};

export type NotificationGroup = {
  head: ParticipantNotification;
  /** Aynı dönemin daha eski bildirimleri, yeniden eskiye. */
  older: ParticipantNotification[];
  /** Satır açılınca okundu yapılacak bildirimler. */
  unreadIds: string[];
};

export type ParticipantNotificationContext = {
  evaluations: readonly AssignedEvaluationItem[];
  scores: readonly ScoreTrendPoint[];
  now: Date;
};

function collectPeriodForms(evaluations: readonly AssignedEvaluationItem[], now: Date): Map<string, PeriodForms> {
  const byPeriod = new Map<string, PeriodForms>();
  for (const item of evaluations) {
    const forms = byPeriod.get(item.periodId) ?? {
      title: item.periodTitle,
      canFill: item.periodStatus === "active" && Date.parse(item.periodEndsAt) > now.getTime(),
      endsAt: item.periodEndsAt,
      total: 0,
      submitted: 0,
      openCount: 0,
      openTypes: [],
      allTypes: [],
    };
    forms.total += 1;
    forms.allTypes.push(item.relation);
    if (item.status === "submitted") forms.submitted += 1;
    if (item.status === "assigned" || item.status === "draft") {
      forms.openCount += 1;
      forms.openTypes.push(item.relation);
    }
    byPeriod.set(item.periodId, forms);
  }
  return byPeriod;
}

type Texts = Pick<ParticipantNotification, "emoji" | "title" | "message" | "deadline" | "actionLabel">;

function textsOf(item: NotificationItem, forms: PeriodForms | undefined, now: Date): Texts {
  // Envanter dönemlerinin başlığı boştur; adı ("Bitiş envanteri") görev listesinden gelir.
  const period = item.periodTitle ?? forms?.title ?? null;
  const titled = (withPeriod: (name: string) => string) => (period ? withPeriod(period) : item.title);
  const base = { message: null, deadline: null, actionLabel: null };

  switch (item.kind) {
    case "reminder": {
      if (forms?.canFill && forms.openCount > 0) {
        const text = formatReminderNotification({
          periodTitle: period,
          raterTypes: forms.openTypes,
          pendingCount: forms.openCount,
          endsAt: forms.endsAt,
          now,
        });
        return {
          emoji: text.emoji,
          title: text.title,
          message: text.message,
          deadline: text.deadlineText,
          actionLabel: text.actionLabel,
        };
      }
      return {
        ...base,
        emoji: "⏳",
        title: titled((name) => `${name} için hatırlatma`),
        message:
          forms && forms.submitted === forms.total
            ? "Bütün formlarını gönderdin."
            : forms
              ? "Bu dönemin süresi doldu."
              : null,
      };
    }
    case "period_created":
      return { ...base, emoji: "🗓️", title: titled((name) => `${name} oluşturuldu`) };
    case "period_started":
      return {
        ...base,
        emoji: "🚀",
        title: titled((name) => `${name} dönemi başladı`),
        message: forms ? `${forms.total} değerlendirme atandı: ${formatNotificationRaterTypes(forms.allTypes)}.` : null,
      };
    case "period_extended":
      return {
        ...base,
        emoji: "📅",
        title: titled((name) => `${name} süresi uzatıldı`),
        deadline: forms ? formatNotificationDeadline(forms.endsAt) : null,
      };
    case "period_closed":
      return {
        ...base,
        emoji: "🔒",
        title: titled((name) => `${name} dönemi kapandı`),
        message: !forms
          ? null
          : forms.submitted === forms.total
            ? "Bütün formlarını göndermiştin."
            : `${forms.total - forms.submitted} formun gönderilmeden kapandı.`,
      };
    case "results_published":
      return {
        ...base,
        emoji: "🎉",
        title: titled((name) => `${name} sonuçların yayımlandı`),
        message: "Puanların ve sana yazılan yorumlar hazır.",
        actionLabel: "Sonuçlarımı gör",
      };
    default:
      return { ...base, emoji: item.category === "access" ? "🔑" : "🔔", title: item.title, message: item.detail };
  }
}

/** Bildirimin sözünü ettiği dönemi açan adres; dönemi yoksa türün genel sayfası. */
function hrefOf(item: NotificationItem): string | null {
  if (!item.periodId) return item.href;
  if (item.category === "results") {
    return myResultsPeriodLink(item.periodId);
  }
  return item.category === "period" || item.category === "reminder" ? taskPeriodHref(item.periodId) : item.href;
}

/**
 * Bildirimleri (yeniden eskiye) katılımcı metinleriyle döndürür. Aynı dönemin dönem ve hatırlatma
 * bildirimleri tek satır olur: en yenisi görünür, eskileri altında durur. Sonuç bildirimi ayrı kalır.
 */
export function buildNotificationGroups(
  items: readonly NotificationItem[],
  { evaluations, scores, now }: ParticipantNotificationContext,
): NotificationGroup[] {
  const formsByPeriod = collectPeriodForms(evaluations, now);
  const scoreByPeriod = new Map(scores.map((point) => [point.periodId, point]));
  const groups: NotificationGroup[] = [];
  const groupByPeriod = new Map<string, NotificationGroup>();

  for (const item of items) {
    const periodId = item.periodId ?? null;
    const point = item.kind === "results_published" && periodId ? scoreByPeriod.get(periodId) : undefined;
    const notification: ParticipantNotification = {
      id: item.id,
      ...textsOf(item, periodId ? formsByPeriod.get(periodId) : undefined, now),
      href: hrefOf(item),
      score: point ? { value: point.score, previous: point.previous, change: point.change } : null,
      createdAt: item.createdAt,
      unread: item.unread,
    };

    const folds = periodId !== null && (item.category === "period" || item.category === "reminder");
    const existing = folds ? groupByPeriod.get(periodId) : undefined;
    if (existing) {
      existing.older.push(notification);
      if (item.unread) existing.unreadIds.push(item.id);
      continue;
    }
    const group: NotificationGroup = { head: notification, older: [], unreadIds: item.unread ? [item.id] : [] };
    groups.push(group);
    if (folds) groupByPeriod.set(periodId, group);
  }
  return groups;
}

/** Genel bakış'taki son haberler: kalan formlar o sayfada zaten yazdığı için hatırlatmalar girmez. */
export function pickRecentNews(items: readonly NotificationItem[], limit: number, context: ParticipantNotificationContext) {
  return buildNotificationGroups(
    items.filter((item) => item.category !== "reminder"),
    context,
  ).slice(0, limit);
}
