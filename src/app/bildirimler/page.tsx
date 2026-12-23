import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { getNotificationsPageData } from "@/features/notifications/data";
import { FILTER_PARAM, parseNotificationFilter } from "@/features/notifications/notifications";
import { NotificationsView } from "@/features/notifications/notifications-view";
import {
  buildNotificationGroups,
  toParticipantFilter,
  type ParticipantNotificationFilter,
} from "@/features/notifications/participant-notifications";
import { ParticipantNotificationsView } from "@/features/notifications/participant-notifications-view";
import { getMyScoreTrendData } from "@/features/results/my-score-trend-data";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Bildirimler",
};

export default function NotificationsPage({ searchParams }: PageProps<"/bildirimler">) {
  return (
    <div className="flex w-full max-w-4xl flex-col gap-6">
      {/* Adres, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <NotificationsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NotificationsContent({ searchParams }: Pick<PageProps<"/bildirimler">, "searchParams">) {
  // getCurrentRole saati okur; cacheComponents altında önce gerçek isteği bekle.
  await connection();
  const params = await searchParams;
  const filter = parseNotificationFilter(params[FILTER_PARAM]);
  // Rol yalnız görünümü seçer; erişimi veri okuyucusu denetler.
  const role = await getCurrentRole();
  if (role.status === "ok" && role.role === "katilimci") {
    return <ParticipantNotificationsContent filter={toParticipantFilter(filter)} />;
  }

  const result = await getNotificationsPageData(filter);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  // Göreli zaman ("2 saat önce") sunucu ve tarayıcıda aynı çıksın diye "şimdi" buradan verilir.
  return <NotificationsView data={result.data} nowIso={new Date().toISOString()} />;
}

async function ParticipantNotificationsContent({ filter }: { filter: ParticipantNotificationFilter }) {
  const [result, evaluations, trend] = await Promise.all([
    getNotificationsPageData(filter),
    getAssignedEvaluations(),
    getMyScoreTrendData(),
  ]);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  const now = new Date();
  // Görev ya da puan okunamazsa bildirimler yine görünür; yalnız o ayrıntı yazılmaz.
  const groups = buildNotificationGroups(result.data.items, {
    evaluations: evaluations.ok ? evaluations.data.items : [],
    scores: trend.ok ? trend.data.points : [],
    now,
  });
  return (
    <ParticipantNotificationsView
      filter={filter}
      groups={groups}
      totalCount={result.data.totalCount}
      unreadCount={result.data.unreadCount}
      nowIso={now.toISOString()}
    />
  );
}
