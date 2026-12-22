import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ALL_TEAMS_LABEL, buildFeedbackScope, type FeedbackScope } from "@/features/feedback-hub/feedback-scope";
import { getFeedbackScopePeriods } from "@/features/feedback-hub/feedback-scope-data";
import { FeedbackTopBar } from "@/features/feedback-hub/feedback-top-bar";
import {
  parseAllTeams,
  parseFeedbackHubTab,
  parseGivenFeedbackParams,
  TEAM_PARAM,
  type GivenFeedbackSearchParams,
} from "@/features/feedback-hub/given-feedback";
import { getGivenFeedbackData } from "@/features/feedback-hub/given-feedback-data";
import { GivenFeedbackView } from "@/features/feedback-hub/given-feedback-view";
import { mergeFeedback } from "@/features/feedback-hub/merge-feedback";
import { getMyFeedbackPageData } from "@/features/my-feedback/data";
import { previousPeriodId } from "@/features/my-feedback/feedback-deltas";
import { parsePeriodParam } from "@/features/my-feedback/load-my-feedback";
import {
  MyFeedbackView,
  PERIOD_PARAM,
  type PreviousFeedback,
} from "@/features/my-feedback/my-feedback-view";

export const metadata: Metadata = {
  title: "Geri bildirimler",
};

type FeedbackHubPageProps = {
  searchParams: Promise<GivenFeedbackSearchParams & { [PERIOD_PARAM]?: string | string[] }>;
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

  // Top bar: the view and its Dönem → Sprint → Ekip choice, above the page title.
  const renderHeader = (scope: FeedbackScope | null) => (
    <>
      <FeedbackTopBar current={activeTab} scope={scope} />
      <PageHeader
        title="Geri bildirimler"
        titleId="feedback-hub-heading"
        description="Hakkınızda yayımlanan geri bildirimler ve başkalarına yaptığınız değerlendirmeler."
      />
    </>
  );
  const loadScope = async (
    { periods, selectedPeriod }: { periods: readonly { id: string }[]; selectedPeriod: { id: string } | null },
    allTeams: boolean,
  ) =>
    selectedPeriod === null
      ? null
      : buildFeedbackScope(await getFeedbackScopePeriods(periods.map((period) => period.id)), selectedPeriod.id, allTeams);

  if (activeTab === "gelen") {
    const requestedId = parsePeriodParam(rawParams[PERIOD_PARAM]);
    const allTeams = parseAllTeams(rawParams[TEAM_PARAM], requestedId);
    const feedbackResult = await getMyFeedbackPageData(requestedId);
    if (!feedbackResult.ok) {
      return (
        <MessageCard>
          <StatusMessage variant="error">{feedbackResult.message}</StatusMessage>
        </MessageCard>
      );
    }

    const scope = await loadScope(feedbackResult.data, allTeams);
    let data = feedbackResult.data;
    let previous: PreviousFeedback = null;
    if (allTeams && scope) {
      const others = await Promise.all(
        scope.sprintPeriodIds.filter((id) => id !== data.selectedPeriod?.id).map((id) => getMyFeedbackPageData(id)),
      );
      const failed = others.find((other) => !other.ok);
      if (failed && !failed.ok) {
        return (
          <MessageCard>
            <StatusMessage variant="error">{failed.message}</StatusMessage>
          </MessageCard>
        );
      }
      const sprintName = scope.sprint.options.find((option) => option.id === scope.sprint.selectedId)?.label;
      data = mergeFeedback(
        [data, ...others.flatMap((other) => (other.ok ? [other.data] : []))],
        [sprintName, ALL_TEAMS_LABEL].filter(Boolean).join(" · "),
      );
    } else if (data.selectedPeriod) {
      const prevId = previousPeriodId(data.periods, data.selectedPeriod.id);
      const prevResult = prevId ? await getMyFeedbackPageData(prevId) : null;
      if (prevResult?.ok && prevResult.data.hasFeedback) {
        previous = { overallScore: prevResult.data.overallScore, competencies: prevResult.data.competencies };
      }
    }

    return (
      <section className="space-y-6" aria-labelledby="feedback-hub-heading">
        {renderHeader(scope)}
        <MyFeedbackView
          data={data}
          previous={previous}
          embedded
        />
      </section>
    );
  }

  const givenParams = parseGivenFeedbackParams(rawParams);
  const result = await getGivenFeedbackData(givenParams);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  return (
    <section className="space-y-6" aria-labelledby="feedback-hub-heading">
      {renderHeader(await loadScope(result.data, result.data.params.allTeams === true))}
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
