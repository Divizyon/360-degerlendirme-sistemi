import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getCompetencyTrendData } from "@/features/results/competency-trend-data";
import { CompetencyTrendView } from "@/features/results/competency-trend-view";

export const metadata: Metadata = {
  title: "Dönemsel Yetkinlik Gelişimi",
};

type CompetencyTrendPageProps = {
  searchParams: Promise<{
    katilimci?: string | string[];
    yetkinlik?: string | string[];
  }>;
};

export default function CompetencyTrendPage({
  searchParams,
}: CompetencyTrendPageProps) {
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
        <CompetencyTrendContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CompetencyTrendContent({
  searchParams,
}: CompetencyTrendPageProps) {
  const params = await searchParams;
  const participantId = Array.isArray(params.katilimci)
    ? params.katilimci[0]
    : params.katilimci;
  const competencyId = Array.isArray(params.yetkinlik)
    ? params.yetkinlik[0]
    : params.yetkinlik;

  const result = await getCompetencyTrendData({
    participantId,
    competencyId,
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

  return <CompetencyTrendView data={result.data} />;
}
