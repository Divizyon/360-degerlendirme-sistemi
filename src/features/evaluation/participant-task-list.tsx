"use client";

// Katılımcının Değerlendirmelerim sayfası (PO'nun kart tasarımı, 23 Aralık): dönem seçimi, süzgeçler ve form kartları.
// Mentor assigned-evaluations-list.tsx'i görür. Kartta durum yazısı yoktur; durum düğmeden ve süzgeçlerden anlaşılır,
// ekran okuyucuya düğmenin adında söylenir.
import { Crown, GraduationCap, Lock, User, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { cn } from "@/lib/utils";

import type { AssignedEvaluationItem, TaskRelation } from "./assigned-evaluations";
import { formatShortDateTime, RELATION_SHORT_LABELS } from "./assigned-evaluations-groups";
import { buildStatusTabs, CURRENT_TASKS_ANCHOR, selectStatusFilter, statusFilterHref, type StatusFilter } from "./current-status-filter";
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
      <PageHeader
        titleId="participant-tasks-heading"
        title="Değerlendirmelerim"
        description="Dolduracağın ve gönderdiğin formlar. Sana yapılanlar Sonuçlarım'da."
        actions={
          selected ? (
            <PeriodSelect
              label="Dönem"
              selectedId={selected.periodId}
              options={periods.map((period) => ({
                id: period.periodId,
                label: period.title,
                description: `${period.isOpen ? "Açık, son gün" : "Kapandı,"} ${formatShortDateTime(period.endsAt)}`,
                href: taskPeriodHref(period.periodId),
              }))}
            />
          ) : null
        }
      />
      {otherLeft > 0 ? (
        <StatusMessage variant="info">Diğer açık dönemlerde {otherLeft} formun daha var. Üstteki Dönem seçiminden açabilirsin.</StatusMessage>
      ) : null}
      <ServerClockProvider serverNow={serverNow} deadlines={items.map((item) => item.periodEndsAt)}>
        {selected ? (
          // Dönem değişince süzgeçler sıfırlanır.
          <PeriodTasks key={selected.periodId} period={selected} statusParam={statusParam} />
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

function PeriodTasks({ period, statusParam }: { period: TaskPeriod; statusParam: string | string[] | null }) {
  const tabs = buildStatusTabs(period.items);
  const [chosenStatus, setStatus] = useState<StatusFilter>(() => selectStatusFilter(tabs, statusParam));
  const [relation, setRelation] = useState<TaskRelation | "">("");
  const [search, setSearch] = useState("");
  const searchId = useId();
  const relationId = useId();

  // Liste yenilenince seçili sekme kalkmış olabilir (ör. "Süresi geçti").
  const status = tabs.some((tab) => tab.filter === chosenStatus) ? chosenStatus : "all";
  const relations = [...new Set(period.items.map((item) => item.relation))];
  // Seçim adreste de durur: sayfa yenilenince ya da bağlantı paylaşılınca kaybolmaz.
  function chooseStatus(filter: StatusFilter) {
    setStatus(filter);
    window.history.replaceState(null, "", statusFilterHref(filter, period.periodId));
  }

  const shown = filterTasks(period.items, { status, relation, search });

  return (
    <Card id={CURRENT_TASKS_ANCHOR} className="scroll-mt-6">
      <CardHeader>
        <CardTitle as="h2" className="flex flex-wrap items-center gap-2.5">
          {period.title}
          <Badge variant={period.isOpen ? "success" : "neutral"}>{period.isOpen ? "Açık" : "Kapandı"}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div role="group" aria-label="Form durumu" className={cn(SEGMENTED_RAIL_CLASS, "flex-wrap")}>
            {tabs.map((tab) => (
              <button
                key={tab.filter}
                type="button"
                aria-pressed={tab.filter === status}
                onClick={() => chooseStatus(tab.filter)}
                className={segmentedButtonClass(tab.filter === status, "min-h-11 tabular-nums")}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
          <div className="flex flex-1 flex-wrap items-end gap-3 sm:flex-none">
            <div className="flex-1 sm:w-52 sm:flex-none">
              <label htmlFor={searchId} className="mb-1 block text-sm font-semibold">
                Kişi ara
              </label>
              <Input
                id={searchId}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Ad soyad yaz"
              />
            </div>
            <div className="flex-1 sm:flex-none">
              <label htmlFor={relationId} className="mb-1 block text-sm font-semibold">
                Tür
              </label>
              <select
                id={relationId}
                value={relation}
                onChange={(event) => setRelation(event.target.value as TaskRelation | "")}
                className="h-[var(--button-height)] w-full cursor-pointer rounded-[var(--radius-field)] bg-[var(--bg-card)] px-3 text-base text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
              >
                <option value="">Tüm türler</option>
                {relations.map((value) => (
                  <option key={value} value={value}>
                    {RELATION_SHORT_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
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

function TaskCard({ item }: { item: AssignedEvaluationItem }) {
  const Icon = RELATION_ICONS[item.relation];
  const relation = RELATION_SHORT_LABELS[item.relation];
  const name = taskName(item);
  const done = item.status === "submitted";
  return (
    <li
      className={cn(
        "flex flex-col justify-between gap-4 rounded-[var(--radius-card)] border bg-[var(--bg-card)] p-4",
        item.status === "draft" ? "border-[var(--accent-default)]" : "border-[var(--border-card)]",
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
        <h3 className="min-w-0 font-sans text-base font-semibold break-words">{name}</h3>
      </div>
      <TaskAction item={item} name={name} />
    </li>
  );
}

function TaskAction({ item, name }: { item: AssignedEvaluationItem; name: string }) {
  if (item.status === "not_completed") {
    return (
      <span
        className={cn(
          buttonVariants({ variant: "ghost" }),
          "pointer-events-none w-full bg-transparent text-[var(--status-error-fg)] shadow-none",
        )}
      >
        <Lock aria-hidden="true" /> {item.statusLabel}
      </span>
    );
  }
  const { label, variant } = (
    {
      assigned: { label: "Başla", variant: "default" },
      draft: { label: "Devam et", variant: "secondary" },
      submitted: { label: "Görüntüle", variant: "ghost" },
    } as const
  )[item.status];
  return (
    <Link
      href={evaluationFormHref(item.id)}
      aria-label={`${label}: ${name}, ${item.statusLabel}`}
      className={buttonVariants({ variant, className: "w-full" })}
    >
      {label}
    </Link>
  );
}
