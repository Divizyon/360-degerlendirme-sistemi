import Link from "next/link";
import { ArrowRight, Check, Clock, Eye, Lock, Pencil, VenetianMask } from "lucide-react";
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
import { KpiCard } from "@/features/ui-kit/kpi-card";
import { MeterBar } from "@/features/ui-kit/meter-bar";
import { PageHeader } from "@/features/ui-kit/page-header";
import { ProgressRing } from "@/features/ui-kit/progress-ring";
import { TONE_ICON_CLASSES, type Tone } from "@/features/ui-kit/tones";

import type {
  AssignedEvaluationItem,
  AssignedEvaluationsSummary,
  DbRaterType,
  EvaluationTaskStatus,
} from "./assigned-evaluations";
import {
  formatShortDateTime,
  formatTimeLeft,
  groupAssignedEvaluations,
  initials,
  isAnonymousRelation,
  taskPercent,
} from "./assigned-evaluations-groups";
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
const RELATION_TONES: Record<DbRaterType, Tone> = {
  self: "accent",
  teammate: "success",
  mentor: "info",
  member_to_mentor: "info",
  program_team: "warning",
  member_to_program_team: "warning",
};

/** Prototipteki kısa ilişki adları. */
const RELATION_SHORT_LABELS: Record<DbRaterType, string> = {
  self: "Öz değerlendirme",
  teammate: "Akran",
  mentor: "Mentor → üye",
  member_to_mentor: "Üye → mentor",
  program_team: "Program ekibi → üye",
  member_to_program_team: "Üye → program ekibi",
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
  const openTasks = current.filter((i) => i.status === "assigned" || i.status === "draft");
  const currentPeriod = current[0] ?? null;
  const nowMs = Date.parse(serverNow);

  return (
    <section className="w-full space-y-6" aria-labelledby="assigned-evaluations-heading">
      <PageHeader
        titleId="assigned-evaluations-heading"
        title="Değerlendirmelerim"
        description="Bu dönem doldurman gereken değerlendirmeler. Akran ve üye → mentor / program ekibi değerlendirmelerin anonimdir."
      />

      {banner}

      <ServerClockProvider
        serverNow={serverNow}
        deadlines={summary.items.map((item) => item.periodEndsAt)}
      >
        {currentPeriod ? (
          <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
            <div className="flex flex-wrap items-center gap-7 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-6">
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
                  <h2 className="text-h3">{currentPeriod.periodTitle}</h2>
                  <Badge variant="info">Açık</Badge>
                </div>
                <p className="mb-4 text-sm text-[var(--text-secondary)] tabular-nums">
                  {currentPeriod.periodStartsAt
                    ? `${formatShortDateTime(currentPeriod.periodStartsAt)} → `
                    : ""}
                  {formatShortDateTime(currentPeriod.periodEndsAt)}
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  <KpiCard variant="inset" tone="neutral" icon={<Clock />} label="Bekliyor" value={counts.assigned} />
                  <KpiCard variant="inset" tone="warning" icon={<Pencil />} label="Devam ediyor" value={counts.draft} />
                  <KpiCard variant="inset" tone="success" icon={<Check />} label="Tamamlandı" value={counts.submitted} />
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-[var(--bg-inverse)] p-6 text-[var(--text-on-inverse)]">
              <div
                aria-hidden="true"
                className="absolute -top-10 -right-10 size-44 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent-default)_35%,transparent),transparent_70%)]"
              />
              <p className="text-sm opacity-75">Dönemin kapanmasına</p>
              <p className="my-1.5 font-heading text-5xl font-extrabold text-[var(--accent-on-inverse)]">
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

        <div id="gorevler" className="scroll-mt-6">
          <h2 className="mt-8 mb-3.5 text-h2">Bu dönem</h2>
          {current.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title="Açık dönemde görevin yok"
              description="Yeni dönem açıldığında değerlendirme görevlerin burada görünecek."
            />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {current.map((item) => (
                <TaskCard key={item.id} item={item} />
              ))}
            </ul>
          )}
        </div>

        <h2 className="mt-8 mb-3.5 text-h2">Geçmiş dönemler</h2>
        {past.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Henüz geçmiş dönem görevin yok.</p>
        ) : (
          // Prototype .tblwrap: the table sits in its own bordered card.
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Değerlendirilen</TableHead>
                  <TableHead>İlişki</TableHead>
                  <TableHead>Dönem</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>
                    <span className="sr-only">İşlem</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {past.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <span className="flex items-center gap-2.5">
                        <Avatar name={item.rateeName} small />
                        <b className="font-semibold">{rateeLabel(item)}</b>
                      </span>
                    </TableCell>
                    <TableCell>
                      <RelationTag relation={item.relation} />
                    </TableCell>
                    <TableCell className="text-[var(--text-secondary)]">{item.periodTitle}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE_VARIANTS[item.status]}>{item.statusLabel}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {item.status === "submitted" ? (
                        <Link
                          href={`/degerlendirmeler/${item.id}`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          <Eye aria-hidden="true" /> Görüntüle
                        </Link>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </ServerClockProvider>
    </section>
  );
}

function rateeLabel(item: AssignedEvaluationItem): string {
  return item.relation === "self" ? "Kendin" : item.rateeName;
}

function RelationTag({ relation }: { relation: DbRaterType }) {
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

function TaskCard({ item }: { item: AssignedEvaluationItem }) {
  const percent = taskPercent(item);
  const href = `/degerlendirmeler/${item.id}`;
  return (
    <li className="flex flex-col gap-3.5 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[18px] shadow-[var(--shadow-card)]">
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
          <h3 className="truncate font-sans text-base font-semibold">{rateeLabel(item)}</h3>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {item.progress ? `${item.progress.total} soru` : "—"}
          </p>
        </div>
      </div>
      <MeterBar
        percent={percent}
        color={item.status === "submitted" ? "var(--status-success-fg)" : undefined}
      />
      <div className="flex items-center justify-between gap-2">
        <Badge variant={STATUS_BADGE_VARIANTS[item.status]}>{item.statusLabel}</Badge>
        {item.status === "submitted" ? (
          <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Eye aria-hidden="true" /> Görüntüle
          </Link>
        ) : item.status === "not_completed" ? (
          <span
            aria-disabled="true"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "pointer-events-none opacity-50")}
          >
            <Lock aria-hidden="true" /> Kilitli
          </span>
        ) : (
          <Link
            href={href}
            className={buttonVariants({ variant: item.status === "draft" ? "default" : "outline", size: "sm" })}
          >
            {item.status === "draft" ? "Devam et" : "Başla"} <ArrowRight aria-hidden="true" />
          </Link>
        )}
      </div>
    </li>
  );
}
