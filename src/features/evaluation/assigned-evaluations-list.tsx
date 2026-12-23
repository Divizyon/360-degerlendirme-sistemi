import Link from "next/link";
import { Check, Clock, Lock, Pencil, VenetianMask } from "lucide-react";
import { cn } from "cn";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { ProgressRing } from "@/components/ui-kit/progress-ring";
import { ROW_LINK_ROW, RowLink } from "@/components/ui-kit/row-link";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { TONE_ICON_CLASSES, type Tone } from "@/lib/ui-kit/tones";

import type {
  AssignedEvaluationItem,
  AssignedEvaluationsSummary,
  EvaluationTaskStatus,
  TaskRelation,
} from "./assigned-evaluations";
import {
  formatShortDateTime,
  formatTimeLeft,
  groupAssignedEvaluations,
  initials,
  isAnonymousRelation,
  RELATION_SHORT_LABELS,
  TASK_LIST_DESCRIPTIONS,
  taskPercent,
  type TaskListAudience,
} from "./assigned-evaluations-groups";
import {
  groupPastPeriods,
  PAST_PERIODS_ANCHOR,
  pastPeriodHref,
  selectPastPeriod,
  type PastPeriod,
} from "./past-periods";
import {
  buildStatusTabs,
  CURRENT_TASKS_ANCHOR,
  filterCurrentTasks,
  selectStatusFilter,
  statusFilterHref,
  statusFilterQuery,
  type StatusFilter,
  type StatusTab,
} from "./current-status-filter";
import { ServerClockProvider } from "./remaining-time-display";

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

/** İlişki etiketlerinin rengi (prototip RT renkleri, token karşılıkları). */
const RELATION_TONES: Record<TaskRelation, Tone> = {
  self: "accent",
  teammate: "success",
  mentor: "info",
  member_to_mentor: "info",
  program_team: "warning",
  member_to_program_team: "warning",
};

