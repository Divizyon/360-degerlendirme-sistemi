import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getMentorTeamResultsPageData } from "@/features/mentor-team-results/data";
import { parsePeriodParam } from "@/features/mentor-team-results/load-mentor-team-results";
import { MentorTeamResultsView, PERIOD_PARAM } from "@/features/mentor-team-results/mentor-team-results-view";

export const metadata: Metadata = {
  title: "Ekip sonuçları",
};

export default function MentorTeamResultsPage({ searchParams }: PageProps<"/ekip-sonuclarim">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <h1 className="text-xl font-semibold">Ekip sonuçları</h1>
      {/* URL, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <MentorTeamResultsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MentorTeamResultsContent({
  searchParams,
}: {
  searchParams: PageProps<"/ekip-sonuclarim">["searchParams"];
}) {
  const params = await searchParams;
  const result = await getMentorTeamResultsPageData(parsePeriodParam(params[PERIOD_PARAM]));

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

  return <MentorTeamResultsView data={result.data} />;
}
