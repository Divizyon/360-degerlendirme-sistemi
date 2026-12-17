// "Sonuçlarım" ekranındaki yayın bildirimleri (CU-z8r3fedfq7). En yeni bildirim üstte turuncu blokta, eskiler
// yan kartta gösterilir. Her bildirim dönemin sonuç sayfasına gider.
import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatEvaluationDeadline } from "@/features/evaluation/assigned-evaluations";

import type { ResultNotificationItem } from "./result-notifications";

export function LatestResultNotification({ notification }: { notification: ResultNotificationItem }) {
  return (
    // Turuncu zeminde turuncu odak halkası görünmez; halka koyu renktedir.
    <Link
      href={`/sonuclarim/${notification.periodId}`}
      className="flex flex-col gap-4 rounded-[var(--radius-card)] bg-[var(--accent-default)] p-5 text-[var(--text-on-accent)] transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--accent-default)_92%,black)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-primary)] sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-heading text-h3 font-semibold">{notification.title}</span>
        <span className="flex flex-wrap gap-x-3 text-sm">
          <span>{notification.description}</span>
          <time dateTime={notification.createdAt}>{formatEvaluationDeadline(notification.createdAt)}</time>
        </span>
      </span>
      <span className="inline-flex h-[var(--button-height)] shrink-0 items-center justify-center gap-2 rounded-[var(--radius-button)] bg-[var(--bg-inverse)] px-5 font-semibold text-[var(--text-on-inverse)]">
        Detayları gör
        <ArrowRight className="size-4 text-[var(--accent-on-inverse)]" aria-hidden="true" />
      </span>
    </Link>
  );
}

export function OlderResultNotifications({ notifications }: { notifications: readonly ResultNotificationItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Önceki bildirimler</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-[var(--border-default)]">
          {notifications.map((item) => (
            <li key={item.id}>
              <Link
                href={`/sonuclarim/${item.periodId}`}
                className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-button)] py-3 outline-none hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span>{item.title}</span>
                  <time dateTime={item.createdAt} className="text-sm text-[var(--text-secondary)]">
                    {formatEvaluationDeadline(item.createdAt)}
                  </time>
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