export function AssignedEvaluationsList({
  summary,
  banner,
  serverNow,
  audience = "participant",
  pastPeriodParam = null,
  statusParam = null,
}: {
  summary: AssignedEvaluationsSummary;
  /** Shown under the page title, so the h1 stays the first heading. */
  banner?: React.ReactNode;
  /** Server time when the page was made (ISO); remaining time is measured from it (US 4.1.2 AC2). */
  serverNow: string;
  /** Only picks the description text (prototype kdeg / mdeg); access is checked by the data loader. */
  audience?: TaskListAudience;
  /** URL'deki ?donem= değeri: geçmiş dönemler bölümünde hangi dönemin gösterileceği. */
  pastPeriodParam?: string | string[] | null;
  /** URL'deki ?durum= değeri: "Bu dönem" bölümünde hangi durum sekmesinin gösterileceği (Efe rev26). */
  statusParam?: string | string[] | null;
}) {
  const { current, past, counts, percent } = groupAssignedEvaluations(summary.items);
  const pastPeriods = groupPastPeriods(past);
  const selectedPast = selectPastPeriod(pastPeriods, pastPeriodParam);
  const openTasks = current.filter((i) => i.status === "assigned" || i.status === "draft");
  // A mentor has one open period per team: the summary then counts them all, ends with the
  // first one to close, and every card names its own period.
  const openPeriods = new Set(current.map((item) => item.periodId)).size;
  const currentPeriod =
    [...openTasks].sort((a, b) => Date.parse(a.periodEndsAt) - Date.parse(b.periodEndsAt))[0] ?? current[0] ?? null;
  const statusTabs = buildStatusTabs(current);
  const statusFilter = selectStatusFilter(statusTabs, statusParam);
  const shownTasks = filterCurrentTasks(current, statusFilter);
  // Varsayılan (en son kapanan) dönem parametresizdir; yalnız başka bir geçmiş dönem seçiliyse korunur.
  const keptPastPeriod =
    selectedPast && pastPeriods[0]?.periodId !== selectedPast.periodId ? selectedPast.periodId : null;
  const nowMs = Date.parse(serverNow);

  return (
    <section className="w-full space-y-6" aria-labelledby="assigned-evaluations-heading">
      <PageHeader
        titleId="assigned-evaluations-heading"
        title="Değerlendirmelerim"
        description={TASK_LIST_DESCRIPTIONS[audience]}
      />

      {banner}

      <ServerClockProvider
        serverNow={serverNow}
        deadlines={summary.items.map((item) => item.periodEndsAt)}
      >
        {currentPeriod ? (
          <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
            <div className="flex flex-wrap items-center gap-7 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[22px] shadow-[var(--shadow-card)]">
              <ProgressRing percent={percent} size={140} strokeWidth={14} label="Bu dönem tamamlanma oranı">
                <div>
                  <div className="font-heading text-3xl leading-none font-extrabold tabular-nums">
                    %{percent}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {counts.submitted}/{current.length} görev
                  </div>
                </div>
              </ProgressRing>
              <div className="min-w-60 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h2 className="text-h3">
                    {openPeriods > 1 ? `${openPeriods} açık dönem` : currentPeriod.periodTitle}
                  </h2>
                  <Badge variant="info">Açık</Badge>
                </div>
                <p className="mb-4 text-sm text-[var(--text-secondary)] tabular-nums">
                  {openPeriods > 1 ? "İlk kapanacak: " : ""}
                  {currentPeriod.periodStartsAt
                    ? `${formatShortDateTime(currentPeriod.periodStartsAt)} → `
                    : ""}
                  {formatShortDateTime(currentPeriod.periodEndsAt)}
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <KpiCard variant="inset" tone="neutral" icon={<Clock />} label="Bekliyor" value={counts.assigned} />
                  <KpiCard variant="inset" tone="warning" icon={<Pencil />} label="Devam ediyor" value={counts.draft} />
                  <KpiCard variant="inset" tone="success" icon={<Check />} label="Tamamlandı" value={counts.submitted} />
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-[linear-gradient(160deg,var(--bg-dark-card),var(--bg-dark-card-end))] p-[22px] text-[var(--text-on-dark-card)] shadow-[var(--shadow-card)]">
              <p className="text-sm opacity-75">Dönemin kapanmasına</p>
              <p className="my-1.5 font-heading text-[46px] leading-none font-semibold text-[var(--accent-on-inverse)] tabular-nums">
                {formatTimeLeft(currentPeriod.periodEndsAt, nowMs)}
              </p>
              <p className="text-sm opacity-75">
                {formatShortDateTime(currentPeriod.periodEndsAt)} · {openTasks.length} görev bekliyor
              </p>
              <p className="mt-4 text-sm opacity-75">
                Süre dolunca tamamlanmamış görevler <b className="opacity-100">Süresi geçti</b> olur ve form
                kilitlenir.
              </p>
            </div>
          </div>
        ) : null}

        <div id={CURRENT_TASKS_ANCHOR} className="scroll-mt-6">
          <h2 className="mt-8 mb-3.5 text-h2">Bu dönem</h2>
          {current.length > 0 ? (
            <StatusTabs tabs={statusTabs} selected={statusFilter} pastPeriodParam={keptPastPeriod} />
          ) : null}
          {current.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title="Açık dönemde görevin yok"
              description="Yeni dönem açıldığında değerlendirme görevlerin burada görünecek."
            />
          ) : shownTasks.length === 0 ? (
            <p className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-card)] p-6 text-center text-sm text-[var(--text-secondary)]">
              Bu durumda değerlendirme yok.
            </p>
          ) : (
            <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {shownTasks.map((item) => (
                <TaskCard key={item.id} item={item} showPeriod={openPeriods > 1} />
              ))}
            </ul>
          )}
        </div>

        <section id={PAST_PERIODS_ANCHOR} aria-labelledby="past-periods-heading" className="scroll-mt-6">
          <div className="mt-8 mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <h2 id="past-periods-heading" className="text-h2">
              Geçmiş dönemler
            </h2>
            {selectedPast ? (
              <PastPeriodPicker periods={pastPeriods} selected={selectedPast} keep={statusFilterQuery(statusFilter)} />
            ) : null}
          </div>
          {selectedPast === null ? (
            <p className="text-sm text-[var(--text-secondary)]">Henüz geçmiş dönem görevin yok.</p>
          ) : (
            // Prototype .tblwrap: the table sits in its own bordered card.
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Değerlendirilen</TableHead>
                    <TableHead>İlişki</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead>Gönderim</TableHead>
                    <TableHead>
                      <span className="sr-only">İşlem</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedPast.items.map((item) => (
                    // Efe (23 Ara): a submitted evaluation's whole row opens it; no "Görüntüle".
                    <TableRow key={item.id} className={item.status === "submitted" ? ROW_LINK_ROW : undefined}>
                      <TableCell>
                        <span className="flex items-center gap-2.5">
                          <Avatar name={item.rateeName} small />
                          {item.status === "submitted" ? (
                            <RowLink href={`/degerlendirmeler/${item.id}`} aria-label={`${rateeLabel(item)}: değerlendirmeyi görüntüle`} className="font-semibold">
                              {rateeLabel(item)}
                            </RowLink>
                          ) : (
                            <b className="font-semibold">{rateeLabel(item)}</b>
                          )}
                        </span>
                      </TableCell>
                      <TableCell>
                        <RelationTag relation={item.relation} />
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_BADGE_VARIANTS[item.status]}>{item.statusLabel}</Badge>
                      </TableCell>
                      <TableCell className="text-[var(--text-secondary)] tabular-nums">
                        {item.completedAt ? formatShortDateTime(item.completedAt) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </ServerClockProvider>
    </section>
  );
}

/** Dönem seçimi: ortak açılır seçim, en son kapanan üstte. Seçim URL'de (?donem=). */
function PastPeriodPicker({
  periods,
  selected,
  keep,
}: {
  periods: PastPeriod[];
  selected: PastPeriod;
  /** "Bu dönem" durum sekmesi (?durum=) dönem değişince kaybolmasın. */
  keep: Record<string, string>;
}) {
  return (
    <PeriodSelect
      label="Geçmiş dönem"
      hideLabel
      selectedId={selected.periodId}
      options={periods.map((period) => ({
        id: period.periodId,
        label: period.title,
        description: `Kapanış: ${formatShortDateTime(period.endsAt)}`,
        href: pastPeriodHref(periods, period.periodId, keep),
      }))}
    />
  );
}

/** "Bu dönem" durum sekmeleri (prototip .seg), her birinde görev sayısı. Seçim URL'de (?durum=). */
function StatusTabs({
  tabs,
  selected,
  pastPeriodParam,
}: {
  tabs: StatusTab[];
  selected: StatusFilter;
  pastPeriodParam: string | null;
}) {
  return (
    <nav aria-label="Görev durumu" className="mb-4">
      <div className={cn(SEGMENTED_RAIL_CLASS, "flex-wrap")}>
        {tabs.map((tab) => {
          const isSelected = tab.filter === selected;
          return (
            <Link
              key={tab.filter}
              href={statusFilterHref(tab.filter, pastPeriodParam)}
              aria-current={isSelected ? "page" : undefined}
              scroll={false}
              className={segmentedButtonClass(isSelected)}
            >
              {tab.label}
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums",
                  isSelected ? "bg-[var(--accent-subtle)] text-[var(--text-primary)]" : "bg-[var(--bg-surface)]",
                )}
              >
                {tab.count}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function rateeLabel(item: AssignedEvaluationItem): string {
  return item.relation === "self" ? "Kendin" : item.rateeName;
}

function RelationTag({ relation }: { relation: TaskRelation }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-[var(--radius-button)] px-2 text-xs font-semibold",
        TONE_ICON_CLASSES[RELATION_TONES[relation]],
      )}
    >
      {RELATION_SHORT_LABELS[relation]}
    </span>
  );
}

function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--avatar-program_ekibi)] font-bold text-[var(--avatar-text)]",
        small ? "size-[26px] text-[10.5px]" : "size-[34px] text-xs",
      )}
    >
      {initials(name)}
    </span>
  );
}

