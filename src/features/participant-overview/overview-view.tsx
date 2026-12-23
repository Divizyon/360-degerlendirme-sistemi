// Katılımcının "Genel bakış" sayfası: ne yapman lazım, nasıl gidiyorsun, yeni ne var.
import Link from "next/link";
import type * as React from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ProgressRing } from "@/components/ui-kit/progress-ring";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { evaluationFormHref, TASKS_PATH } from "@/features/evaluation/form-return";
import { formatScore } from "@/features/results/calculate-results";
import { myResultsPeriodLink } from "@/features/results/my-results-period-param";
import type { ScoreTrendPoint } from "@/features/results/my-score-trend";
import { compactPeriodLabels } from "@/features/results/period-axis-labels";
import type { ActionResult } from "@/lib/action-result";
import { RATER_COLORS } from "@/lib/ui-kit/chart-colors";

import { formatChange, type FormsSummary, type OverviewComment } from "./overview";
import { ScoreSparkline } from "./score-sparkline";

/** Yorumun geldiği dönemin yorumları; Sonuçlarım bu görünümü bilmiyorsa o dönemin sonucu açılır. */
function commentsHref(periodId: string): string {
  return `${myResultsPeriodLink(periodId)}&gorunum=yorumlar`;
}

type OverviewViewProps = {
  forms: ActionResult<FormsSummary | null>;
  trend: ActionResult<ScoreTrendPoint[]>;
  comment: OverviewComment | null;
  /** Son haberler listesi; bildirim özelliğinden sayfa verir. Boşsa null. */
  news: React.ReactNode;
};

