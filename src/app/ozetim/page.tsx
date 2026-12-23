import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { getNotificationsPageData } from "@/features/notifications/data";
import { ParticipantNotificationList } from "@/features/notifications/participant-notification-list";
import { pickRecentNews } from "@/features/notifications/participant-notifications";
import { buildFormsSummary, pickComment } from "@/features/participant-overview/overview";
import { OverviewView } from "@/features/participant-overview/overview-view";
import { getMyPeriodResultsData } from "@/features/results/my-results-data";
import { sprintChoiceLabel } from "@/features/results/my-results-tabs";
import { getMyScoreTrendData } from "@/features/results/my-score-trend-data";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Genel bakış",
};

const NEWS_LIMIT = 2;

export default function ParticipantOverviewPage() {
  return (
    // Oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir.
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yükleniyor…
        </p>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}

async function OverviewContent() {
  await connection();
  const auth = await requireRole(["katilimci"], { audit: { resource: "participant_overview" } });
  if (!auth.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{auth.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  const [evaluations, trend, notifications] = await Promise.all([
    getAssignedEvaluations(),
    getMyScoreTrendData(),
    getNotificationsPageData("all"),
  ]);
  const latestPeriodId = trend.ok ? trend.data.latestPeriodId : null;
  const latest = latestPeriodId ? await getMyPeriodResultsData(latestPeriodId) : null;

  const now = new Date();
  // Efe (23 Ara): the news titles without the program name ("360° Değerlendirme · "), which made them long.
  const news = notifications.ok
    ? pickRecentNews(notifications.data.items, NEWS_LIMIT, {
        evaluations: evaluations.ok ? evaluations.data.items : [],
        scores: trend.ok ? trend.data.points : [],
        now,
      }).map((group) => ({ ...group, head: { ...group.head, title: sprintChoiceLabel(group.head.title) } }))
    : [];

  return (
    <OverviewView
      forms={
        evaluations.ok
          ? { ok: true, data: buildFormsSummary(evaluations.data.items, now.getTime()) }
          : { ok: false, message: evaluations.message }
      }
      trend={trend.ok ? { ok: true, data: trend.data.points } : { ok: false, message: trend.message }}
      comment={latest?.ok ? pickComment(latest.data) : null}
      news={
        !notifications.ok ? (
          <StatusMessage variant="error">{notifications.message}</StatusMessage>
        ) : news.length > 0 ? (
          <ParticipantNotificationList groups={news} nowIso={now.toISOString()} compact />
        ) : null
      }
    />
  );
}
