import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import {
  parseFeedbackHubTab,
  parseGivenFeedbackParams,
  type GivenFeedbackSearchParams,
} from "@/features/feedback-hub/given-feedback";
import { getGivenFeedbackData } from "@/features/feedback-hub/given-feedback-data";
import { GivenFeedbackView } from "@/features/feedback-hub/given-feedback-view";
import {
  parseReceivedEvaluationsParams,
  type ReceivedEvaluationsSearchParams,
} from "@/features/feedback-hub/received-evaluations";
import { getReceivedEvaluationsData } from "@/features/feedback-hub/received-evaluations-data";
import { ReceivedEvaluationsView } from "@/features/feedback-hub/received-evaluations-view";
import {
  SEGMENTED_RAIL_CLASS,
  segmentedButtonClass,
} from "@/lib/ui-kit/segmented";

export const metadata: Metadata = {
  title: "Geri bildirimler",
};

type FeedbackHubPageProps = {
  searchParams: Promise<GivenFeedbackSearchParams & ReceivedEvaluationsSearchParams>;
};

export default function FeedbackHubPage({ searchParams }: FeedbackHubPageProps) {
  return (
    <div className="w-full space-y-6">
      {/* Per-request session and database queries stream inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <FeedbackHubContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function FeedbackHubContent({ searchParams }: FeedbackHubPageProps) {
  const rawParams = await searchParams;
  const activeTab = parseFeedbackHubTab(rawParams.gorunum);

  const header = (
    <div className="space-y-4">
      <PageHeader
        title="Geri bildirimler"
        titleId="feedback-hub-heading"
        description="Başkalarına yaptığınız değerlendirmeler ve hakkınızda yayımlanan sonuçlar."
      />

      <nav aria-label="Geri bildirim görünümü" className={SEGMENTED_RAIL_CLASS}>
        <Link
          href="/geri-bildirimler"
          scroll={false}
          aria-current={activeTab === "geri-bildirimlerim" ? "page" : undefined}
          className={segmentedButtonClass(activeTab === "geri-bildirimlerim")}
        >
          Geri bildirimlerim
        </Link>
        <Link
          href="/geri-bildirimler?gorunum=degerlendirmelerim"
          scroll={false}
          aria-current={activeTab === "degerlendirmelerim" ? "page" : undefined}
          className={segmentedButtonClass(activeTab === "degerlendirmelerim")}
        >
          Değerlendirmelerim
        </Link>
      </nav>
    </div>
  );

  if (activeTab === "degerlendirmelerim") {
    const receivedParams = parseReceivedEvaluationsParams(rawParams);
    const result = await getReceivedEvaluationsData(receivedParams);

    if (!result.ok) {
      return (
        <section className="space-y-6" aria-labelledby="feedback-hub-heading">
          {header}
          <MessageCard>
            <StatusMessage variant="error">{result.message}</StatusMessage>
          </MessageCard>
        </section>
      );
    }

    return (
      <section className="space-y-6" aria-labelledby="feedback-hub-heading">
        {header}
        <ReceivedEvaluationsView data={result.data} />
      </section>
    );
  }

  const givenParams = parseGivenFeedbackParams(rawParams);
  const result = await getGivenFeedbackData(givenParams);

  if (!result.ok) {
    return (
      <section className="space-y-6" aria-labelledby="feedback-hub-heading">
        {header}
        <MessageCard>
          <StatusMessage variant="error">{result.message}</StatusMessage>
        </MessageCard>
      </section>
    );
  }

  return (
    <section className="space-y-6" aria-labelledby="feedback-hub-heading">
      {header}
      <GivenFeedbackView data={result.data} />
    </section>
  );
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
