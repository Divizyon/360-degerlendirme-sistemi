import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { AssignedEvaluationsList } from "@/features/evaluation/assigned-evaluations-list";
import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { getMyReminderNotifications } from "@/features/evaluation/get-my-notifications";
import { ReminderNotificationsBanner } from "@/features/evaluation/notifications-banner";
import { PAST_PERIOD_PARAM } from "@/features/evaluation/past-periods";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Değerlendirme Görevlerim",
};

export default function AssignedEvaluationsPage({ searchParams }: PageProps<"/degerlendirmelerim">) {
  return (
    <div className="w-full">
      {/* Per-request data (session + database) streams inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <AssignedEvaluationsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AssignedEvaluationsContent({
  searchParams,
}: Pick<PageProps<"/degerlendirmelerim">, "searchParams">) {
  // getCurrentRole saati okur; cacheComponents altında önce gerçek isteği bekle.
  await connection();
  const params = await searchParams;
  const [result, notificationsResult, role] = await Promise.all([
    getAssignedEvaluations(),
    getMyReminderNotifications(),
    // Rol yalnız açıklama metnini seçer (prototip PAGES.kdeg / PAGES.mdeg); erişimi veri okuyucusu denetler.
    getCurrentRole(),
  ]);

  // Read after the data: getAssignedEvaluations awaited connection(), so this is request time.
  // The list measures remaining time from this server clock, not the device's (US 4.1.2 AC2).
  const serverNow = new Date().toISOString();

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">
          {result.message}
        </StatusMessage>
      </MessageCard>
    );
  }

  return (
    <AssignedEvaluationsList
      summary={result.data}
      serverNow={serverNow}
      pastPeriodParam={params[PAST_PERIOD_PARAM] ?? null}
      audience={role.status === "ok" && role.role === "mentor" ? "mentor" : "participant"}
      banner={
        notificationsResult.ok ? (
          <ReminderNotificationsBanner notifications={notificationsResult.data} />
        ) : null
      }
    />
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
