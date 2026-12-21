"use client";

import {
  ArrowLeft,
  CircleCheck,
  ClipboardList,
  Clock,
  ListChecks,
  SearchX,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatIstanbulDateTime } from "@/features/period/date-time";
import { selectClassName } from "@/features/period/form-styles";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ProgressRing } from "@/components/ui-kit/progress-ring";
import { SEGMENTED_RAIL_CLASS } from "@/lib/ui-kit/segmented";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import {
  splitRaterTypeCompletion,
  type CompletionStatusFilter,
  type SelectablePeriod,
} from "./completion";
import { formatReminderDateTime } from "./reminders";
import {
  SendBulkReminderButton,
  type BulkReminderFeedback,
} from "./send-bulk-reminder-button";
import { SendReminderButton } from "./send-reminder-button";
import {
  formatStandaloneRemainingLabel,
  type StandaloneCompletionData,
  type StandalonePeriodDetail,
  type StandalonePeriodSummary,
} from "./standalone-completion";

function buildStandaloneListHref(selectedIterationId: string | null): string {
  return selectedIterationId
    ? `/ilerleme?gorunum=bagimsiz&donem=${encodeURIComponent(selectedIterationId)}`
    : "/ilerleme?gorunum=bagimsiz";
}

function buildStandaloneDetailHref(listHref: string, periodId: string): string {
  return `${listHref}&degerlendirme=${encodeURIComponent(periodId)}`;
}

function rateBadgeVariant(percent: number): "success" | "error" | "warning" {
  if (percent >= 100) return "success";
  if (percent < 60) return "error";
  return "warning";
}

export function StandaloneCompletionView({
  data,
  viewTabs,
}: {
  data: StandaloneCompletionData;
  viewTabs?: React.ReactNode;
}) {
  const router = useRouter();
  const description =
    "Sprinte bağlı olmayan değerlendirmelerin anlık tamamlanma durumu.";

  const selectedIterationId = data.selectedIteration?.id ?? null;
  const listHref = buildStandaloneListHref(selectedIterationId);

  function goToIteration(nextIterationId: string) {
    router.push(
      `/ilerleme?gorunum=bagimsiz&donem=${encodeURIComponent(nextIterationId)}`,
    );
  }

  return (
    <section className="space-y-6" aria-labelledby="overall-completion-heading">
      <PageHeader
        title="Değerlendirme takibi"
        titleId="overall-completion-heading"
        description={description}
        actions={
          data.iterations.length > 0 && data.selectedIteration ? (
            <StandalonePeriodPicker
              iterations={data.iterations}
              selectedId={data.selectedIteration.id}
              onSelect={goToIteration}
            />
          ) : undefined
        }
      />

      {viewTabs}

      {data.periods.length === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title="Sprintten bağımsız değerlendirme bulunmuyor"
          description="Takip edilecek sprintten bağımsız açık veya geçmiş değerlendirme dönemi yok. Mevcut veri modelinde sistem içi değerlendirme dönemleri bir sprint ve ekibe bağlı açılır."
        />
      ) : data.selectedDetail ? (
        <StandaloneDetailSection detail={data.selectedDetail} listHref={listHref} />
      ) : (
        <StandaloneListSection
          periods={data.periods}
          getDetailHref={(periodId) => buildStandaloneDetailHref(listHref, periodId)}
        />
      )}
    </section>
  );
}

