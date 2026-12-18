// In-app notifications shown on the user's evaluations page (US 3.4.5 AC1, US 8.1.1 AC2).

import Link from "next/link";
import { Bell, Clock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { formatEvaluationDeadline } from "./assigned-evaluations";
import type { ReminderNotificationItem } from "./reminder-notifications";

const SMALL_TOUCH_TARGET =
  "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2";

export function ReminderNotificationsBanner({
  notifications,
}: {
  notifications: readonly ReminderNotificationItem[];
}) {
  if (notifications.length === 0) return null;

  return (
    <Card aria-labelledby="reminder-notifications-heading">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-[var(--status-warning-fg)]" aria-hidden="true" />
          <CardTitle as="h2" id="reminder-notifications-heading">
            Bildirimler
          </CardTitle>
        </div>
        <Badge variant="warning">{notifications.length}</Badge>
      </CardHeader>
      <CardContent>
        <ul className="space-y-4">
          {notifications.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-4 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
                  {item.kind === "period_started" && item.emoji && (
                    <span aria-hidden="true">{item.emoji}</span>
                  )}
                  {item.kind === "reminder" && (
                    <Clock
                      className="size-4 shrink-0 text-[var(--status-warning-fg)]"
                      aria-hidden="true"
                    />
                  )}
                  <span>{item.title}</span>
                </div>
                <time
                  dateTime={item.createdAt}
                  className="text-xs tabular-nums text-[var(--text-secondary)]"
                >
                  {formatEvaluationDeadline(item.createdAt)}
                </time>
              </div>
              <p className="max-w-[65ch] text-base text-[var(--text-primary)]">
                {item.message}
              </p>
              {item.deadlineText && (
                <p className="text-sm tabular-nums text-[var(--text-secondary)]">
                  {item.deadlineText}
                </p>
              )}
              <div className="pt-1">
                <Link
                  href={item.href}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "sm",
                    className: SMALL_TOUCH_TARGET,
                  })}
                >
                  {item.actionLabel}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
