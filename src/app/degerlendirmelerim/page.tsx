import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { AssignedEvaluationsList } from "@/features/evaluation/assigned-evaluations-list";
import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { getMyReminderNotifications } from "@/features/evaluation/get-my-notifications";
import { ReminderNotificationsBanner } from "@/features/evaluation/notifications-banner";

export const metadata: Metadata = {
  title: "Değerlendirme Görevlerim",
};

export default function AssignedEvaluationsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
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
        <AssignedEvaluationsContent />
      </Suspense>
    </div>
  );
}

async function AssignedEvaluationsContent() {
  const [result, notificationsResult] = await Promise.all([
    getAssignedEvaluations(),
    getMyReminderNotifications(),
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
    <div className="space-y-6">
      {notificationsResult.ok && (
        <ReminderNotificationsBanner notifications={notificationsResult.data} />
      )}
      <AssignedEvaluationsList summary={result.data} serverNow={serverNow} />
    </div>
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
