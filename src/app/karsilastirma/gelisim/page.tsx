import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { GrowthComparisonView } from "@/features/growth-comparison/comparison-view";
import { getGrowthPageData } from "@/features/growth-comparison/data";
import { GrowthHomeView } from "@/features/growth-comparison/growth-home-view";
import type { GrowthSearchParams } from "@/features/growth-comparison/selection";

export const metadata: Metadata = {
  title: "Gelişim Karşılaştırması",
};

type GrowthComparisonPageProps = { searchParams: Promise<GrowthSearchParams> };

export default function GrowthComparisonPage({ searchParams }: GrowthComparisonPageProps) {
  return (
    <div className="w-full">
      {/* Per-request session and database queries stream inside Suspense under cacheComponents. */}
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
        <GrowthComparisonContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function GrowthComparisonContent({ searchParams }: GrowthComparisonPageProps) {
  const result = await getGrowthPageData(await searchParams);

  if (!result.ok) {
    return (
      <Card>
        <CardContent>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </CardContent>
      </Card>
    );
  }

  return result.data.view === "home" ? (
    <GrowthHomeView home={result.data.home} />
  ) : (
    <GrowthComparisonView
      kind={result.data.kind}
      options={result.data.options}
      comparison={result.data.comparison}
    />
  );
}
