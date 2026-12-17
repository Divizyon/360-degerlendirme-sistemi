// Server Component for the participant's published periods list ("/sonuclarim", US 3.2.2).
import { CalendarDays, ChevronRight, Hourglass } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatEvaluationDeadline } from "@/features/evaluation/assigned-evaluations";
import { PERIOD_STATUS_META } from "@/lib/status-labels";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { formatScore } from "./calculate-results";
import type { MyResultPeriodListItem } from "./load-my-results";
import { MY_PERIOD_SCORE_MESSAGES, type MyOverallScore } from "./my-period-scores";
import { buildMyResultsSummary } from "./my-results-summary";
import { MyResultsSummaryCard } from "./my-results-summary-card";
import type { ResultNotificationItem } from "./result-notifications";
import { LatestResultNotification, OlderResultNotifications } from "./result-notifications-card";

type MyResultsListViewProps = {
  /** Newest first. */
  periods: readonly MyResultPeriodListItem[];
  /** Overall score by period id; a period whose score could not be read is missing. */
  scores?: ReadonlyMap<string, MyOverallScore>;
  /** Newest first. */
  notifications?: readonly ResultNotificationItem[];
};

export function MyResultsListView({ periods, scores = new Map(), notifications = [] }: MyResultsListViewProps) {
  const [latestNotification, ...olderNotifications] = notifications;
  const summary = buildMyResultsSummary(periods.map((period) => scores.get(period.id)));

  return (
    <section className="flex w-full flex-col gap-5" aria-labelledby="my-results-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 id="my-results-heading">Sonuçlarım</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Yayımlanan değerlendirme dönemlerine ait sonuçlarınızı buradan görüntüleyebilirsiniz.
          </p>
        </div>
        {/* US 3.3.4: comparing needs at least two published periods (AC4). */}
        {periods.length >= 2 && (
          <div className="flex flex-wrap gap-2">
            <Link href="/sonuclarim/karsilastir" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Dönemleri karşılaştır
            </Link>
            <Link href="/sonuclarim/gelisim" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Yetkinlik gelişimim
            </Link>
          </div>
        )}
      </div>

      {latestNotification && <LatestResultNotification notification={latestNotification} />}
      {summary && <MyResultsSummaryCard summary={summary} periodCount={periods.length} />}

      {periods.length === 0 ? (
        <EmptyState
          icon={<Hourglass />}
          title="Henüz yayımlanmış sonucunuz yok"
          description={SYSTEM_MESSAGES.resultsVisibleWhenPublished}
        />
      ) : (
        <div className={olderNotifications.length > 0 ? "grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]" : "grid"}>
          <section aria-labelledby="my-periods-heading" className="flex flex-col gap-3">
            <h2 id="my-periods-heading" className="text-h3">
              Dönemlerim
            </h2>
            <ul className="flex flex-col gap-3">
              {periods.map((period) => (
                <li key={period.id}>
                  <PeriodCard period={period} overall={scores.get(period.id)} />
                </li>
              ))}
            </ul>
          </section>
          {olderNotifications.length > 0 && (
            // lg:mt-9: kartın üstü, "Dönemlerim" başlığının altındaki ilk dönem kartıyla hizalanır.
            <div className="lg:mt-9">
              <OlderResultNotifications notifications={olderNotifications} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function PeriodCard({ period, overall }: { period: MyResultPeriodListItem; overall: MyOverallScore | undefined }) {
  const publishedBadge = PERIOD_STATUS_META.published;

  return (
    <Link
      href={`/sonuclarim/${period.id}`}
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 transition-colors outline-none hover:bg-[var(--bg-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
    >
      <span className="flex items-center justify-between gap-4">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-heading text-h3 font-semibold">{period.title}</span>
          {period.publishedAt && (
            <span className="flex items-center gap-2 text-sm">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              <time dateTime={period.publishedAt}>{formatEvaluationDeadline(period.publishedAt)}</time>
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-4">
          <Badge variant={publishedBadge.variant} className={publishedBadge.className}>
            {publishedBadge.label}
          </Badge>
          <ChevronRight className="size-5" aria-hidden="true" />
        </span>
      </span>
      <PeriodScore overall={overall} />
    </Link>
  );
}

function PeriodScore({ overall }: { overall: MyOverallScore | undefined }) {
  // Puan okunamadıysa satır gösterilmez; kart yine sonuç sayfasına gider.
  if (!overall) return null;
  if (overall.status !== "scored") {
    return (
      <span className="text-sm">
        {overall.status === "hidden"
          ? MY_PERIOD_SCORE_MESSAGES.overallHidden
          : MY_PERIOD_SCORE_MESSAGES.overallNotComputed}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-4">
      <span aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-[var(--radius-card)] bg-[var(--bg-muted)]">
        <span
          className="block h-full rounded-[var(--radius-card)] bg-[var(--text-primary)]"
          style={{ width: `${(overall.score / 5) * 100}%` }}
        />
      </span>
      <span className="font-semibold tabular-nums">{formatScore(overall.score)} / 5</span>
    </span>
  );
}
