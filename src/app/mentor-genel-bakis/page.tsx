import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { getInventoryProgressPageData } from "@/features/mentor-inventory-progress/data";
import {
  inventorySummary,
  nextForms,
  teamSnapshot,
  trendPeriodIds,
  type TeamSnapshot,
} from "@/features/mentor-overview/mentor-overview";
import {
  MentorOverviewView,
  PERIOD_PARAM,
  type MentorTeamOverview,
} from "@/features/mentor-overview/mentor-overview-view";
import { MentorNewsList } from "@/features/mentor-overview/mentor-news-list";
import { getMentorTeamResultsPageData } from "@/features/mentor-team-results/data";
import { parsePeriodParam } from "@/features/mentor-team-results/load-mentor-team-results";
import { getNotificationsPageData } from "@/features/notifications/data";
import { buildFormsSummary } from "@/features/participant-overview/overview";
import type { ActionResult } from "@/lib/action-result";

export const metadata: Metadata = {
  title: "Genel bakış",
};

const NEWS_LIMIT = 6;

export default function MentorOverviewPage({
  searchParams,
}: PageProps<"/mentor-genel-bakis">) {
  return (
    // Oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir.
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yükleniyor…
        </p>
      }
    >
      <MentorOverviewContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MentorOverviewContent({
  searchParams,
}: {
  searchParams: PageProps<"/mentor-genel-bakis">["searchParams"];
}) {
  await connection();
  const params = await searchParams;
  // The team results reader checks the session and the mentor role (and logs a refusal), so only a mentor
  // gets the page. The other readers are the ones of the mentor's own pages (no new query).
  const teamResult = await getMentorTeamResultsPageData(
    parsePeriodParam(params[PERIOD_PARAM]),
  );
  if (!teamResult.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{teamResult.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  const [evaluations, inventory, notifications, team] = await Promise.all([
    getAssignedEvaluations(),
    getInventoryProgressPageData(null),
    getNotificationsPageData("all"),
    loadTeamOverview(teamResult.data),
  ]);

  const now = new Date();
  const items = notifications.ok
    ? notifications.data.items.slice(0, NEWS_LIMIT)
    : [];

  return (
    <MentorOverviewView
      forms={
        evaluations.ok
          ? {
              ok: true,
              data: buildFormsSummary(evaluations.data.items, now.getTime()),
            }
          : { ok: false, message: evaluations.message }
      }
      next={
        evaluations.ok
          ? { ok: true, data: nextForms(evaluations.data.items) }
          : { ok: false, message: evaluations.message }
      }
      team={team}
      inventory={
        inventory.ok
          ? {
              ok: true,
              data: inventorySummary(
                inventory.data.selected?.label ?? null,
                inventory.data.progress,
              ),
            }
          : { ok: false, message: inventory.message }
      }
      news={
        !notifications.ok ? (
          <StatusMessage variant="error">{notifications.message}</StatusMessage>
        ) : items.length > 0 ? (
          <MentorNewsList items={items} nowIso={now.toISOString()} />
        ) : null
      }
    />
  );
}

/** The selected period and the ones before it (for the trend), each through the same team results reader. */
async function loadTeamOverview(
  data: Extract<
    Awaited<ReturnType<typeof getMentorTeamResultsPageData>>,
    { ok: true }
  >["data"],
): Promise<ActionResult<MentorTeamOverview>> {
  const current = teamSnapshot(data);
  if (!current)
    return {
      ok: true,
      data: { periods: data.periods, current: null, previous: null, trend: [] },
    };
  const earlierIds = trendPeriodIds(data.periods, current.periodId).filter(
    (id) => id !== current.periodId,
  );
  const earlier = await Promise.all(
    earlierIds.map((id) => getMentorTeamResultsPageData(id)),
  );
  const snapshots = earlier.flatMap((result) => {
    const snapshot = result.ok ? teamSnapshot(result.data) : null;
    return snapshot ? [snapshot] : [];
  });
  const trend: TeamSnapshot[] = [...snapshots, current];
  return {
    ok: true,
    data: {
      periods: data.periods,
      current,
      previous: snapshots.at(-1) ?? null,
      trend,
    },
  };
}
