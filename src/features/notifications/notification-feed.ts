// Bildirimler sayfasının düz listesi (Efe, 23 Ara ekran görüntüsü): her satırda solda mesaj ve gönderen,
// sağda tarih ve saat. Saf: veritabanına bağlanmaz.
import type { NotificationItem } from "./notifications";

/** Bildirimi gönderen kişi. Yoksa bildirim sistemden gelmiştir ("Sistem"). */
export type NotificationSender = { name: string; title: string | null };

export type NotificationFeedItem = {
  id: string;
  message: string;
  sender: NotificationSender | null;
  createdAt: string;
  /** Tıklanınca gidilecek sayfa; yoksa null. */
  href: string | null;
  unread: boolean;
};

export const SYSTEM_SENDER_LABEL = "Sistem";

/** "Sistem" ya da "Ad Soyad · Unvan". */
export function senderLabel(sender: NotificationSender | null): string {
  if (!sender || !sender.name.trim()) return SYSTEM_SENDER_LABEL;
  const title = sender.title?.trim();
  return title ? `${sender.name.trim()} · ${title}` : sender.name.trim();
}

/**
 * Gerçek bildirim → liste satırı. list_my_notifications kişi adı döndürmez (payload yalnız talep edenin
 * kimliğini taşır), bu yüzden gönderen şimdilik hep "Sistem"dir. Mesaj başlık ve ayrıntının birleşimidir.
 */
export function toFeedItem(item: NotificationItem): NotificationFeedItem {
  return {
    id: item.id,
    message: item.detail ? `${item.title} · ${item.detail}` : item.title,
    sender: null,
    createdAt: item.createdAt,
    href: item.href,
    unread: item.unread,
  };
}

/** En yeni bildirim en üstte. Tarihi okunamayan kayıt sona gider. */
export function toFeedItems(items: readonly NotificationItem[]): NotificationFeedItem[] {
  const time = (iso: string) => {
    const value = new Date(iso).getTime();
    return Number.isNaN(value) ? Number.NEGATIVE_INFINITY : value;
  };
  return items.map(toFeedItem).sort((a, b) => time(b.createdAt) - time(a.createdAt));
}

// --- Tarih ve saat (Türkçe, Türkiye saati) ---

const LONG_DATE = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});

const CLOCK = new Intl.DateTimeFormat("tr-TR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Europe/Istanbul",
});

/** "23 Aralık 2026". Tarih okunamazsa boş metin. */
export function feedDateLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : LONG_DATE.format(date);
}

/** "09:12". Tarih okunamazsa boş metin. */
export function feedTimeLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : CLOCK.format(date);
}
