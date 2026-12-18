// Server Component for the participant's published periods list ("/sonuclarim", US 3.2.2).
import { ChevronRight, Hourglass } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatEvaluationDeadline } from "@/features/evaluation/assigned-evaluations";
import { ProgressRing } from "@/features/ui-kit/progress-ring";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { formatScore } from "./calculate-results";
import type {
  MyPeriodResultView,
  MyResultPeriodListItem,
} from "./load-my-results";
import {
  MY_PERIOD_SCORE_MESSAGES,
  type MyOverallScore,
} from "./my-period-scores";
import { MyPerspectivesCard } from "./my-perspectives-card";
import { buildMyResultsSummary } from "./my-results-summary";
import { MyResultsSummaryCard } from "./my-results-summary-card";
import type { ResultNotificationItem } from "./result-notifications";
import {
  LatestResultNotification,
  OlderResultNotifications,
} from "./result-notifications-card";

type MyResultsListViewProps = {
  /** Newest first. */
  periods: readonly MyResultPeriodListItem[];
  /** Overall score by period id; a period whose score could not be read is missing. */
  scores?: ReadonlyMap<string, MyOverallScore>;
  /** Competency results of the newest period; missing when they could not be read. */
  latestResults?: MyPeriodResultView | null;
  /** Newest first. */
  notifications?: readonly ResultNotificationItem[];
};

export function MyResultsListView({
  periods,
  scores = new Map(),
  latestResults = null,
  notifications = [],
}: MyResultsListViewProps) {
  const [latestNotification, ...olderNotifications] = notifications;
  const summary = buildMyResultsSummary(
    periods.map((period) => scores.get(period.id)),
  );
  const growthPoints = periods.toReversed().map((period) => {
    const overall = scores.get(period.id);
    return {
      periodId: period.id,
      title: period.title,
      score: overall?.status === "scored" ? overall.score : null,
    };
  });

  return (
    <section
      className="flex w-full flex-col gap-8"
      aria-labelledby="my-results-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 id="my-results-heading">Sonuçlarım</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Yayımlanan dönemlerdeki puanlarınız ve dönemden döneme gelişiminiz.
          </p>
        </div>
        {/* US 3.3.4: comparing needs at least two published periods (AC4). */}
        {periods.length >= 2 && (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/sonuclarim/karsilastir"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Dönemleri karşılaştır
            </Link>
            <Link
              href="/sonuclarim/gelisim"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Yetkinlik gelişimim
            </Link>
          </div>
        )}
        {/* US 9.2.1: inventory results are separate from periods, so always linked. */}
        <Link
          href="/sonuclarim/envanter-gelisimi"
          className="w-fit text-sm font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline"
        >
          Envanter gelişimi
        </Link>
      </div>

      {latestNotification && (
        <LatestResultNotification notification={latestNotification} />
      )}
      {summary && (
        <MyResultsSummaryCard
          summary={summary}
          latestTitle={periods[0].title}
          points={growthPoints}
        />
      )}
      {latestResults && <MyPerspectivesCard data={latestResults} />}

      {periods.length === 0 ? (
        <EmptyState
          icon={<Hourglass />}
          title="Henüz yayımlanmış sonucunuz yok"
          description={SYSTEM_MESSAGES.resultsVisibleWhenPublished}
        />
      ) : (
        <div
          className={`grid items-start gap-8 ${olderNotifications.length > 0 ? "lg:grid-cols-[2fr_1fr]" : ""}`}
        >
          <section
            aria-labelledby="my-periods-heading"
            className="flex flex-col gap-2"
          >
            <h2 id="my-periods-heading" className="text-h2">
              Dönemlerim
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {periods.map((period) => (
                <li key={period.id}>
                  <PeriodRow period={period} overall={scores.get(period.id)} />
                </li>
              ))}
            </ul>
          </section>
          {olderNotifications.length > 0 && (
            <OlderResultNotifications notifications={olderNotifications} />
          )}
        </div>
      )}
    </section>
  );
}

function PeriodRow({
  period,
  overall,
}: {
  period: MyResultPeriodListItem;
  overall: MyOverallScore | undefined;
}) {
  const scored = overall?.status === "scored" ? overall.score : null;
  return (
    <Link
      href={`/sonuclarim/${period.id}`}
      className="flex min-h-24 items-center gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-4 outline-none hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
    >
      {scored !== null && (
        <ProgressRing
          percent={(scored / 5) * 100}
          size={64}
          strokeWidth={7}
          label={`${period.title} genel puanı`}
        >
          <span className="text-sm font-bold tabular-nums">
            {formatScore(scored)}
          </span>
        </ProgressRing>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{period.title}</span>
        {period.publishedAt && (
          <time
            dateTime={period.publishedAt}
            className="text-sm text-[var(--text-secondary)] tabular-nums"
          >
            {formatEvaluationDeadline(period.publishedAt)}
          </time>
        )}
        {/* Puan okunamadıysa açıklama da yazılmaz; satır yine sonuç sayfasına gider. */}
        {overall && overall.status !== "scored" && (
          <span className="text-sm">
            {overall.status === "hidden"
              ? MY_PERIOD_SCORE_MESSAGES.overallHidden
              : MY_PERIOD_SCORE_MESSAGES.overallNotComputed}
          </span>
        )}
        {scored !== null && (
          <span className="text-sm text-[var(--text-secondary)] tabular-nums">
            {formatScore(scored)} / 5
          </span>
        )}
      </span>
      <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}
