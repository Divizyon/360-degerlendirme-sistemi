import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PeriodAssignmentList } from "@/features/period/period-assignment-list";
import { getPeriodAssignmentsData } from "@/features/period/period-assignments-data";
import { PERIOD_LIST_PATH } from "@/features/period/period-list-filters";

export const metadata: Metadata = {
  title: "Dönem atamaları",
};

export default function PeriodAssignmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ periodId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
        <PeriodAssignmentsContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeriodAssignmentsContent({
  params,
  searchParams,
}: {
  params: Promise<{ periodId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ periodId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  // Prototype relations (progress survey, lead, technical lead) have no form
  // and no actions here; this page keeps showing the six database relations.
  const result = await getPeriodAssignmentsData(
    periodId,
    resolvedSearchParams.iliski,
    { includePrototypeRelations: false },
  );

  if (!result.ok) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
          <Link
            href={PERIOD_LIST_PATH}
            className="w-fit text-sm font-medium underline"
          >
            Dönemlere dön
          </Link>
        </CardContent>
      </Card>
    );
  }

  return <PeriodAssignmentList {...result.data} />;
}
