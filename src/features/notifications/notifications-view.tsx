"use client";

// Bildirimler sayfası (Efe, 23 Ara ekran görüntüsü): büyük başlık ve kartsız, ince çizgilerle ayrılmış düz liste.
// Satırda solda mesaj ve gönderen ("Sistem" ya da "Ad Soyad · Unvan"), sağda tarih ve saat; en yeni üstte.
// Okunmamış bildirim küçük sarı noktayla gösterilir; tıklanınca okundu işaretlenir (Server Action).
// Hiç bildirim yokken ekran örnek veriyle, "Örnek veri" rozetiyle gösterilir (notification-feed.ts).
import { BellOff, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { cn } from "@/lib/utils";

import { markAllNotificationsReadAction, markNotificationReadAction } from "./actions";
import {
  feedDateLabel,
  feedTimeLabel,
  NOTIFICATIONS_SAMPLE_NOTE,
  SAMPLE_NOTIFICATIONS,
  senderLabel,
  toFeedItems,
  type NotificationFeedItem,
} from "./notification-feed";
import type { NotificationsPageData } from "./notification-service";
import { NOTIFICATION_MESSAGES as M } from "./notifications";

type Feedback = { kind: "success" | "error"; message: string } | null;

/** "Örnek veri" rozeti: başlığın yanında, yalnız liste örnek veriyle gösterilirken. */
function SampleDataBadge() {
  return (
    <span
      data-slot="sample-data-badge"
      title={NOTIFICATIONS_SAMPLE_NOTE}
      className="ml-3 inline-flex items-center rounded-full bg-[var(--accent-subtle)] px-2.5 py-0.5 align-middle font-sans text-xs font-semibold tracking-normal text-[var(--status-warning-fg)]"
    >
      Örnek veri
    </span>
  );
}

function FeedRowContent({ item }: { item: NotificationFeedItem }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 items-start gap-2.5">
        {item.unread && (
          <span className="mt-2 flex shrink-0">
            <span aria-hidden="true" className="size-2 rounded-full bg-[var(--accent-default)]" />
            <span className="sr-only">Okunmadı</span>
          </span>
        )}
        <span className="min-w-0">
          <span
            data-slot="notification-message"
            className={cn("block text-[var(--text-primary)]", item.unread ? "font-medium" : "font-normal")}
          >
            {item.message}
          </span>
          <span data-slot="notification-sender" className="mt-1 block text-sm text-[var(--text-secondary)]">
            {senderLabel(item.sender)}
          </span>
        </span>
      </span>
      <time dateTime={item.createdAt} className="shrink-0 text-right tabular-nums">
        <span data-slot="notification-date" className="block text-sm text-[var(--ink-secondary)]">
          {feedDateLabel(item.createdAt)}
        </span>
        <span data-slot="notification-time" className="mt-1 block text-xs text-[var(--text-secondary)]">
          {feedTimeLabel(item.createdAt)}
        </span>
      </time>
    </>
  );
}

function FeedRow({ item, onOpen }: { item: NotificationFeedItem; onOpen?: (item: NotificationFeedItem) => void }) {
  const className = "flex w-full items-start justify-between gap-6 py-5 text-left";
  const interactive =
    "-mx-3 rounded-[var(--radius-button)] px-3 transition-colors hover:bg-[var(--bg-row-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

  if (item.href) {
    return (
      <Link href={item.href} onClick={() => onOpen?.(item)} className={cn(className, interactive)}>
        <FeedRowContent item={item} />
      </Link>
    );
  }
  if (onOpen && item.unread) {
    return (
      <button type="button" onClick={() => onOpen(item)} className={cn(className, interactive)}>
        <FeedRowContent item={item} />
      </button>
    );
  }
  return (
    <div className={className}>
      <FeedRowContent item={item} />
    </div>
  );
}

function FeedList({ items, onOpen }: { items: readonly NotificationFeedItem[]; onOpen?: (item: NotificationFeedItem) => void }) {
  return (
    <ul aria-label="Bildirimler" className="flex flex-col divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
      {items.map((item) => (
        <li key={item.id}>
          <FeedRow item={item} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

// nowIso: sayfa hâlâ verir (eski göreli zaman satırı için); bu görünüm mutlak tarih/saat gösterdiğinden kullanılmaz.
// page.tsx açık PR #233'te değiştiği için prop kaldırılmadı.
export function NotificationsView({ data }: { data: NotificationsPageData; nowIso?: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const sampleMode = data.totalCount === 0;
  const items = toFeedItems(data.items);

  function handleOpen(item: NotificationFeedItem) {
    if (!item.unread) return;
    startTransition(async () => {
      const result = await markNotificationReadAction(item.id);
      if (!result.ok) setFeedback({ kind: "error", message: result.message });
      router.refresh();
    });
  }

  function handleMarkAll() {
    setFeedback(null);
    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      setFeedback(result.ok ? { kind: "success", message: M.allRead } : { kind: "error", message: result.message });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={
          <>
            Bildirimler
            {sampleMode && <SampleDataBadge />}
          </>
        }
        actions={
          !sampleMode && data.unreadCount > 0 ? (
            <Button type="button" variant="ghost" size="sm" onClick={handleMarkAll} disabled={isPending}>
              <CheckCheck aria-hidden="true" className="size-4" />
              Tümünü okundu işaretle
            </Button>
          ) : null
        }
      />

      {sampleMode && (
        <p role="status" data-slot="sample-data-note" className="-mt-2 text-sm text-[var(--text-secondary)]">
          {NOTIFICATIONS_SAMPLE_NOTE}
        </p>
      )}

      {feedback && <StatusMessage variant={feedback.kind}>{feedback.message}</StatusMessage>}

      {sampleMode ? (
        <FeedList items={SAMPLE_NOTIFICATIONS} />
      ) : items.length === 0 ? (
        // Filtre yalnız adresle gelir (?filtre=…); bildirim var ama bu filtrede yoksa tümüne dönüş bağlantısı.
        <div className="flex flex-col items-center gap-3">
          <EmptyState icon={<BellOff />} title="Bu filtrede bildirim yok" description="Tüm bildirimleri görebilirsin." />
          <Link
            href="/bildirimler"
            className="text-sm font-medium text-[var(--accent-text)] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
          >
            Tüm bildirimleri göster
          </Link>
        </div>
      ) : (
        <FeedList items={items} onOpen={handleOpen} />
      )}
    </div>
  );
}
