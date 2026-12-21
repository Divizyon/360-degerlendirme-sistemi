import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { parsePeriodDetailTab, PERIOD_DETAIL_TAB_PARAM } from "@/features/period/period-detail";
import { inventoryScopeCount } from "@/features/period/inventory-period";
import { getInventoryPeriodExtras } from "@/features/period/inventory-period-data";
import { InventoryPeriodView } from "@/features/period/inventory-period-view";
import { getPeriodDetailData, type PeriodDetailData } from "@/features/period/period-detail-data";
import { PeriodDetailView } from "@/features/period/period-detail-view";
import { PERIOD_LIST_PATH } from "@/features/period/period-list-filters";
import { isInventorySource } from "@/features/period/schemas";
import { getQuestionPageData } from "@/features/period-question/data";
import { SendBulkReminderButton } from "@/features/results/send-bulk-reminder-button";
import { UnpublishResultsButton } from "@/features/results/unpublish-results-button";

export const metadata: Metadata = {
  title: "Dönemi yönet",
};

type PageProps = {
  params: Promise<{ periodId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function PeriodDetailPage({ params, searchParams }: PageProps) {
  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      {/* Params, search params, session and database are read per request, so
          with cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <PeriodDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeriodDetailContent({ params, searchParams }: PageProps) {
  const [{ periodId }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const tab = parsePeriodDetailTab(resolvedSearchParams[PERIOD_DETAIL_TAB_PARAM]);
  // The period loader checks session, role and the period id first.
  const result = await getPeriodDetailData(periodId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">{result.message}</StatusMessage>
          <Link href={PERIOD_LIST_PATH} className="w-fit text-sm font-medium underline">
            Dönemlere dön
          </Link>
        </CardContent>
      </Card>
    );
  }

  // Program-wide inventory (039): its own page, like the user's picture.
  if (isInventorySource(result.data.period.source)) {
    return <InventoryPeriodContent data={result.data} />;
  }

  // Only the "Formlar" tab shows the question count; its loader checks its own permission.
  const questions = tab === "formlar" ? await getQuestionPageData(periodId) : null;

  return (
    <PeriodDetailView
      {...result.data}
      tab={tab}
      questionCount={questions?.ok ? questions.data.questions.length : null}
      // US 8.2.1: the bulk reminder is only for an open period; its action checks the role.
      reminderButton={
        result.data.period.status === "active" ? (
          <SendBulkReminderButton
            periodId={result.data.period.id}
            // Prototype wording on this page; the action is the same bulk reminder.
            label="Eksiklere hatırlat"
            trigger={{ icon: <Bell aria-hidden="true" />, variant: "outline", size: "sm" }}
          />
        ) : null
      }
    />
  );
}

async function InventoryPeriodContent({ data }: { data: PeriodDetailData }) {
  const { period, assignments, canUpdatePeriods } = data;
  if (!isInventorySource(period.source)) return null;

  const ownRows = assignments.map((row) => ({
    status: row.status,
    raterType: row.raterType,
    raterId: row.raterId,
    rateeId: row.rateeId,
  }));
  // Read only after getPeriodDetailData passed (session, role, period checks).
  const extras = await getInventoryPeriodExtras(period.iteration?.id ?? null, {
    needsSquadParticipants: ownRows.length === 0,
  });
  if (!extras.ok) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">{extras.message}</StatusMessage>
          <Link href={PERIOD_LIST_PATH} className="w-fit text-sm font-medium underline">
            Dönemlere dön
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <InventoryPeriodView
      period={{ ...period, source: period.source }}
      participantCount={inventoryScopeCount(ownRows, extras.data.squadPeriodRows)}
      hasQuestionSet={extras.data.hasQuestionSet}
      canUpdatePeriods={canUpdatePeriods}
      unpublishButton={
        // Same rule as the inventory results page: published and periods:update; the action checks again.
        <UnpublishResultsButton
          periodId={period.id}
          canUnpublish={canUpdatePeriods && period.status === "published"}
        />
      }
    />
  );
}
