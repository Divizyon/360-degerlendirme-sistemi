"use client";

// Üst çubuktaki zil (plan §1.3): okunmamış sayı rozeti, son bildirimler paneli, "Tümünü okundu yap", "Tüm bildirimler".
// Gerçek zamanlı güncelleme yok (Realtime kullanılmaz): sayı açılışta, sayfa değişince ve panel açılınca çekilir.
import { Popover } from "@base-ui/react/popover";
import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";

import {
  getNotificationBellAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "./actions";
import type { BellData } from "./notification-service";
import { NotificationRow } from "./notification-row";
import { unreadBadgeLabel, type NotificationItem } from "./notifications";

type BellState = { data: BellData; now: Date } | { error: string } | null;

async function fetchBellState(): Promise<Exclude<BellState, null>> {
  try {
    const result = await getNotificationBellAction();
    return result.ok ? { data: result.data, now: new Date() } : { error: result.message };
  } catch {
    return { error: "Bildirimler yüklenemedi." };
  }
}

export function NotificationBell() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<BellState>(null);
  const [isPending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    setState(await fetchBellState());
  }, []);

  // Sayfa değişince sayı yeniden çekilir (Realtime yok).
  useEffect(() => {
    let cancelled = false;
    fetchBellState().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) void refresh();
  }

  function handleOpenItem(item: NotificationItem) {
    setOpen(false);
    if (!item.unread) return;
    startTransition(async () => {
      await markNotificationReadAction(item.id);
      await refresh();
      router.refresh();
    });
  }

  function handleMarkAll() {
    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      if (result.ok) {
        await refresh();
        router.refresh();
      }
    });
  }

  const data = state && "data" in state ? state.data : null;
  const badge = unreadBadgeLabel(data?.unreadCount ?? 0);
  const label = data && data.unreadCount > 0 ? `Bildirimler, ${data.unreadCount} okunmamış` : "Bildirimler";

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger
        aria-label={label}
        className="relative inline-flex size-11 sm:size-10 cursor-pointer items-center justify-center rounded-[var(--radius-button)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[popup-open]:bg-[var(--accent-subtle)]"
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        {badge && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 min-w-4 rounded-full bg-[var(--accent-default)] px-1 text-center text-[10px] leading-4 font-semibold text-[var(--text-on-accent)] tabular-nums"
          >
            {badge}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label="Bildirimler"
            className="flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-lg outline-none"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-3">
              <p className="text-sm font-semibold">
                Bildirimler
                {data && data.unreadCount > 0 && (
                  <span className="ml-1.5 font-normal text-[var(--text-secondary)] tabular-nums">
                    ({data.unreadCount} okunmamış)
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={handleMarkAll}
                disabled={isPending || !data || data.unreadCount === 0}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-button)] px-2 py-1 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Tümünü okundu yap
              </button>
            </div>
            <div className="max-h-[22rem] overflow-y-auto p-1.5">
              {state === null ? (
                <p role="status" className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">
                  Yükleniyor…
                </p>
              ) : "error" in state ? (
                <p role="alert" className="px-3 py-6 text-center text-sm text-[var(--status-error-fg)]">
                  {state.error}
                </p>
              ) : state.data.items.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">Henüz bildirim yok.</p>
              ) : (
                <ul className="flex flex-col">
                  {state.data.items.map((item) => (
                    <li key={item.id}>
                      <NotificationRow item={item} now={state.now} compact onOpen={handleOpenItem} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link
              href="/bildirimler"
              onClick={() => setOpen(false)}
              className="border-t border-[var(--border-default)] px-4 py-3 text-center text-sm font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-subtle)]"
            >
              Tüm bildirimler
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
