// Bildirimler sayfasının düz listesi (Efe, 23 Ara ekran görüntüsü): her satırda solda mesaj ve gönderen,
// sağda tarih ve saat. Saf: veritabanına bağlanmaz. Bildirim yokken ekran örnek veriyle gösterilir
// (sonuçlar sayfasındaki "Örnek veri" kalıbı, team-results/sample-overview.ts).
import type { NotificationItem } from "./notifications";

/** Bildirimi gönderen kişi. Yoksa bildirim sistemden gelmiştir ("Sistem"). */
export type NotificationSender = { name: string; title: string | null };

export type NotificationFeedItem = {
  id: string;
  message: string;
  sender: NotificationSender | null;
  createdAt: string;
  /** Tıklanınca gidilecek sayfa; örnek veride hep null. */
  href: string | null;
  unread: boolean;
};

export const SYSTEM_SENDER_LABEL = "Sistem";

/** Örnek veri modunda başlığın altındaki görünür açıklama; rozetin title'ı da aynı metin. */
export const NOTIFICATIONS_SAMPLE_NOTE = "Henüz bildirim yok; ekran örnek veriyle gösteriliyor.";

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

// --- Örnek veri ---

/** Ekran görüntüsündeki sırayla (Efe, 23 Ara). Kişiler kurgudur; satırlar bağlantı değildir. */
export const SAMPLE_NOTIFICATIONS: readonly NotificationFeedItem[] = [
  {
    id: "ornek-1",
    message: "Günlük sprintinin puanı düştü.",
    sender: null,
    createdAt: "2026-12-23T09:12:00+03:00",
    href: null,
    unread: false,
  },
  {
    id: "ornek-2",
    message: "Marketplace sonuçlarını görmek için yetki istedi.",
    sender: { name: "Ayşe Kaya", title: "Ürün Yöneticisi" },
    createdAt: "2026-12-23T10:40:00+03:00",
    href: null,
    unread: false,
  },
  {
    id: "ornek-3",
    message: "Günlük sprintinde 3 form eksik.",
    sender: null,
    createdAt: "2026-12-23T11:05:00+03:00",
    href: null,
    unread: false,
  },
  {
    id: "ornek-4",
    message: "Aralık sonuçları yayınlandı.",
    sender: { name: "Selin Arslan", title: "İnsan Kaynakları" },
    createdAt: "2026-12-22T17:30:00+03:00",
    href: null,
    unread: false,
  },
  {
    id: "ornek-5",
    message: "Aralık dönemi 31 Aralık'ta kapanıyor.",
    sender: null,
    createdAt: "2026-12-21T09:00:00+03:00",
    href: null,
    unread: false,
  },
];
