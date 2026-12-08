import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { getBaselineComparisonData } from "@/features/results/baseline-comparison-data";
import { BaselineComparisonView } from "@/features/results/baseline-comparison-view";

export const metadata: Metadata = {
  title: "Başlangıç ve Güncel Sonuç Karşılaştırması",
};

type BaselineComparisonPageProps = {
  searchParams: Promise<{
    katilimci?: string | string[];
    donem?: string | string[];
  }>;
};

export default function BaselineComparisonPage({
  searchParams,
}: BaselineComparisonPageProps) {
  return (
    <div className="mx-auto w-full max-w-4xl">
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
        <BaselineComparisonContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BaselineComparisonContent({
  searchParams,
}: BaselineComparisonPageProps) {
  const params = await searchParams;
  const participantId = Array.isArray(params.katilimci)
    ? params.katilimci[0]
    : params.katilimci;
  const currentPeriodId = Array.isArray(params.donem)
    ? params.donem[0]
    : params.donem;

  const result = await getBaselineComparisonData({
    participantId,
    currentPeriodId,
  });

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

  return <BaselineComparisonView data={result.data} />;
}
