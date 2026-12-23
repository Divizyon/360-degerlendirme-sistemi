"use client";

// Katılımcının Değerlendirmelerim sayfası (PO'nun kart tasarımı, 23 Aralık): dönem seçimi, süzgeçler ve form kartları.
// Mentor da bu listeyi görür (a8fdf1a). Efe (23 Ara, program ekibi düzeni): açıklama satırı yok; Dönem, Durum, Kişi ve
// Tür tek satırda (satır içi etiket, FilterSelect), altında "3 / 10 form gösteriliyor" ve Filtreleri temizle; süzgeçler
// adreste (?durum=, ?tur=, ?ara=; history.replaceState). Kartın tamamı forma bağlantıdır (RowLink, düğme yok); durum
// kartta küçük bir rozetle yazar.
import { Crown, GraduationCap, Lock, User, Users, type LucideIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useId, type ChangeEvent, type MouseEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { FilterSelect } from "@/components/ui-kit/filter-select";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ROW_LINK_ROW, RowLink } from "@/components/ui-kit/row-link";
import { cn } from "@/lib/utils";

import type { AssignedEvaluationItem, TaskRelation } from "./assigned-evaluations";
import { formatShortDateTime, RELATION_SHORT_LABELS } from "./assigned-evaluations-groups";
import {
  buildStatusTabs,
  CURRENT_TASKS_ANCHOR,
  selectStatusFilter,
  STATUS_FILTER_PARAM,
  statusFilterHref,
  type StatusFilter,
} from "./current-status-filter";
import { evaluationFormHref } from "./form-return";
import { buildTaskPeriods, filterTasks, selectTaskPeriod, taskName, taskPeriodHref, type TaskPeriod } from "./participant-tasks";
import { ServerClockProvider } from "./remaining-time-display";

const RELATION_ICONS: Record<TaskRelation, LucideIcon> = {
  self: User,
  teammate: Users,
  mentor: GraduationCap,
  member_to_mentor: GraduationCap,
  program_team: Crown,
  member_to_program_team: Crown,
};

type ParticipantTaskListProps = {
  items: AssignedEvaluationItem[];
  /** Sayfanın yapıldığı sunucu zamanı; son saat geçince liste yeniden okunur. */
  serverNow: string;
  periodParam?: string | string[] | null;
  statusParam?: string | string[] | null;
};

export function ParticipantTaskList({ items, serverNow, periodParam = null, statusParam = null }: ParticipantTaskListProps) {
  const periods = buildTaskPeriods(items);
  const selected = selectTaskPeriod(periods, periodParam);
  const otherLeft = periods
    .filter((period) => period.isOpen && period.periodId !== selected?.periodId)
    .flatMap((period) => period.items)
    .filter((item) => item.status === "assigned" || item.status === "draft").length;

  return (
    <section className="flex w-full flex-col gap-5" aria-labelledby="participant-tasks-heading">
      <PageHeader titleId="participant-tasks-heading" title="Değerlendirmelerim" />
      {otherLeft > 0 ? (
        <StatusMessage variant="info">
          Diğer açık dönemlerde {otherLeft} formun daha var. Dönem seçiminden açabilirsin.
        </StatusMessage>
      ) : null}
      <ServerClockProvider serverNow={serverNow} deadlines={items.map((item) => item.periodEndsAt)}>
        {selected ? (
          // Dönem değişince süzgeçler sıfırlanır.
          <PeriodTasks key={selected.periodId} period={selected} periods={periods} statusParam={statusParam} />
        ) : (
          <EmptyState
            icon={<Users />}
            title="Henüz formun yok"
            description="Yeni dönem açılınca dolduracağın formlar burada görünür."
          />
        )}
      </ServerClockProvider>
    </section>
  );
}

