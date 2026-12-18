import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getNotificationsPageData } from "@/features/notifications/data";
import { FILTER_PARAM, parseNotificationFilter } from "@/features/notifications/notifications";
import { NotificationsView } from "@/features/notifications/notifications-view";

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
  const params = await searchParams;
  const result = await getNotificationsPageData(parseNotificationFilter(params[FILTER_PARAM]));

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