export function OverviewView({ forms, trend, comment, news }: OverviewViewProps) {
  return (
    <section className="flex w-full flex-col gap-5" aria-labelledby="participant-overview-heading">
      <PageHeader titleId="participant-overview-heading" title="Genel bakış" />
      {forms.ok ? (
        <FormsSection summary={forms.data} />
      ) : (
        <Card>
          <CardContent>
            <StatusMessage variant="error">{forms.message}</StatusMessage>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <TrendCard trend={trend} />
        <NewsCard news={news} comment={comment} />
      </div>
    </section>
  );
}

function FormsSection({ summary }: { summary: FormsSummary | null }) {
  if (!summary) {
    return (
      <Card>
        <CardHeader>
          <CardTitle as="h2">Şu an doldurman gereken form yok</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-4">
          <p className="text-[var(--text-secondary)]">Yeni dönem açılınca bildirim gelecek.</p>
          <Link href={TASKS_PATH} className={buttonVariants({ variant: "outline" })}>
            Bütün formlar
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-6">
          <ProgressRing percent={summary.percent} size={132} strokeWidth={14} label="Gönderdiğin formların oranı">
            <div className="tabular-nums">
              <div className="font-heading text-h2 font-semibold">%{summary.percent}</div>
              <div className="text-sm text-[var(--text-secondary)]">
                {summary.done}/{summary.total} form
              </div>
            </div>
          </ProgressRing>
          <div className="min-w-0 flex-[1_1_260px]">
            <h2 className="text-h2">{summary.headline}</h2>
            <p className="mt-1.5 text-[var(--text-secondary)] tabular-nums">{summary.description}</p>
            {summary.expired > 0 ? (
              <StatusMessage variant="warning" className="mt-2">
                {summary.expired} formun süresi geçti.
              </StatusMessage>
            ) : null}
            {summary.otherLeft > 0 ? (
              <p className="mt-2 text-sm">Diğer açık dönemlerde {summary.otherLeft} formun daha var.</p>
            ) : null}
            {summary.calendar ? <PeriodCalendar calendar={summary.calendar} /> : null}
            {/* Efe (23 Ara): the main button opens the form left to fill; the list stays one click away. */}
            <div className="mt-5 flex flex-wrap gap-3">
              {summary.nextFormId ? (
                <Link href={evaluationFormHref(summary.nextFormId)} className={buttonVariants({ variant: "default" })}>
                  Kalan formu doldur
                </Link>
              ) : null}
              <Link href={TASKS_PATH} className={buttonVariants({ variant: "outline" })}>
                Bütün formlar
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Türlere göre ilerleme</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-3.5">
            {summary.types.map((type) => (
              <li key={type.relation}>
                <div className="mb-1.5 flex justify-between gap-3">
                  <span className="font-semibold">{type.label}</span>
                  <span className="tabular-nums">
                    {type.done}/{type.total}
                  </span>
                </div>
                {/* Each evaluation type in its fixed chart colour (chart-colors.ts, design-rules §7). */}
                <MeterBar
                  percent={(type.done / type.total) * 100}
                  size="lg"
                  color={RATER_COLORS[type.relation]}
                  className="rounded-[var(--radius-button)]"
                />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function PeriodCalendar({ calendar }: { calendar: NonNullable<FormsSummary["calendar"]> }) {
  // Yazı kenardan taşmasın: başta sola, sonda sağa yaslanır.
  const labelStyle: React.CSSProperties =
    calendar.percent < 20
      ? { left: 0 }
      : calendar.percent > 80
        ? { right: 0 }
        : { left: `${calendar.percent}%`, transform: "translateX(-50%)" };
  return (
    <div className="mt-4 text-sm tabular-nums">
      <div className="relative h-6">
        <span className="absolute font-semibold whitespace-nowrap" style={labelStyle}>
          {calendar.todayLabel}
        </span>
      </div>
      <MeterBar
        percent={calendar.percent}
        size="lg"
        color="var(--text-primary)"
        className="rounded-[var(--radius-button)]"
      />
      <div className="mt-1.5 flex justify-between gap-3 text-[var(--text-secondary)]">
        <span>{calendar.startLabel}</span>
        <span>{calendar.endLabel}</span>
      </div>
    </div>
  );
}

function TrendCard({ trend }: { trend: ActionResult<ScoreTrendPoint[]> }) {
  const latest = trend.ok ? trend.data.at(-1) : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Nasıl gidiyorsun?</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col items-start gap-4">
        {!trend.ok ? (
          <StatusMessage variant="error">{trend.message}</StatusMessage>
        ) : !latest ? (
          <p className="text-[var(--text-secondary)]">İlk puanın, sonuçların yayımlanınca burada görünür.</p>
        ) : (
          <>
            <div className="tabular-nums">
              <p className="text-sm text-[var(--text-secondary)]">Son genel puanın, {latest.title}</p>
              <p className="mt-1.5">
                <span className="font-heading text-display font-semibold">{formatScore(latest.score)}</span>{" "}
                <span className="text-[var(--text-secondary)]">/ 5</span>
              </p>
              <ChangeLine change={latest.change} single={trend.data.length === 1} />
            </div>
            {trend.data.length > 1 ? (
              <ScoreSparkline
                points={trend.data.map((point, index, all) => ({
                  id: point.periodId,
                  title: point.title,
                  // Efe (23 Ara): one short line per period ("S1 ara"); the full name is the tooltip.
                  label: compactPeriodLabels(all.map((item) => item.title))[index]!,
                  score: point.score,
                }))}
              />
            ) : null}
            <Link href={myResultsPeriodLink(latest.periodId)} className={buttonVariants({ variant: "outline", className: "mt-auto" })}>
              Sonuçlarımı gör
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ChangeLine({ change, single }: { change: number | null; single: boolean }) {
  if (change === null) {
    return single ? (
      <p className="mt-2 text-sm text-[var(--text-secondary)]">Gelişim çizgin ikinci sonucunla başlar.</p>
    ) : null;
  }
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : null;
  const tone =
    change > 0
      ? "text-[var(--status-success-fg)]"
      : change < 0
        ? "text-[var(--status-warning-fg)]"
        : "text-[var(--text-primary)]";
  return (
    <p className="mt-2 flex items-center gap-1.5 text-sm">
      <span className={`inline-flex items-center gap-1 font-semibold ${tone}`}>
        {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
        {formatChange(change)}
      </span>
      önceki döneme göre
    </p>
  );
}

function NewsCard({ news, comment }: { news: React.ReactNode; comment: OverviewComment | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Yeni ne var?</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {news ?? <p className="text-[var(--text-secondary)]">Yeni bir haber yok.</p>}
        {comment ? (
          <figure className="rounded-[var(--radius-card)] bg-[var(--bg-card)] p-4">
            <figcaption className="text-sm text-[var(--text-secondary)]">Son sonuçlarından bir yorum</figcaption>
            <blockquote className="mt-1.5 break-words">“{comment.text}”</blockquote>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
              {comment.author}
              <Badge variant="neutral">{comment.competency}</Badge>
            </p>
          </figure>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-3">
          {comment ? (
            <Link href={commentsHref(comment.periodId)} className={buttonVariants({ variant: "outline" })}>
              Yorumları gör
            </Link>
          ) : null}
          <Link href="/bildirimler" className={buttonVariants({ variant: "outline" })}>
            Tüm bildirimler
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