/** Address parameters of the type and name filters (Durum is STATUS_FILTER_PARAM). */
const RELATION_PARAM = "tur";
const SEARCH_PARAM = "ara";
const ALL = "tum";
// Efe (23 Ara): on phones the labels share a width and every select fills the row; one row from sm up.
const FILTER_BASE =
  "w-full sm:w-auto [&>div]:w-full sm:[&>div]:w-auto [&>div>span:first-child]:w-14 sm:[&>div>span:first-child]:w-auto [&_[data-filter-trigger]]:min-w-0 [&_[data-filter-trigger]]:flex-1 sm:[&_[data-filter-trigger]]:min-w-44 sm:[&_[data-filter-trigger]]:flex-none";
const FILTER_CLASS = `${FILTER_BASE} sm:[&_[data-filter-trigger]]:max-w-72`;
// Dönem may be a little wider (long period names); with Durum, Kişi and Tür it still fits one line at 1440.
const PERIOD_FILTER_CLASS = `${FILTER_BASE} sm:[&_[data-filter-trigger]]:max-w-64`;

function PeriodTasks({
  period,
  periods,
  statusParam,
}: {
  period: TaskPeriod;
  periods: readonly TaskPeriod[];
  statusParam: string | string[] | null;
}) {
  const tabs = buildStatusTabs(period.items);
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams?.toString() ?? "");
  const searchId = useId();
  const relations = [...new Set(period.items.map((item) => item.relation))];

  // The address is the state (the server's value only when the address cannot be read).
  // Liste yenilenince seçili durum kalkmış olabilir (ör. "Süresi geçti"): o zaman "Tümü".
  const status = selectStatusFilter(tabs, searchParams ? params.get(STATUS_FILTER_PARAM) : statusParam);
  const relationParam = params.get(RELATION_PARAM);
  const relation = relations.find((value) => value === relationParam) ?? "";
  const search = (params.get(SEARCH_PARAM) ?? "").slice(0, 100);
  const shown = filterTasks(period.items, { status, relation, search });
  const filtered = status !== "all" || relation !== "" || search.trim() !== "";

  // The address with these filters (the period stays; the anchor brings the list back into view).
  function href(next: { status?: StatusFilter; relation?: TaskRelation | ""; search?: string }): string {
    const base = statusFilterHref(next.status ?? status, period.periodId);
    const [path, anchor] = base.split("#");
    const url = new URL(path!, "http://x");
    const nextRelation = next.relation ?? relation;
    const nextSearch = next.search ?? search;
    if (nextRelation) url.searchParams.set(RELATION_PARAM, nextRelation);
    if (nextSearch.trim()) url.searchParams.set(SEARCH_PARAM, nextSearch);
    return `${url.pathname}${url.search}${anchor ? `#${anchor}` : ""}`;
  }
  const clearHref = href({ status: "all", relation: "", search: "" });

  function onSearch(event: ChangeEvent<HTMLInputElement>) {
    window.history.replaceState(null, "", href({ search: event.target.value }));
  }
  function onClear(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.replaceState(null, "", clearHref);
    const box = document.getElementById(searchId) as HTMLInputElement | null;
    if (box) box.value = "";
  }

  return (
    <Card id={CURRENT_TASKS_ANCHOR} className="scroll-mt-6">
      {/* The period's name and state are on the Dönem select; no repeated title here. */}
      <h2 className="sr-only">{period.title}</h2>
      <CardContent className="flex flex-col gap-4">
        <div role="group" aria-label="Formları süz" className="flex flex-col gap-3">
          {/* Row 1: the selects (Dönem, Durum, Kişi, Tür) on one line at 1440. Row 2: counter and Filtreleri temizle. */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            {/* Another period is another page: its forms come from the server. */}
            <div className={PERIOD_FILTER_CLASS}>
              <FilterSelect
                label="Dönem"
                navigation="page"
                selectedValue={period.periodId}
                options={periods.map((item) => ({
                  value: item.periodId,
                  label: item.title,
                  description: `${item.isOpen ? "Açık, son gün" : "Kapandı,"} ${formatShortDateTime(item.endsAt)}`,
                  href: taskPeriodHref(item.periodId),
                }))}
              />
            </div>
            <div className={FILTER_CLASS}>
              <FilterSelect
                label="Durum"
                selectedValue={status}
                options={tabs.map((tab) => ({
                  value: tab.filter,
                  label: `${tab.label} (${tab.count})`,
                  href: href({ status: tab.filter }),
                }))}
              />
            </div>
            <label className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
              <span className="w-14 shrink-0 text-sm font-semibold text-[var(--text-secondary)] sm:w-auto">Kişi</span>
              <input
                id={searchId}
                type="search"
                defaultValue={search}
                onChange={onSearch}
                placeholder="Ad soyad yaz"
                maxLength={100}
                className="min-h-11 w-full min-w-0 flex-1 rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm shadow-[var(--shadow-rest)] outline-none placeholder:text-[var(--text-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] sm:min-h-10 sm:w-44 sm:flex-none"
              />
            </label>
            {relations.length > 1 && (
              <div className={FILTER_CLASS}>
                <FilterSelect
                  label="Tür"
                  selectedValue={relation || ALL}
                  options={[
                    {
                      value: ALL,
                      label: "Tüm türler",
                      href: href({ relation: "" }),
                    },
                    ...relations.map((value) => ({
                      value,
                      label: RELATION_SHORT_LABELS[value],
                      href: href({ relation: value }),
                    })),
                  ]}
                />
              </div>
            )}
          </div>
          {/* The counter and Filtreleri temizle sit together under the selects (like Sonuçlar), so nothing wraps alone. */}
          <div className="flex items-center justify-between gap-3 sm:justify-start sm:gap-5">
            <p
              role="status"
              aria-live="polite"
              data-task-summary=""
              className="text-sm text-[var(--text-secondary)] tabular-nums"
            >
              {filtered ? `${shown.length} / ${period.items.length} form gösteriliyor` : `${period.items.length} form`}
            </p>
            {filtered && (
              <a href={clearHref} onClick={onClear} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Filtreleri temizle
              </a>
            )}
          </div>
        </div>

        {shown.length > 0 ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-3.5">
            {shown.map((item) => (
              <TaskCard key={item.id} item={item} />
            ))}
          </ul>
        ) : (
          <p role="status" className="py-6 text-[var(--text-secondary)]">
            Eşleşen form yok. Süzgeci değiştir.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Each status's badge on the card (the shared task status colours). */
const STATUS_BADGE: Record<AssignedEvaluationItem["status"], "neutral" | "warning" | "success" | "error"> = {
  assigned: "neutral",
  draft: "warning",
  submitted: "success",
  not_completed: "error",
};
/** What opening the card does, for the link's accessible name. */
const OPEN_LABEL: Record<Exclude<AssignedEvaluationItem["status"], "not_completed">, string> = {
  assigned: "Başla",
  draft: "Devam et",
  submitted: "Görüntüle",
};

function TaskCard({ item }: { item: AssignedEvaluationItem }) {
  const Icon = RELATION_ICONS[item.relation];
  const relation = RELATION_SHORT_LABELS[item.relation];
  const name = taskName(item);
  const done = item.status === "submitted";
  const locked = item.status === "not_completed";
  return (
    <li
      data-task-card=""
      className={cn(
        "flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border bg-[var(--bg-card)] p-4 transition-colors",
        item.status === "draft" ? "border-[var(--accent-default)]" : "border-[var(--border-card)]",
        !locked && cn(ROW_LINK_ROW, "hover:bg-[var(--bg-muted)]"),
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          title={relation}
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)]",
            done && "opacity-70",
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
          <span className="sr-only">{relation}</span>
        </span>
        <h3 className="min-w-0 font-sans text-base font-semibold break-words">
          {locked ? (
            name
          ) : (
            // The whole card opens the form (RowLink); its name says what happens.
            <RowLink
              href={evaluationFormHref(item.id)}
              aria-label={`${OPEN_LABEL[item.status as keyof typeof OPEN_LABEL]}: ${name}, ${item.statusLabel}`}
            >
              {name}
            </RowLink>
          )}
        </h3>
      </div>
      <span className="flex items-center gap-1.5">
        {locked && <Lock aria-hidden="true" className="size-3.5 text-[var(--status-error-fg)]" />}
        <Badge variant={STATUS_BADGE[item.status]}>{item.statusLabel}</Badge>
      </span>
    </li>
  );
}
