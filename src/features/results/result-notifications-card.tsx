// "Sonuçlarım" ekranındaki yayın bildirimleri (CU-z8r3fedfq7). En yeni bildirim üstte ince şeritte, önceki
// bildirimler sayfanın altında gösterilir. Her bildirim dönemin sonuç sayfasına gider.
import { Bell, ChevronRight } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { formatEvaluationDeadline } from "@/features/evaluation/assigned-evaluations";

import type { ResultNotificationItem } from "./result-notifications";

export function LatestResultNotification({ notification }: { notification: ResultNotificationItem }) {
  return (
    <section
      aria-label="Son bildirim"
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border-l-[3px] border-[var(--accent-default)] bg-[var(--accent-subtle)] p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 gap-3">
        <Bell className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-semibold">{notification.title}</p>
          <p className="flex flex-wrap gap-x-3 text-sm">
            <span>{notification.description}</span>
            <time dateTime={notification.createdAt} className="tabular-nums">
              {formatEvaluationDeadline(notification.createdAt)}
            </time>
          </p>
        </div>
      </div>
      <Link href={`/sonuclarim/${notification.periodId}`} className={buttonVariants({ className: "shrink-0" })}>
        Sonuçları gör
      </Link>
    </section>
  );
}

export function OlderResultNotifications({ notifications }: { notifications: readonly ResultNotificationItem[] }) {
  return (
    <section aria-labelledby="older-notifications-heading" className="flex flex-col gap-2">
      <h2 id="older-notifications-heading" className="text-h2">
        Önceki bildirimler
      </h2>
      <ul className="divide-y divide-[var(--border-default)] border-y border-[var(--border-default)]">
        {notifications.map((item) => (
          <li key={item.id}>
            <Link
              href={`/sonuclarim/${item.periodId}`}
              className="flex min-h-16 items-center justify-between gap-3 px-2 py-3 outline-none hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
            >
              <span className="flex min-w-0 flex-col">
                <span>{item.title}</span>
                <time dateTime={item.createdAt} className="text-sm text-[var(--text-secondary)] tabular-nums">
                  {formatEvaluationDeadline(item.createdAt)}
                </time>
              </span>
              <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
