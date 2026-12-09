import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { getMyComparisonData } from "@/features/results/my-comparison-data";
import {
  FIRST_PERIOD_PARAM,
  MyComparisonView,
  SECOND_PERIOD_PARAM,
} from "@/features/results/my-comparison-view";

export const metadata: Metadata = {
  title: "Dönemleri karşılaştır",
};

type SearchParams = Record<string, string | string[] | undefined>;

export default function MyComparisonPage({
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
        <MyComparisonContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyComparisonContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  const result = await getMyComparisonData(query[FIRST_PERIOD_PARAM], query[SECOND_PERIOD_PARAM]);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <p role="alert" className="text-sm text-destructive">
            {result.message}
          </p>
        </CardContent>
      </Card>
    );
  }

  return <MyComparisonView data={result.data} />;
}