function StandalonePeriodPicker({
  iterations,
  selectedId,
  onSelect,
}: {
  iterations: readonly SelectablePeriod[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return iterations.length <= 4 ? (
    <div
      role="group"
      aria-label="Program dönemi seçin"
      className={SEGMENTED_RAIL_CLASS}
    >
      {iterations.map((iteration) => {
        const selected = iteration.id === selectedId;
        return (
          <button
            key={iteration.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(iteration.id)}
            className={cn(
              "cursor-pointer rounded-[var(--radius-button)] px-3.5 py-1.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
              selected
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--accent-default)_18%,transparent)] hover:text-[var(--text-primary)]",
            )}
          >
            {iteration.title}
            <small className="block text-[11px] font-medium text-[var(--text-secondary)]">
              {iteration.statusLabel}
            </small>
          </button>
        );
      })}
    </div>
  ) : (
    <div className="space-y-1.5">
      <label htmlFor="standalone-iteration-select" className="block text-sm font-medium">
        Program dönemi
      </label>
      <select
        id="standalone-iteration-select"
        aria-label="Program dönemi seçin"
        value={selectedId}
        onChange={(event) => onSelect(event.target.value)}
        className={cn(selectClassName, "min-w-56")}
      >
        {iterations.map((iteration) => (
          <option key={iteration.id} value={iteration.id}>
            {iteration.title} ({iteration.statusLabel})
          </option>
        ))}
      </select>
    </div>
  );
}

