import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getMyProgressData } from "@/features/results/my-progress-data";
import {
  MyProgressView,
  PROGRESS_PERIOD_PARAM,
  PROGRESS_RELATION_PARAM,
} from "@/features/results/my-progress-view";

export const metadata: Metadata = {
  title: "Yetkinlik gelişimim",
};

type SearchParams = Record<string, string | string[] | undefined>;

export default function MyProgressPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      {/* Query, session, and database queries run per request behind Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <Card>
            <CardContent>
              <p role="status" className="text-sm text-muted-foreground">
                Yükleniyor…
              </p>
            </CardContent>
          </Card>
        }
      >
        <MyProgressContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyProgressContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = await searchParams;
  const result = await getMyProgressData(
    query[PROGRESS_PERIOD_PARAM],
    query[PROGRESS_RELATION_PARAM],
  );

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">
            {result.message}
          </StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return <MyProgressView data={result.data} />;
}
