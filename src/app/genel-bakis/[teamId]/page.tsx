import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { ClosePeriodButton } from "@/features/period/close-period-button";
import { ExtendPeriodButton } from "@/features/period/extend-period-button";
import { periodNames } from "@/features/period/period-list";
import { getPeriodList } from "@/features/period/period-list-data";
import { getOverallCompletion } from "@/features/results/get-overall-completion";
import { SendBulkReminderButton } from "@/features/results/send-bulk-reminder-button";
import { findTeamDetail, parseTeamDetailTab } from "@/features/results/team-detail";
import { TeamDetailView } from "@/features/results/team-detail-view";

export const metadata: Metadata = {
  title: "Ekip detayı",
};

type TeamDetailPageProps = {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ donem?: string | string[]; sekme?: string | string[] }>;
};

export default function TeamDetailPage({ params, searchParams }: TeamDetailPageProps) {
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
        <TeamDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TeamDetailContent({ params, searchParams }: TeamDetailPageProps) {
  const [{ teamId }, query] = await Promise.all([params, searchParams]);
  const requestedPeriodId = Array.isArray(query.donem) ? query.donem[0] : query.donem;

  // Same program-team-only loader as /genel-bakis and /ilerleme (role check + audit inside).
  const result = await getOverallCompletion(requestedPeriodId);
  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  const detail = findTeamDetail(result.data, teamId);
  if (!detail) notFound();

  // Extend/close need the period's first end, source and the update permission: read from the
  // period list (periods:read + periods:update checks inside). Without it the buttons are left out.
  const periodList = await getPeriodList({});
  const periodItem = periodList.ok
    ? periodList.data.periods.find((item) => item.id === detail.period.id)
    : undefined;
  const isActive = detail.period.status === "active";
  const names = periodItem ? periodNames(periodItem) : null;

  const actions = isActive ? (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <SendBulkReminderButton
          periodId={detail.period.id}
          label="Eksiklere hatırlat"
          ariaLabel="Eksiklere hatırlat: dönemde bekleyen görevi olan herkese (tüm ekipler)"
        />
        {periodItem && names && periodList.ok && periodList.data.canUpdatePeriods && periodItem.status === "active" && (
          <ExtendPeriodButton
            periodId={periodItem.id}
            periodName={names.nominative}
            periodNameGenitive={names.genitive}
            currentEndsAt={periodItem.endsAt}
            originalEndsAt={periodItem.originalEndsAt}
          />
        )}
        {periodItem && names && periodList.ok && periodList.data.canClosePeriods && (
          <ClosePeriodButton
            periodId={periodItem.id}
            periodNameAccusative={names.accusative}
            isClosable={periodItem.status === "active"}
            source={periodItem.source}
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground">Bu işlemler tüm dönem için geçerlidir (bütün ekipler).</p>
    </>
  ) : null;

  return (
    <TeamDetailView
      detail={detail}
      initialTab={parseTeamDetailTab(query.sekme)}
      daysLeft={result.data.activity?.daysLeft ?? null}
      originalEndsAt={periodItem?.originalEndsAt}
      actions={actions}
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
