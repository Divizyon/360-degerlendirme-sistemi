import Link from "next/link";
import { Check, Clock, Pencil } from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {
  formatEvaluationDeadline,
  type AssignedEvaluationItem,
  type AssignedEvaluationsSummary,
  type EvaluationTaskStatus,
} from "./assigned-evaluations";
import { groupAssignedEvaluations } from "./assigned-evaluations-groups";
import { ProgressRing } from "./progress-ring";
import { RemainingTimeText, ServerClockProvider } from "./remaining-time-display";

/** Badge colors for task statuses (design-rules §6). */
const STATUS_BADGE_VARIANTS: Record<
  EvaluationTaskStatus,
  NonNullable<BadgeProps["variant"]>
> = {
  assigned: "neutral",
  draft: "warning",
  submitted: "success",
  not_completed: "error",
};

export function AssignedEvaluationsList({
  summary,
  banner,
  serverNow,
}: {
  summary: AssignedEvaluationsSummary;
  /** Shown under the page title, so the h1 stays the first heading. */
  banner?: React.ReactNode;
  /** Server time when the page was made (ISO); remaining time is measured from it (US 4.1.2 AC2). */
  serverNow: string;
}) {
  const { current, past, counts, percent } = groupAssignedEvaluations(summary.items);
  // En yakın bitiş: açık dönemde tamamlanmamış görevlerin en erkeni.
  const openTasks = current.filter((i) => i.status === "assigned" || i.status === "draft");
  const nextDeadline = openTasks.map((i) => i.periodEndsAt).sort()[0] ?? null;
  const currentPeriod = current[0] ?? null;

  return (
    <section className="w-full space-y-8" aria-labelledby="assigned-evaluations-heading">
      <div>
        <h1 id="assigned-evaluations-heading">Değerlendirmelerim</h1>
        <p className="text-sm text-muted-foreground">
          Bu dönem doldurmanız gereken değerlendirmeler ve geçmiş dönemlerdeki görevleriniz.
        </p>
      </div>

      {banner}

      {summary.items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">
              Size atanmış görünür bir değerlendirme görevi bulunmuyor.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ServerClockProvider
          serverNow={serverNow}
          deadlines={summary.items.map((item) => item.periodEndsAt)}
        >
          {current.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
              <Card>
                <CardContent className="flex flex-wrap items-center gap-6">
                  <ProgressRing percent={percent} label="Bu dönem tamamlanma oranı">
                    <div>
                      <div className="font-heading text-3xl leading-none font-extrabold">
                        %{percent}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {counts.submitted}/{current.length} görev
                      </div>
                    </div>
                  </ProgressRing>
                  <div className="min-w-60 flex-1 space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-h3 font-heading font-semibold">
                        {currentPeriod?.periodTitle}
                      </h2>
                      <Badge variant="info">Açık</Badge>
                    </div>
                    <dl className="grid grid-cols-3 gap-2">
                      <StatusTile
                        label="Bekliyor"
                        count={counts.assigned}
                        icon={<Clock className="size-4" aria-hidden="true" />}
                      />
                      <StatusTile
                        label="Devam ediyor"
                        count={counts.draft}
                        icon={<Pencil className="size-4" aria-hidden="true" />}
                      />
                      <StatusTile
                        label="Tamamlandı"
                        count={counts.submitted}
                        icon={<Check className="size-4" aria-hidden="true" />}
                      />
                    </dl>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-[var(--accent-subtle)]">
                <CardContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">Dönemin kapanmasına</p>
                  {nextDeadline ? (
                    <>
                      <p className="font-heading text-2xl font-extrabold">
                        <RemainingTimeText endsAt={nextDeadline} periodStatus="active" />
                      </p>
                      <p className="text-sm text-muted-foreground">
                        <time dateTime={nextDeadline}>{formatEvaluationDeadline(nextDeadline)}</time>
                        {" · "}
                        {openTasks.length} görev bekliyor
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Bekleyen göreviniz yok.</p>
                  )}
                  <p className="pt-2 text-xs text-muted-foreground">
                    Süre dolunca tamamlanmamış görevler “Süresi geçti” olur ve form kilitlenir.
                  </p>
                </CardContent>
              </Card>
            </div>
          ) : null}

          <div id="gorevler" className="scroll-mt-6 space-y-3">
            <h2 className="text-h2 font-heading font-semibold">Bu dönem</h2>
            {current.length === 0 ? (
              <p className="text-sm text-muted-foreground">Açık dönemde göreviniz bulunmuyor.</p>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {current.map((item) => (
                  <AssignedEvaluationRow key={item.id} item={item} />
                ))}
              </ul>
            )}
          </div>

          {past.length > 0 ? (
            <div className="space-y-3">
              <h2 className="text-h2 font-heading font-semibold">Geçmiş dönemler</h2>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {past.map((item) => (
                  <AssignedEvaluationRow key={item.id} item={item} />
                ))}
              </ul>
            </div>
          ) : null}
        </ServerClockProvider>
      )}
    </section>
  );
}

function StatusTile({
  label,
  count,
  icon,
}: {
  label: string;
  count: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 rounded bg-[var(--bg-card)] p-3">
      <span className="grid size-8 shrink-0 place-items-center rounded bg-[var(--bg-muted)]">
        {icon}
      </span>
      <div>
        <dd className="text-lg leading-none font-bold tabular-nums">{count}</dd>
        <dt className="text-xs text-muted-foreground">{label}</dt>
      </div>
    </div>
  );
}

function AssignedEvaluationRow({ item }: { item: AssignedEvaluationItem }) {
  return (
    <li>
      <Link
        href={`/degerlendirmeler/${item.id}`}
        className="block h-full rounded outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Card className="h-full transition-colors hover:bg-muted/50">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle as="h3">{item.rateeName}</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {item.relationLabel} · {item.periodTitle}
                </p>
              </div>
              <Badge variant={STATUS_BADGE_VARIANTS[item.status]}>{item.statusLabel}</Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-0 text-sm">
            <p className="text-muted-foreground">
              Bitiş:{" "}
              <time dateTime={item.periodEndsAt} className="font-medium text-foreground">
                {formatEvaluationDeadline(item.periodEndsAt)}
              </time>
            </p>
            <RemainingTimeText endsAt={item.periodEndsAt} periodStatus={item.periodStatus} />
          </CardContent>
        </Card>
      </Link>
    </li>
  );
}
