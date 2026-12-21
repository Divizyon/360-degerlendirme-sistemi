// Period list with filters (US 1.1.2), in the prototype "Dönemler" layout:
// KPI cards, a two-week timeline, status pills and the table with a "⋯" menu.
// A Server Component; only the row menu is a small client component.
// The sprint/team filter form is a plain GET form, so it works without JavaScript.

import Link from "next/link";
import { Flag, PencilLine, Search, Users, Zap } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hasPeriodScope } from "@/features/period-scope/rules";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { TONE_ICON_CLASSES, type Tone } from "@/lib/ui-kit/tones";
import {
  getPeriodStatusMeta,
  PERIOD_DISPLAY_STATUSES,
  type PeriodDisplayStatus,
} from "@/lib/status-labels";
import { SoftGetForm } from "@/components/ui-kit/soft-get-form";

import { formatIstanbulDateTime } from "./date-time";
import { isClosablePeriod } from "./close-period";
import { ExtendPeriodButton } from "./extend-period-button";
import { selectClassName } from "./form-styles";
import {
  groupPeriodsBySprint,
  type SprintPeriodGroup,
  type SprintStatusCount,
} from "./group-periods";
import { inventoryAnswersHref } from "./inventory-answers";
import type { SelectOption } from "./load-period-form-options";
import {
  MISSING_NAME,
  type PeriodList as PeriodListData,
  type PeriodListItem,
  type PeriodParticipation,
} from "./load-period-list";
import {
  hasPeriodListFilters,
  PERIOD_LIST_PATH,
  periodListHref,
  type PeriodListFilters,
} from "./period-list-filters";
import {
  buildPeriodTimeline,
  countPeriodsByStatus,
  countPeriodsEndingThisMonth,
  formatDayRange,
  formatMonthYear,
  istanbulDay,
  periodDurationDays,
} from "./period-overview";
import { PeriodRowMenu, type PeriodRowMenuLink } from "./period-row-menu";
import {
  getPeriodListStatusMeta,
  isEditablePeriodStatus,
  type PeriodListStatus,
} from "./period-status";
import { isInventorySource, PERIOD_SOURCE_LABELS } from "./schemas";

type PeriodListProps = PeriodListData & {
  /**
   * Status pill filter. The list in `periods` is filtered by sprint and team
   * only, so the KPI cards and pill counts cover every status; the status
   * filter is applied here.
   */
  statusFilter?: PeriodDisplayStatus;
  /** "Sprint ya da ekip ara…" text (address bar `q`); matched in the view. */
  query?: string;
  /** Current time, for "this month" and the timeline (read once per request). */
  now: Date;
};

