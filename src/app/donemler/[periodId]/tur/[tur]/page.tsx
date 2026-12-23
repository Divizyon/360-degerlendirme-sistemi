import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "@/components/ui-kit/back-link";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { redirectDirector } from "@/features/period/director-gate";
import { parseTypeDirection, TYPE_DIRECTION_PARAM } from "@/features/period/evaluation-type-page";
import { getEvaluationTypePageData } from "@/features/period/evaluation-type-page-data";
import { EvaluationTypePageView } from "@/features/period/evaluation-type-page-view";
import { parseEvaluationTypeKey } from "@/features/period/evaluation-types";
import { PERIOD_LIST_PATH } from "@/features/period/period-list-filters";

export const metadata: Metadata = {
  title: "Değerlendirme Türü",
};

type PageProps = {
  params: Promise<{ periodId: string; tur: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function EvaluationTypePage({ params, searchParams }: PageProps) {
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
        <EvaluationTypeContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EvaluationTypeContent({ params, searchParams }: PageProps) {
  await redirectDirector();
  const [{ periodId, tur }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const typeKey = parseEvaluationTypeKey(tur);
  if (typeKey === null) notFound();

  const result = await getEvaluationTypePageData(periodId, typeKey);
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

  return (
    <EvaluationTypePageView
      {...result.data}
      typeKey={typeKey}
      direction={parseTypeDirection(resolvedSearchParams[TYPE_DIRECTION_PARAM])}
    />
  );
}