function TaskCard({ item, showPeriod }: { item: AssignedEvaluationItem; showPeriod: boolean }) {
  const percent = taskPercent(item);
  const href = `/degerlendirmeler/${item.id}`;
  // Efe (23 Ara): the whole card opens the form (not a locked one); no separate Görüntüle / arrow.
  const opens = item.status !== "not_completed";
  const action = item.status === "submitted" ? "Görüntüle" : item.status === "draft" ? "Devam et" : "Başla";
  return (
    <li
      className={cn(
        "flex flex-col gap-3.5 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[18px] shadow-[var(--shadow-card)]",
        opens && cn(ROW_LINK_ROW, "transition-colors hover:border-[var(--accent-default)]"),
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <RelationTag relation={item.relation} />
        {isAnonymousRelation(item.relation) ? (
          <span
            className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]"
            title="Değerlendirilen kişi yanıtını senin adınla göremez"
          >
            <VenetianMask className="size-3.5" aria-hidden="true" /> Anonim
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-3">
        <Avatar name={item.rateeName} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-sans text-base font-semibold">
            {opens ? (
              <RowLink href={href} aria-label={`${rateeLabel(item)}: ${action}`} className="rounded-[var(--radius-card)]">
                {rateeLabel(item)}
              </RowLink>
            ) : (
              rateeLabel(item)
            )}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {item.progress ? `${item.progress.total} soru` : "—"}
          </p>
          {showPeriod && <p className="text-xs text-[var(--text-secondary)]">{item.periodTitle}</p>}
        </div>
      </div>
      <MeterBar
        percent={percent}
        color={item.status === "submitted" ? "var(--status-success-fg)" : undefined}
      />
      <div className="flex items-center justify-between gap-2">
        <Badge variant={STATUS_BADGE_VARIANTS[item.status]}>{item.statusLabel}</Badge>
        {item.status === "submitted" ? null : item.status === "not_completed" ? (
          <span
            aria-disabled="true"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "pointer-events-none opacity-50")}
          >
            <Lock aria-hidden="true" /> Kilitli
          </span>
        ) : (
          // A cue only: the card's link opens the form.
          <span aria-hidden="true" className={buttonVariants({ variant: item.status === "draft" ? "default" : "ghost", size: "sm" })}>
            {action}
          </span>
        )}
      </div>
    </li>
  );
}