function StandaloneListSection({
  periods,
  getDetailHref,
}: {
  periods: readonly StandalonePeriodSummary[];
  getDetailHref: (periodId: string) => string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Sprintten bağımsız değerlendirmeler</CardTitle>
        <CardDescription>
          Sprinte bağlı olmadan açılan veya aktarılan değerlendirmeler.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableCaption className="sr-only">
            Sprintten bağımsız değerlendirmeler listesi
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Değerlendirme</TableHead>
              <TableHead scope="col">Kimler dolduracak</TableHead>
              <TableHead scope="col" className="min-w-44">
                Tamamlanma oranı
              </TableHead>
              <TableHead scope="col">Tarih / Kalan süre</TableHead>
              <TableHead scope="col" numeric className="w-px whitespace-nowrap">
                İşlem
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {periods.map((period) => {
              const { percent, completed, assigned } = period.completion;
              const belowFull = percent !== null && percent < 100;
              const href = getDetailHref(period.id);
              return (
                <TableRow key={period.id}>
                  <TableCell className="whitespace-normal">
                    <div className="space-y-1">
                      <Link
                        href={href}
                        className="font-semibold text-[var(--text-primary)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
                      >
                        {period.title}
                      </Link>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={period.status === "active" ? "info" : "neutral"}
                        >
                          {period.statusLabel}
                        </Badge>
                        {period.source !== "system" && (
                          <span className="text-xs text-muted-foreground">
                            {period.sourceLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <p className="text-sm">
                      {period.audienceLabels.length > 0
                        ? period.audienceLabels.join(", ")
                        : "—"}
                    </p>
                    {period.raterCount > 0 && (
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {period.raterCount} kişi
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    {percent === null ? (
                      <Badge variant="neutral">{SYSTEM_MESSAGES.noAssignments}</Badge>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <Badge variant={rateBadgeVariant(percent)}>
                            %{percent}
                          </Badge>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {completed}/{assigned}
                          </span>
                        </div>
                        <MeterBar
                          size="sm"
                          percent={percent}
                          color={belowFull ? undefined : "var(--status-success-fg)"}
                        />
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <p className="text-sm tabular-nums">
                      {formatIstanbulDateTime(period.startsAt)} →{" "}
                      {formatIstanbulDateTime(period.endsAt)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatStandaloneRemainingLabel(period)}
                    </p>
                  </TableCell>
                  <TableCell numeric className="w-px whitespace-nowrap">
                    <Link
                      href={href}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      Detay
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

const STANDALONE_STATUS_FILTERS: readonly {
  value: CompletionStatusFilter;
  label: string;
}[] = [
  { value: "all", label: "Tümü" },
  { value: "completed", label: "Doldurdu" },
  { value: "not_completed", label: "Doldurmadı" },
];

function StandaloneDetailSection({
  detail,
  listHref,
}: {
  detail: StandalonePeriodDetail;
  listHref: string;
}) {
  const { period, people, completedPeopleCount, pendingPeopleCount } = detail;
  const [personQuery, setPersonQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CompletionStatusFilter>("all");
  const [bulkFeedback, setBulkFeedback] = useState<
    (BulkReminderFeedback & { periodId: string }) | null
  >(null);

  const canSendReminder = period.status === "active";
  const hasEligiblePerson = people.some((person) => person.canRemind);
  const activeBulkFeedback =
    bulkFeedback?.periodId === period.id ? bulkFeedback : null;

  const normalizedQuery = personQuery.trim().toLocaleLowerCase("tr");
  const filteredPeople = people.filter((person) => {
    if (
      normalizedQuery &&
      !person.userName.toLocaleLowerCase("tr").includes(normalizedQuery)
    ) {
      return false;
    }
    if (statusFilter === "completed" && !person.isDone) return false;
    if (statusFilter === "not_completed" && person.isDone) return false;
    return true;
  });

  const filtersActive = normalizedQuery !== "" || statusFilter !== "all";
  const { percent, assigned, completed, remaining } = period.completion;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={listHref}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "inline-flex items-center gap-1.5",
          )}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Listeye dön
        </Link>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-8">
          <ProgressRing
            percent={percent ?? 0}
            label="Değerlendirme tamamlama oranı"
          >
            <div>
              <p className="font-heading text-display font-semibold tabular-nums">
                {percent === null ? "—" : `%${percent}`}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {completed}/{assigned} görev
              </p>
            </div>
          </ProgressRing>

          <div className="min-w-[260px] flex-1 space-y-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <CardTitle as="h2" className="text-xl">
                  {period.title}
                </CardTitle>
                <Badge variant={period.status === "active" ? "info" : "neutral"}>
                  {period.statusLabel}
                </Badge>
                {period.source !== "system" && (
                  <Badge variant="neutral">{period.sourceLabel}</Badge>
                )}
              </div>
              <CardDescription className="tabular-nums">
                {formatIstanbulDateTime(period.startsAt)} →{" "}
                {formatIstanbulDateTime(period.endsAt)} ·{" "}
                {formatStandaloneRemainingLabel(period)}
              </CardDescription>
              <p className="text-sm text-muted-foreground">
                Kimler dolduracak:{" "}
                <span className="text-[var(--text-primary)]">
                  {period.audienceLabels.length > 0
                    ? period.audienceLabels.join(", ")
                    : "—"}
                </span>
                {period.raterCount > 0 ? ` (${period.raterCount} kişi)` : ""}
              </p>
              {percent === null && (
                <p className="text-sm font-medium text-muted-foreground">
                  {SYSTEM_MESSAGES.noAssignments}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <KpiCard
                variant="inset"
                label="Atanan"
                value={assigned}
                icon={<ListChecks />}
                tone="accent"
              />
              <KpiCard
                variant="inset"
                label="Tamamlanan"
                value={completed}
                icon={<CircleCheck />}
                tone="success"
              />
              <KpiCard
                variant="inset"
                label="Kalan"
                value={remaining}
                icon={<Clock />}
                tone="info"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <section
        className="space-y-4"
        aria-labelledby="standalone-people-heading"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-4 sm:flex-nowrap">
            <div className="min-w-0">
              <h2 id="standalone-people-heading">Kişi bazında tamamlanma</h2>
              <p className="max-w-[65ch] text-sm text-muted-foreground tabular-nums">
                {completedPeopleCount} kişi doldurdu · {pendingPeopleCount} kişi
                bekliyor
              </p>
            </div>
            {canSendReminder && hasEligiblePerson && (
              <SendBulkReminderButton
                periodId={period.id}
                onFeedback={(next) =>
                  setBulkFeedback(next ? { ...next, periodId: period.id } : null)
                }
              />
            )}
          </div>

          {activeBulkFeedback && (
            <StatusMessage variant={activeBulkFeedback.kind} className="w-full">
              {activeBulkFeedback.message}
            </StatusMessage>
          )}
        </div>

        {people.length === 0 ? (
          <EmptyState
            icon={<Users />}
            titleAs="h3"
            title="Atanmış kişi bulunmuyor"
            description="Bu değerlendirmede henüz görev atanmış kişi yok."
          />
        ) : (
          <>
            <div
              role="search"
              aria-label="Kişi filtreleri"
              className="flex flex-wrap items-end justify-between gap-4"
            >
              <div className="w-full max-w-xs space-y-1.5">
                <label
                  htmlFor="standalone-filter-person"
                  className="block text-sm font-semibold"
                >
                  Kişi
                </label>
                <Input
                  id="standalone-filter-person"
                  type="search"
                  placeholder="İsimle ara"
                  value={personQuery}
                  onChange={(event) => setPersonQuery(event.target.value)}
                />
              </div>

              <fieldset className="space-y-1.5">
                <legend className="mb-1.5 text-sm font-semibold">Durum</legend>
                <div className="flex flex-wrap items-center gap-2">
                  {STANDALONE_STATUS_FILTERS.map((item) => (
                    <Chip
                      key={item.value}
                      selected={statusFilter === item.value}
                      onClick={() => setStatusFilter(item.value)}
                    >
                      {item.label}
                    </Chip>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p
                role="status"
                className="text-sm text-muted-foreground tabular-nums"
              >
                {filteredPeople.length} kişi gösteriliyor
              </p>
              {filtersActive && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPersonQuery("");
                    setStatusFilter("all");
                  }}
                >
                  Filtreleri temizle
                </Button>
              )}
            </div>

            {filteredPeople.length === 0 ? (
              <EmptyState
                icon={<SearchX />}
                titleAs="h3"
                title="Filtreye uyan kişi yok"
                description="Filtreleri değiştirin ya da temizleyin."
              />
            ) : (
              <Card>
                <CardContent>
                  <Table>
                    <TableCaption className="sr-only">
                      {period.title} kişi bazında tamamlanma durumu
                    </TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">Kişi</TableHead>
                        <TableHead scope="col">Durum</TableHead>
                        <TableHead scope="col">Tamamlanan</TableHead>
                        <TableHead scope="col">Tamamlanmayan</TableHead>
                        <TableHead
                          scope="col"
                          numeric
                          className="whitespace-normal"
                        >
                          Gönderilen / Toplam
                        </TableHead>
                        <TableHead scope="col">Son hatırlatma</TableHead>
                        {canSendReminder && (
                          <TableHead
                            scope="col"
                            numeric
                            className="w-px whitespace-nowrap"
                          >
                            İşlem
                          </TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPeople.map((person) => {
                        const split = splitRaterTypeCompletion(person.byRaterType);
                        return (
                          <TableRow key={person.userId}>
                            <TableCell className="whitespace-normal">
                              <p className="font-medium">{person.userName}</p>
                              {person.teamName && (
                                <p className="text-xs text-muted-foreground">
                                  {person.teamName}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge
                                variant={person.isDone ? "success" : "warning"}
                              >
                                {person.isDone ? "Doldurdu" : "Doldurmadı"}
                              </Badge>
                            </TableCell>
                            <TableCell className="max-w-48 whitespace-normal">
                              <RaterTypeList items={split.completed} />
                            </TableCell>
                            <TableCell className="max-w-48 whitespace-normal">
                              <RaterTypeList items={split.notCompleted} />
                            </TableCell>
                            <TableCell numeric>
                              {person.completed}/{person.total}
                            </TableCell>
                            <TableCell className="whitespace-normal text-sm text-muted-foreground tabular-nums">
                              {formatReminderDateTime(person.lastRemindedAt)}
                            </TableCell>
                            {canSendReminder && (
                              <TableCell
                                numeric
                                className="w-px whitespace-nowrap"
                              >
                                {person.canRemind ? (
                                  <SendReminderButton
                                    periodId={period.id}
                                    userId={person.userId}
                                    userName={person.userName}
                                  />
                                ) : (
                                  "—"
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function RaterTypeList({ items }: { items: readonly string[] }) {
  if (items.length === 0) return "—";
  return (
    <ul className="space-y-0.5 text-sm">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
