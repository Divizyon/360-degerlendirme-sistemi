"use client";

// Bildirimler sayfası (plan §1.3): filtre pill'leri (Tümü / Okunmamış / türler), liste, "Tümünü okundu işaretle".
// Filtre adres çubuğunda (?filtre=okunmamis); liste sunucudan gelir, işaretleme Server Action ile.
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
import type { NotificationsPageData } from "./notification-service";
import { NotificationRow } from "./notification-row";
import {
  FILTER_PARAM,
  FILTER_PARAM_BY_KEY,
  NOTIFICATION_FILTERS,
  NOTIFICATION_MESSAGES as M,
  type NotificationItem,
} from "./notifications";

type Feedback = { kind: "success" | "error"; message: string } | null;

function filterHref(key: (typeof NOTIFICATION_FILTERS)[number]["key"]): string {
  const value = FILTER_PARAM_BY_KEY[key];
  return value ? `/bildirimler?${FILTER_PARAM}=${value}` : "/bildirimler";
}

export function NotificationsView({ data, nowIso }: { data: NotificationsPageData; nowIso: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const now = new Date(nowIso);

  function handleOpen(item: NotificationItem) {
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
        title="Bildirimler"
        description="Değerlendirme, dönem, sonuç ve yetki bildirimlerin. Yalnız uygulama içinde gösterilir."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={handleMarkAll} disabled={isPending || data.unreadCount === 0}>
            <CheckCheck aria-hidden="true" className="size-4" />
            Tümünü okundu işaretle
          </Button>
        }
      />

      <nav aria-label="Bildirim filtresi" className="flex flex-wrap gap-2">
        {NOTIFICATION_FILTERS.map((filter) => {
          const active = filter.key === data.filter;
          return (
            <Link
              scroll={false}
              key={filter.key}
              href={filterHref(filter.key)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                active
                  ? "border-[var(--accent-default)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                  : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {filter.label}
              {filter.key === "unread" && data.unreadCount > 0 && (
                <span className="tabular-nums">({data.unreadCount})</span>
              )}
            </Link>
          );
        })}
      </nav>

      {feedback && <StatusMessage variant={feedback.kind}>{feedback.message}</StatusMessage>}

      {data.items.length === 0 ? (
        <EmptyState
          icon={<BellOff />}
          title={data.totalCount === 0 ? "Henüz bildirim yok" : "Bu filtrede bildirim yok"}
          description={
            data.totalCount === 0
              ? "Hatırlatma, dönem, sonuç ve yetki bildirimlerin burada görünür."
              : "Başka bir filtre seçebilirsin."
          }
        />
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border-default)] rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-1.5">
          {data.items.map((item) => (
            <li key={item.id}>
              <NotificationRow item={item} now={now} onOpen={handleOpen} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
