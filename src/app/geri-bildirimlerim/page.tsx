import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { getMyFeedbackPageData } from "@/features/my-feedback/data";
import { parsePeriodParam } from "@/features/my-feedback/load-my-feedback";
import { MyFeedbackView, PERIOD_PARAM } from "@/features/my-feedback/my-feedback-view";

export const metadata: Metadata = {
  title: "Geri Bildirimlerim",
};

export default function MyFeedbackPage({ searchParams }: PageProps<"/geri-bildirimlerim">) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <h1 className="text-xl font-semibold">Geri Bildirimlerim</h1>
      {/* URL, oturum ve veritabanı her istekte okunur; cacheComponents açıkken içerik Suspense arkasında gelir. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <MyFeedbackContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyFeedbackContent({
  searchParams,
}: {
  searchParams: PageProps<"/geri-bildirimlerim">["searchParams"];
}) {
  const params = await searchParams;
  const result = await getMyFeedbackPageData(parsePeriodParam(params[PERIOD_PARAM]));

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

  return <MyFeedbackView data={result.data} />;
}
