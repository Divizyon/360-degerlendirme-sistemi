"use client";

import { NotificationRow } from "@/features/notifications/notification-row";
import type { NotificationItem } from "@/features/notifications/notifications";

/**
 * The mentor's latest notifications on Genel bakış. NotificationRow puts an onClick on its link, so it can only
 * be drawn on the client (a server page passing it crashed with "Event handlers cannot be passed to Client
 * Component props"). The time comes from the server as text, so both sides show the same "x saat önce".
 */
export function MentorNewsList({
  items,
  nowIso,
}: {
  items: readonly NotificationItem[];
  nowIso: string;
}) {
  const now = new Date(nowIso);
  return (
    <ul className="flex flex-col divide-y divide-[var(--border-default)]">
      {items.map((item) => (
        <li key={item.id}>
          <NotificationRow item={item} now={now} compact />
        </li>
      ))}
    </ul>
  );
}