export function PeriodList({
  appliedFilters,
  periods,
  sprints,
  teams,
  canUpdatePeriods,
  canClosePeriods,
  participationByPeriodId,
  statusFilter,
  query = "",
  now,
}: PeriodListProps) {
  const filters: PeriodListFilters = statusFilter
    ? { ...appliedFilters, status: statusFilter }
    : appliedFilters;
  const filtered = hasPeriodListFilters(filters) || query.trim() !== "";

  // AC4: no periods at all -> a message instead of an empty table.
  if (periods.length === 0 && !filtered) {
    return (
      <p className="text-sm text-muted-foreground">
        Henüz değerlendirme dönemi yok
      </p>
    );
  }

  const counts = countPeriodsByStatus(periods);
  const shown = searchPeriods(
    statusFilter ? periods.filter((period) => period.status === statusFilter) : periods,
    query,
  );
  const { sprintGroups, standalonePeriods, standaloneStatusCounts } = groupPeriodsBySprint(
    shown,
    participationByPeriodId,
  );

  return (
    <div className="flex flex-col gap-6">
      <PeriodKpis periods={periods} counts={counts} now={now} participation={participationByPeriodId} />
      <PeriodTimeline periods={shown} now={now} />

      <div className="flex flex-col gap-4">
        <StatusPills filters={filters} counts={counts} total={periods.length} />
        <PeriodListFilterForm filters={filters} query={query} sprints={sprints} teams={teams} />
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Bu filtrelere uygun dönem yok.{" "}
          <ClearFiltersLink />
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {sprintGroups.length > 0 && (
            <div className="flex flex-col gap-4">
              <h2 className="text-h3">Sprint değerlendirmeleri</h2>
              {sprintGroups.map((group) => (
                <SprintPeriodCard
                  key={group.sprintId}
                  group={group}
                  canUpdatePeriods={canUpdatePeriods}
                  canClosePeriods={canClosePeriods}
                  participation={participationByPeriodId}
                />
              ))}
            </div>
          )}

          {standalonePeriods.length > 0 && (
            <StandalonePeriodCard
              periods={standalonePeriods}
              statusCounts={standaloneStatusCounts}
              canUpdatePeriods={canUpdatePeriods}
              canClosePeriods={canClosePeriods}
              participation={participationByPeriodId}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Periods whose sprint or team name contains the text (Turkish case-insensitive). */
export function searchPeriods<T extends Pick<PeriodListItem, "sprintName" | "teamName">>(
  periods: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  if (!needle) return [...periods];
  return periods.filter((period) =>
    `${period.sprintName} ${period.teamName}`.toLocaleLowerCase("tr").includes(needle),
  );
}

/**
 * Average completion rate over open and closed periods that have tasks
 * (each period counts once). Null when there is none.
 */
export function averageParticipationPercent(
  periods: readonly Pick<PeriodListItem, "id" | "status">[],
  participation: Record<string, PeriodParticipation> | undefined,
): number | null {
  if (!participation) return null;
  const rates = periods.flatMap((period) => {
    const counts = participation[period.id];
    if (period.status === "draft" || !counts || counts.assigned === 0) return [];
    return [counts.completed / counts.assigned];
  });
  if (rates.length === 0) return null;
  return Math.round((rates.reduce((sum, rate) => sum + rate, 0) / rates.length) * 100);
}

function PeriodKpis({
  periods,
  counts,
  now,
  participation,
}: {
  periods: PeriodListItem[];
  counts: Record<PeriodListStatus, number>;
  now: Date;
  participation?: Record<string, PeriodParticipation>;
}) {
  const average = averageParticipationPercent(periods, participation);
  const activeName = periods.find((period) => period.status === "active")?.sprintName;
  return (
    <section aria-label="Dönem özeti" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label="Aktif dönem"
        value={counts.active}
        hint={activeName ?? "Açık dönem yok"}
        icon={<Zap />}
        tone="info"
      />
      <KpiCard label="Taslak" value={counts.draft} hint="Yayına hazır" icon={<PencilLine />} tone="accent" />
      <KpiCard
        label="Bu ay biten"
        value={countPeriodsEndingThisMonth(periods, now)}
        hint={formatMonthYear(now)}
        icon={<Flag />}
        tone="neutral"
      />
      <KpiCard
        label="Ortalama katılım"
        value={average === null ? "—" : `%${average}`}
        hint="Açık ve geçmiş dönemler"
        icon={<Users />}
        tone="success"
      />
    </section>
  );
}

/** Timeline bar colour by status, from the shared tones. */
const TIMELINE_TONES: Record<PeriodListStatus, Tone> = {
  draft: "accent",
  active: "info",
  closed: "neutral",
  approved: "warning",
  published: "success",
  unknown: "neutral",
};

const TIMELINE_LEGEND: readonly PeriodDisplayStatus[] = ["active", "draft", "closed"];
const TIMELINE_NAME_COLUMN = "150px";

function PeriodTimeline({ periods, now }: { periods: PeriodListItem[]; now: Date }) {
  const timeline = buildPeriodTimeline(periods, now);
  if (timeline.days.length === 0) return null;
  const first = timeline.days[0].date;
  const last = timeline.days[timeline.days.length - 1].date;
  const columns = `${TIMELINE_NAME_COLUMN} repeat(${timeline.days.length}, minmax(0, 1fr))`;

  return (
    <section
      aria-labelledby="period-timeline-heading"
      className="rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div>
          <h2 id="period-timeline-heading" className="text-h3">
            Zaman çizelgesi
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">{formatDayRange(first, last)}</p>
        </div>
        <ul className="ml-auto flex flex-wrap gap-3.5 text-xs text-[var(--text-secondary)]">
          {TIMELINE_LEGEND.map((status) => (
            <li key={status} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2.5 rounded-sm", TONE_ICON_CLASSES[TIMELINE_TONES[status]])} />
              {getPeriodStatusMeta(status).label}
            </li>
          ))}
        </ul>
      </div>

      {timeline.rows.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Bu iki haftada dönem yok.</p>
      ) : (
        <div className="overflow-x-auto">
          <div className="relative min-w-[640px]">
            <div
              aria-hidden="true"
              className="mb-2 grid text-center text-xs text-[var(--text-secondary)]"
              style={{ gridTemplateColumns: columns }}
            >
              <span />
              {timeline.days.map((day) => (
                <span
                  key={day.date}
                  className={cn(day.isToday && "font-semibold text-[var(--accent-text)]")}
                >
                  {day.dayOfMonth}
                </span>
              ))}
            </div>
            <ul className="flex flex-col">
              {timeline.rows.map(({ period, startIndex, endIndex }) => {
                const meta = getPeriodListStatusMeta(period.status);
                const range = `${formatIstanbulDateTime(period.startsAt)} → ${formatIstanbulDateTime(period.endsAt)}`;
                return (
                  <li
                    key={period.id}
                    className="grid h-10 items-center"
                    style={{ gridTemplateColumns: columns }}
                  >
                    <span className="truncate pr-2.5 text-sm font-semibold">
                      {period.sprintName}{" "}
                      <span className="font-normal text-[var(--text-secondary)]">· {period.teamName}</span>
                    </span>
                    <span
                      title={range}
                      className={cn(
                        "flex h-[26px] items-center overflow-hidden rounded-[var(--radius-button)] px-2.5 text-xs font-semibold whitespace-nowrap",
                        TONE_ICON_CLASSES[TIMELINE_TONES[period.status]],
                      )}
                      style={{ gridColumn: `${startIndex + 2} / ${endIndex + 3}` }}
                    >
                      <span className="sr-only">
                        {meta.label}, {range}:{" "}
                      </span>
                      {PERIOD_SOURCE_LABELS[period.source]}
                    </span>
                  </li>
                );
              })}
            </ul>
            {timeline.todayIndex >= 0 && (
              <span
                aria-hidden="true"
                title="Bugün"
                className="pointer-events-none absolute top-6 bottom-0 w-0.5 rounded-sm bg-[var(--accent-default)]"
                style={{
                  left: `calc(${TIMELINE_NAME_COLUMN} + (100% - ${TIMELINE_NAME_COLUMN}) * ${(timeline.todayIndex + 0.5) / timeline.days.length})`,
                }}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

const PILL_BASE =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

/** Status pills (prototype): links that keep the sprint/team filters. */
function StatusPills({
  filters,
  counts,
  total,
}: {
  filters: PeriodListFilters;
  counts: Record<PeriodListStatus, number>;
  total: number;
}) {
  const pills: { status: PeriodDisplayStatus | undefined; label: string; count: number }[] = [
    { status: undefined, label: "Tümü", count: total },
    ...PERIOD_DISPLAY_STATUSES.map((status) => ({
      status,
      label: getPeriodStatusMeta(status).label,
      count: counts[status],
    })),
  ];

  return (
    <nav aria-label="Durum filtresi">
      <ul className="flex flex-wrap gap-2">
        {pills.map((pill) => {
          const selected = filters.status === pill.status;
          return (
            <li key={pill.label}>
              <Link
                scroll={false}
                href={periodListHref({ sprintId: filters.sprintId, teamId: filters.teamId, status: pill.status })}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  PILL_BASE,
                  selected
                    ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-default)] hover:bg-[var(--accent-subtle)]",
                )}
              >
                {pill.label}
                <span className="tabular-nums opacity-60">{pill.count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

type PeriodListFilterFormProps = {
  filters: PeriodListFilters;
  query: string;
  sprints: SelectOption[];
  teams: SelectOption[];
};

function PeriodListFilterForm({
  filters,
  query,
  sprints,
  teams,
}: PeriodListFilterFormProps) {
  return (
    <SoftGetForm
      action={PERIOD_LIST_PATH}
      className="flex flex-wrap items-end gap-3"
    >
      <div className="flex w-72 flex-col gap-1.5">
        <label htmlFor="filter-query" className="text-sm font-medium">
          Ara
        </label>
        <div className="flex items-center gap-2 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3">
          <Search className="size-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
          <input
            id="filter-query"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Sprint ya da ekip ara…"
            className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </div>
      </div>
      <FilterSelect
        id="filter-sprint"
        name="sprint"
        label="Sprint"
        defaultValue={filters.sprintId?.toString() ?? ""}
        options={sprints}
      />
      <FilterSelect
        id="filter-team"
        name="team"
        label="Ekip"
        defaultValue={filters.teamId?.toString() ?? ""}
        options={teams}
      />
      {/* The status comes from the pills above; keep it when the form is sent. */}
      {filters.status && <input type="hidden" name="status" value={filters.status} />}
      {/* Design Rules, section 5: "Hayalet" for filters. */}
      <Button type="submit" variant="ghost">
        Filtrele
      </Button>
      {(hasPeriodListFilters(filters) || query.trim() !== "") && <ClearFiltersLink />}
    </SoftGetForm>
  );
}

type FilterSelectProps = {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  options: SelectOption[];
};

function FilterSelect({ id, name, label, defaultValue, options }: FilterSelectProps) {
  return (
    <div className="flex w-44 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        className={selectClassName}
      >
        <option value="">Tümü</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function ClearFiltersLink() {
  return (
    <Link href={PERIOD_LIST_PATH} className="text-sm font-medium underline">
      Temizle
    </Link>
  );
}

function SprintPeriodCard({
  group,
  canUpdatePeriods,
  canClosePeriods,
  participation,
}: {
  group: SprintPeriodGroup;
  canUpdatePeriods: boolean;
  canClosePeriods: boolean;
  participation?: Record<string, PeriodParticipation>;
}) {
  const headingId = `sprint-group-${group.sprintId}`;
  const startDay = istanbulDay(group.earliestStartsAt);
  const endDay = istanbulDay(group.latestEndsAt);
  const dateSpan = startDay && endDay ? formatDayRange(startDay, endDay) : null;
  const metaParts = [
    `${group.periods.length} dönem`,
    ...(dateSpan ? [dateSpan] : []),
    ...(group.completionPercent !== null ? [`%${group.completionPercent} tamamlandı`] : []),
  ];

  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4">
        <div className="min-w-0">
          <h3 id={headingId} className="text-h3">
            {group.sprintName}
          </h3>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            {metaParts.join(" · ")}
          </p>
        </div>
        <StatusSummaryBadges statusCounts={group.statusCounts} />
      </div>
      <PeriodTable
        caption={`${group.sprintName} değerlendirme dönemleri`}
        primaryColumn="team"
        periods={group.periods}
        canUpdatePeriods={canUpdatePeriods}
        canClosePeriods={canClosePeriods}
        participation={participation}
      />
    </section>
  );
}

function StandalonePeriodCard({
  periods,
  statusCounts,
  canUpdatePeriods,
  canClosePeriods,
  participation,
}: {
  periods: PeriodListItem[];
  statusCounts: SprintStatusCount[];
  canUpdatePeriods: boolean;
  canClosePeriods: boolean;
  participation?: Record<string, PeriodParticipation>;
}) {
  const headingId = "standalone-periods-heading";
  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4">
        <div className="min-w-0">
          <h2 id={headingId} className="text-h3">
            Sprintten bağımsız değerlendirmeler
          </h2>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            {periods.length} dönem · Sprinte bağlı olmadan açılan veya aktarılan değerlendirmeler
          </p>
        </div>
        <StatusSummaryBadges statusCounts={statusCounts} />
      </div>
      <PeriodTable
        caption="Sprintten bağımsız değerlendirmeler"
        primaryColumn="period"
        periods={periods}
        canUpdatePeriods={canUpdatePeriods}
        canClosePeriods={canClosePeriods}
        participation={participation}
      />
    </section>
  );
}

function StatusSummaryBadges({ statusCounts }: { statusCounts: readonly SprintStatusCount[] }) {
  if (statusCounts.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {statusCounts.map(({ status, count }) => {
        const meta = getPeriodListStatusMeta(status);
        return (
          <Badge key={status} variant={meta.variant} className={meta.className}>
            <span className="tabular-nums">{count}</span> {meta.label.toLocaleLowerCase("tr")}
          </Badge>
        );
      })}
    </div>
  );
}

function PeriodTable({
  caption,
  primaryColumn,
  periods,
  canUpdatePeriods,
  canClosePeriods,
  participation,
}: {
  caption: string;
  primaryColumn: "team" | "period";
  periods: PeriodListItem[];
  canUpdatePeriods: boolean;
  canClosePeriods: boolean;
  participation?: Record<string, PeriodParticipation>;
}) {
  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">{primaryColumn === "team" ? "Ekip" : "Değerlendirme"}</TableHead>
          <TableHead scope="col">Tür</TableHead>
          <TableHead scope="col">Tarih aralığı (Türkiye saati)</TableHead>
          <TableHead scope="col">Durum</TableHead>
          <TableHead scope="col" className="w-96 min-w-96 text-right">
            İşlemler
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {periods.map((period) => (
          <TableRow key={period.id}>
            <TableCell className="min-w-40">
              {primaryColumn === "team" ? (
                <div className="font-semibold">{period.teamName}</div>
              ) : (
                <>
                  <div className="font-semibold">{period.sprintName}</div>
                  {period.teamName !== MISSING_NAME && (
                    <span className="mt-1 inline-flex rounded-[var(--radius-button)] bg-[var(--bg-card)] px-2 py-0.5 text-xs font-medium">
                      {period.teamName}
                    </span>
                  )}
                </>
              )}
            </TableCell>
            <TableCell className="whitespace-nowrap text-[var(--text-secondary)]">
              {PERIOD_SOURCE_LABELS[period.source]}
            </TableCell>
            <TableCell className="min-w-52">
              <PeriodDateRange period={period} />
              {period.status === "active" && participation?.[period.id] && (
                <MeterBar
                  size="sm"
                  className="mt-1.5"
                  label={
                    period.teamName !== MISSING_NAME
                      ? `${period.sprintName} – ${period.teamName} katılım oranı`
                      : `${period.sprintName} katılım oranı`
                  }
                  percent={
                    participation[period.id].assigned === 0
                      ? 0
                      : (participation[period.id].completed / participation[period.id].assigned) * 100
                  }
                />
              )}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <PeriodStatusBadge status={period.status} />
            </TableCell>
            <TableCell className="w-96 min-w-96">
              <PeriodActions
                period={period}
                canUpdatePeriods={canUpdatePeriods}
                canClosePeriods={canClosePeriods}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** "14.12.2026 → 21.12.2026", with times and length below. */
function PeriodDateRange({ period }: { period: PeriodListItem }) {
  const [startDate, startTime] = formatIstanbulDateTime(period.startsAt).split(" ");
  const [endDate, endTime] = formatIstanbulDateTime(period.endsAt).split(" ");
  const days = periodDurationDays(period);
  return (
    <>
      <div className="text-sm font-semibold whitespace-nowrap">
        {startDate} <span aria-hidden="true">→</span>
        <span className="sr-only">ile</span> {endDate}
      </div>
      <div className="text-xs whitespace-nowrap text-[var(--text-secondary)]">
        {startTime ?? ""} – {endTime ?? ""}
        {days !== null ? ` · ${days} gün` : ""}
      </div>
    </>
  );
}

/** Statuses of a closed period, where the results page has something to show (US 3.1.2). */
const RESULT_STATUSES: ReadonlySet<PeriodListItem["status"]> = new Set(["closed", "approved", "published"]);

/**
 * Questions and assignments links for every period, scoring, weights and levels
 * for all but inventories (US 1.2.1, US 1.2.3 and US 1.3.1 pages; non-draft
 * periods open in read-only mode). Edit
 * and delete for drafts only (US 1.1.3 AC4; the server checks too).
 * Prototype layout: the frequent links and "Süreyi uzat" stay visible on one
 * line; the other links, "Dönemi kapat" and "Sil" sit in the "⋯" menu.
 */
function PeriodActions({
  period,
  canUpdatePeriods,
  canClosePeriods,
}: {
  period: PeriodListItem;
  canUpdatePeriods: boolean;
  canClosePeriods: boolean;
}) {
  // Each row has the same visible texts, so the accessible names say which period.
  const names = periodNames(period);
  const base = `${PERIOD_LIST_PATH}/${period.id}`;
  const linkClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 whitespace-nowrap");
  const ghostLinkClass = cn(buttonVariants({ variant: "ghost", size: "sm" }), "shrink-0 whitespace-nowrap");

  const menuLinks: PeriodRowMenuLink[] = [];
  // An inventory takes its scores from the iteration's question set and has no weights or levels.
  if (!isInventorySource(period.source)) {
    menuLinks.push({
      href: `${base}/puanlama-ayarlari`,
      label: "Puanlama ayarları",
      ariaLabel: `${names.genitive} puanlama ayarları`,
    });
  }
  if (hasPeriodScope(period)) {
    // CU-z8r3federh: dönem kapsamı yalnızca ekibi olan sistem dönemlerinde vardır; sayfa izni ve dönem durumunu kendisi kontrol eder.
    menuLinks.push({ href: `${base}/kapsam`, label: "Kapsam", ariaLabel: `${names.genitive} kapsamı` });
  }
  if (isEditablePeriodStatus(period.status) && period.source !== "peer_import") {
    menuLinks.push({ href: `${base}/duzenle`, label: "Düzenle", ariaLabel: `${names.accusative} düzenle` });
  }

  return (
    <PeriodRowMenu
      links={menuLinks}
      triggerLabel={`${names.genitive} diğer işlemleri`}
      closePeriod={
        // US 1.4.3: close an active period (or draft import) from the menu; stays mounted so the outcome stays visible.
        canClosePeriods
          ? {
              periodId: period.id,
              periodNameAccusative: names.accusative,
              isClosable: isClosablePeriod(period),
              source: period.source,
            }
          : null
      }
      deletePeriod={
        isEditablePeriodStatus(period.status)
          ? { periodId: period.id, periodName: names.nominative, periodNameAccusative: names.accusative }
          : null
      }
    >
      <Link href={`${base}/sorular`} className={linkClass} aria-label={`${names.genitive} soruları`}>
        Sorular
      </Link>
      {isInventorySource(period.source) ? (
        // The import opens an inventory's assignments: who has answers matters, not who rates whom.
        <Link
          href={inventoryAnswersHref(period.id)}
          className={linkClass}
          aria-label={`${names.genitive} cevapları`}
        >
          Cevaplar
        </Link>
      ) : (
        <Link href={`${base}/atamalar`} className={linkClass} aria-label={`${names.genitive} atamaları`}>
          Atamalar
        </Link>
      )}
      {period.status === "draft" && (
        // Prototype "Yayımla": the period is opened from its questions page (StartPeriodButton checks blockers there).
        <Link
          href={`${base}/sorular`}
          className={ghostLinkClass}
          aria-label={`${names.accusative} yayımla (sorular sayfasında)`}
        >
          Yayımla
        </Link>
      )}
      {RESULT_STATUSES.has(period.status) && (
        // US 3.1.2: sonuçlar dönem kapandıktan sonra hesaplanır ve görülür.
        <Link
          href={`${base}/sonuclar`}
          className={ghostLinkClass}
          aria-label={`${names.genitive} sonuçları`}
        >
          Sonuçlar
        </Link>
      )}
      {canUpdatePeriods && period.status === "active" && (
        <ExtendPeriodButton
          periodId={period.id}
          periodName={names.nominative}
          periodNameGenitive={names.genitive}
          currentEndsAt={period.endsAt}
          originalEndsAt={period.originalEndsAt}
        />
      )}
    </PeriodRowMenu>
  );
}

/**
 * How a row's period is named in accessible names and in the delete dialog.
 * With sprint and team: "Sprint 3 – Ekip A dönemi". An imported period may
 * have no names ("—"); then the start date tells the rows apart:
 * "05.12.2026 başlangıçlı dönem" (with the one known name in front, if any).
 */
function periodNames(period: PeriodListItem): {
  nominative: string;
  accusative: string;
  genitive: string;
} {
  const known = [period.sprintName, period.teamName].filter(
    (name) => name !== MISSING_NAME,
  );

  if (known.length === 2) {
    // A sprint and team can have a system period and both inventories.
    const kind = isInventorySource(period.source)
      ? ` ${PERIOD_SOURCE_LABELS[period.source].toLocaleLowerCase("tr")}`
      : "";
    const base = known.join(" – ") + kind;
    return {
      nominative: `${base} dönemi`,
      accusative: `${base} dönemini`,
      genitive: `${base} döneminin`,
    };
  }

  // "DD.MM.YYYY HH:mm" -> "DD.MM.YYYY"
  const startDate = formatIstanbulDateTime(period.startsAt).split(" ")[0];
  const prefix = known.length === 1 ? `${known[0]}, ` : "";
  const base = `${prefix}${startDate} başlangıçlı`;
  return {
    nominative: `${base} dönem`,
    accusative: `${base} dönemi`,
    genitive: `${base} dönemin`,
  };
}

/** Shared label and colour, or a neutral "Bilinmiyor" for bad data. */
function PeriodStatusBadge({ status }: { status: PeriodListStatus }) {
  const { label, variant, className } = getPeriodListStatusMeta(status);
  return (
    <Badge variant={variant} className={className}>
      {label}
    </Badge>
  );
}
