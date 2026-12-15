import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getPeerComparisonData } from "@/features/results/peer-comparison-data";
import { PeerComparisonView } from "@/features/results/peer-comparison-view";

export const metadata: Metadata = {
  title: "Akran Değerlendirmeleri Karşılaştırması",
};

type PeerComparisonPageProps = {
  searchParams: Promise<{
    katilimci?: string | string[];
    donem1?: string | string[];
    donem2?: string | string[];
  }>;
};

export default function PeerComparisonPage({
  searchParams,
}: PeerComparisonPageProps) {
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
        <PeerComparisonContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeerComparisonContent({
  searchParams,
}: PeerComparisonPageProps) {
  const params = await searchParams;
  const participantId = Array.isArray(params.katilimci)
    ? params.katilimci[0]
    : params.katilimci;
  const firstPeriodId = Array.isArray(params.donem1)
    ? params.donem1[0]
    : params.donem1;
  const secondPeriodId = Array.isArray(params.donem2)
    ? params.donem2[0]
    : params.donem2;

  const result = await getPeerComparisonData({
    participantId,
    firstPeriodId,
    secondPeriodId,
  });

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

  return <PeerComparisonView data={result.data} />;
}
