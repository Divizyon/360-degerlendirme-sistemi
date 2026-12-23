"use client";

// Katılımcının Bildirimler sayfası: dönemi birleşmiş satırlar, süzgeçler ve "Tümünü okundu yap".
// Süzgeç yalnız Tümü ve Okunmamış'tır: katılımcının bildirimi az, türünü simge ve başlık söyler. Diğer roller notifications-view.tsx'i görür.
import { BellOff, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { cn } from "@/lib/utils";

import { markAllNotificationsReadAction } from "./actions";
import {
  FILTER_PARAM,
  FILTER_PARAM_BY_KEY,
  NOTIFICATION_FILTERS,
  NOTIFICATION_MESSAGES as M,
} from "./notifications";
import { ParticipantNotificationList } from "./participant-notification-list";
import type { NotificationGroup, ParticipantNotificationFilter } from "./participant-notifications";

const FILTERS = NOTIFICATION_FILTERS.filter((filter) => filter.key === "all" || filter.key === "unread");

type ViewProps = {
  filter: ParticipantNotificationFilter;
  groups: readonly NotificationGroup[];
  totalCount: number;
  unreadCount: number;
  nowIso: string;
};

export function ParticipantNotificationsView({ filter, groups, totalCount, unreadCount, nowIso }: ViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);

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
        description="Değerlendirme, dönem ve sonuç bildirimlerin."
        actions={
          <Button type="button" variant="ghost" onClick={handleMarkAll} disabled={isPending || unreadCount === 0}>
            <CheckCheck aria-hidden="true" />
            Tümünü okundu yap
          </Button>
        }
      />

      <nav aria-label="Bildirim süzgeci">
        <div className={cn(SEGMENTED_RAIL_CLASS, "flex-wrap")}>
          {FILTERS.map(({ key, label }) => {
            const value = FILTER_PARAM_BY_KEY[key];
            return (
              <Link
                key={key}
                href={value ? `/bildirimler?${FILTER_PARAM}=${value}` : "/bildirimler"}
                scroll={false}
                aria-current={key === filter ? "page" : undefined}
                className={segmentedButtonClass(key === filter)}
              >
                {label}
                {key === "unread" && unreadCount > 0 ? <span className="tabular-nums">({unreadCount})</span> : null}
              </Link>
            );
          })}
        </div>
      </nav>

      {feedback ? <StatusMessage variant={feedback.kind}>{feedback.message}</StatusMessage> : null}

      {groups.length === 0 ? (
        <EmptyState
          icon={<BellOff />}
          title={totalCount === 0 ? "Henüz bildirim yok" : "Okunmamış bildirimin yok"}
          description={
            totalCount === 0 ? "Hatırlatma, dönem ve sonuç bildirimlerin burada görünür." : "Eskileri görmek için Tümü'nü seç."
          }
        />
      ) : (
        <Card className="py-1">
          <CardContent>
            <ParticipantNotificationList groups={groups} nowIso={nowIso} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
