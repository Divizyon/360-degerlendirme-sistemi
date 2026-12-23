import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "@/components/ui-kit/back-link";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { parsePeriodListFilters, PERIOD_LIST_PATH } from "@/features/period/period-list-filters";
import { parseSprintId } from "@/features/period/sprint-page";
import { getSprintPageData } from "@/features/period/sprint-page-data";
import { SprintPageView } from "@/features/period/sprint-page-view";

export const metadata: Metadata = {
  title: "Sprint değerlendirmeleri",
};

type PageProps = {
  params: Promise<{ sprintId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function SprintPage({ params, searchParams }: PageProps) {
  return (
    // Efe (23 Ara): the content's full width, like the overview (no 1024px cap leaving the right empty).
    <div className="flex w-full flex-col gap-6">
      {/* Params, search params, session and database are read per request, so
          with cacheComponents the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <SprintContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SprintContent({ params, searchParams }: PageProps) {
  await redirectDirector();
  const [{ sprintId: rawSprintId }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const sprintId = parseSprintId(rawSprintId);
  if (sprintId === null) notFound();

  // `?donem=` (from the summary table's "Detay") names the sprint's program period.
  const { iterationId } = parsePeriodListFilters(resolvedSearchParams);
  const result = await getSprintPageData(sprintId, iterationId);

  if (!result.ok) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">{result.message}</StatusMessage>
          <BackLink href={PERIOD_LIST_PATH}>Dönemlere dön</BackLink>
        </CardContent>
      </Card>
    );
  }
  if (result.data === null) notFound();

  return <SprintPageView {...result.data} />;
}
