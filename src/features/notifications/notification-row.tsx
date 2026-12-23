// Bildirim satırı: zil paneli ve Bildirimler sayfası ortak görünümü (plan §1.3: ikon, başlık, dönem, zaman, okunmamış nokta).
import { Bell, CalendarDays, ChartColumn, KeyRound, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { sprintChoiceLabel } from "@/features/results/program-name";
import { cn } from "@/lib/utils";

import { relativeTimeLabel, type NotificationCategory, type NotificationItem } from "./notifications";

const ICON_BY_CATEGORY: Record<NotificationCategory, LucideIcon> = {
  reminder: Bell,
  period: CalendarDays,
  results: ChartColumn,
  access: KeyRound,
};

type NotificationRowProps = {
  item: NotificationItem;
  /** Göreli zaman için "şimdi" (sunucu ve tarayıcı aynı metni üretsin diye dışarıdan verilir). */
  now: Date;
  compact?: boolean;
  /** Satıra tıklanınca (okunmamışsa okundu yapmak için). */
  onOpen?: (item: NotificationItem) => void;
};

export function NotificationRow({ item, now, compact = false, onOpen }: NotificationRowProps) {
  const Icon = item.category ? ICON_BY_CATEGORY[item.category] : Bell;
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center justify-center rounded-[var(--radius-button)]",
          compact ? "size-8" : "size-10",
          item.unread
            ? "bg-[var(--accent-subtle)] text-[var(--accent-text)]"
            : "bg-[var(--bg-muted)] text-[var(--text-secondary)]",
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-sm text-[var(--text-primary)]",
            item.unread ? "font-semibold" : "font-medium",
            compact && "truncate",
          )}
        >
          {/* UI/UX review (23 Ara): no "360° Değerlendirme · " prefix; display only. */}
          {sprintChoiceLabel(item.title)}
        </span>
        {item.detail && (
          <span className={cn("block text-xs text-[var(--text-secondary)]", compact && "truncate")}>{item.detail}</span>
        )}
        <span className="block text-xs text-[var(--text-secondary)] tabular-nums">
          {relativeTimeLabel(item.createdAt, now)}
        </span>
      </span>
      {item.unread && (
        <span className="mt-1.5 flex shrink-0 items-center">
          <span aria-hidden="true" className="size-2 rounded-full bg-[var(--accent-default)]" />
          <span className="sr-only">Okunmadı</span>
        </span>
      )}
    </>
  );

  const className = cn(
    "flex w-full items-start gap-3 rounded-[var(--radius-button)] text-left transition-colors",
    compact ? "px-2 py-2" : "px-3 py-3",
    item.href &&
      "hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
  );

  if (item.href) {
    return (
      <Link href={item.href} onClick={() => onOpen?.(item)} className={className}>
        {content}
      </Link>
    );
  }
  if (onOpen && item.unread) {
    return (
      <button type="button" onClick={() => onOpen(item)} className={className}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}
