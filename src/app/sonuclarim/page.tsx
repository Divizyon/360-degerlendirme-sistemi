import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { LinkButton } from "@/components/ui-kit/link-button";
import { RESULT_MESSAGES } from "@/features/results/messages";
import { MyCommentsView } from "@/features/results/my-comments-view";
import { MyGrowthView } from "@/features/results/my-growth-view";
import { getMyInventoryProgressData } from "@/features/results/my-inventory-progress-data";
import { getMyFullName, getMyPeriodsByEnd, loadMyPeriods } from "@/features/results/my-journey-data";
import { MyReportCard } from "@/features/results/my-report-card";
import {
  MY_RESULTS_COMPETENCY_PARAM,
  MY_RESULTS_VIEW_PARAM,
  parseMyResultsView,
} from "@/features/results/my-results-nav";
import { MY_RESULTS_PERIOD_PARAM, selectMyResultsPeriod } from "@/features/results/my-results-period-param";
import { MyResultsHeader } from "@/features/results/my-results-tabs";
import { MySummaryView } from "@/features/results/my-summary-view";
import { NoResultsYet } from "@/features/results/result-pieces";
import { getMentorResultsData } from "@/features/mentor-results/data";
import { parseMentorPeriodParam } from "@/features/mentor-results/load-mentor-results";
import { MentorResultsView } from "@/features/mentor-results/mentor-results-view";
import { getMyFeedbackPageData } from "@/features/my-feedback/data";
import { FeedbackComments } from "@/features/my-feedback/feedback-comments";
import { getCurrentRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Sonuçlarım",
};

export default function MyResultsPage({ searchParams }: PageProps<"/sonuclarim">) {
  return (
    <div className="flex w-full flex-col gap-6">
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
        <MyResultsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyResultsContent({ searchParams }: { searchParams: PageProps<"/sonuclarim">["searchParams"] }) {
  // Mentorun Sonuçlarım ekranı ayrıdır (prototip PAGES.msonuc): üyelerin mentora yaptığı anonim değerlendirme.
  // getCurrentRole saati okur; cacheComponents altında önce gerçek isteği bekle.
  await connection();
  const role = await getCurrentRole();
  if (role.status === "ok" && role.role === "mentor") {
    return <MentorResultsContent searchParams={searchParams} />;
  }

  const [periods, params] = await Promise.all([getMyPeriodsByEnd(), searchParams]);
  if (!periods.ok) return <ErrorCard message={periods.message} />;

  // Only one of the user's own published periods can be selected (otherwise the newest).
  const selected = selectMyResultsPeriod(periods.data, params[MY_RESULTS_PERIOD_PARAM]);
  const view = parseMyResultsView(params[MY_RESULTS_VIEW_PARAM]);
  if (!selected) {
    return (
      <>
        <MyResultsHeader periods={[]} selectedId={null} view={view} />
        <NoResultsYet title="Henüz yayımlanmış sonucun yok" />
        {/* Inventories are published apart from the sprints, so their result may already be there. */}
        <LinkButton href="/sonuclarim/envanter-gelisimi" arrow>
          Envanter gelişimin
        </LinkButton>
      </>
    );
  }

  // The newest periods are always loaded; an older choice also needs the one before it.
  const previousId = periods.data[periods.data.findIndex(({ id }) => id === selected.id) + 1]?.id ?? null;
  const [loaded, inventory, fullName] = await Promise.all([
    loadMyPeriods(periods.data, [selected.id, previousId]),
    view === "gelisim" ? getMyInventoryProgressData(undefined) : null,
    view === "karne" ? getMyFullName() : null,
  ]);
  if (!loaded.ok) return <ErrorCard message={loaded.message} />;
  const current = loaded.data.find((period) => period.view.period.id === selected.id);
  if (!current) return <ErrorCard message={RESULT_MESSAGES.loadFailed} />;

  if (view === "karne") return <MyReportCard period={current.journey} fullName={fullName} />;
  return (
    // The view sits inside the tab's panel (Efe 23 Ara: tab and card joined).
    <MyResultsHeader periods={periods.data} selectedId={selected.id} view={view}>
      {view === "yorumlar" ? (
        <MyCommentsView data={current.view} competencyId={firstValue(params[MY_RESULTS_COMPETENCY_PARAM])} />
      ) : view === "gelisim" && inventory ? (
        <MyGrowthView periods={loaded.data} inventory={inventory} />
      ) : (
        <MySummaryView
          selected={current}
          previous={loaded.data.find((period) => period.view.period.id === previousId)?.journey ?? null}
          journey={loaded.data.map((period) => period.journey)}
        />
      )}
    </MyResultsHeader>
  );
}

const firstValue = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

function ErrorCard({ message }: { message: string }) {
  return (
    <Card>
      <CardContent>
        <StatusMessage variant="error">{message}</StatusMessage>
      </CardContent>
    </Card>
  );
}

async function MentorResultsContent({ searchParams }: { searchParams: PageProps<"/sonuclarim">["searchParams"] }) {
  const params = await searchParams;
  const result = await getMentorResultsData(parseMentorPeriodParam(params.donem));
  if (!result.ok) {
    return <ErrorCard message={result.message} />;
  }
  const view = parseMyResultsView(params[MY_RESULTS_VIEW_PARAM]);
  // The Geri bildirimler reader, for the count on the tab and the comments themselves.
  const feedback = result.data.selectedPeriod ? await getMyFeedbackPageData(result.data.selectedPeriod.id) : null;
  return (
    <MentorResultsView
      data={result.data}
      view={view === "karne" ? "ozet" : view}
      commentCount={feedback?.ok ? feedback.data.comments.length : null}
      comments={
        feedback?.ok ? (
          // key: the kind filter starts over for another period.
          <FeedbackComments key={result.data.selectedPeriod?.id} comments={feedback.data.comments} />
        ) : feedback ? (
          <StatusMessage variant="error">{feedback.message}</StatusMessage>
        ) : null
      }
    />
  );
}
