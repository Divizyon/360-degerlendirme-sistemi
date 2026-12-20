"use client";

// Team detail page under "Genel bakış" (Efe rev35): one team of the selected period, in tabs.
// The tabs change the address (?sekme=) without reloading the page.
import {
  ArrowLeft,
  ChevronDown,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  MessageSquareQuote,
  MessagesSquare,
  SearchX,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ANONYMOUS_RATER_TYPES, ANONYMITY_NOTICES } from "@/features/period/anonymity-notice";
import { formatIstanbulDateTime } from "@/features/period/date-time";
import { selectClassName } from "@/features/period/form-styles";
import { MeterBar } from "@/features/ui-kit/meter-bar";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/features/ui-kit/segmented";
import { RATER_TYPE_LABELS, RATER_TYPES, type RaterType } from "@/lib/rater-types";
import { ASSIGNMENT_STATUS_META } from "@/lib/status-labels";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";
import { cn } from "@/lib/utils";

import { RATER_TYPE_CHART_COLORS } from "./completion-overview";
import { ParticipantCompletionSection } from "./overall-completion-view";
import {
  ASSIGNMENT_SORT_LABELS,
  ASSIGNMENT_STATUS_FILTER_LABELS,
  filterAssignmentRows,
  squadRolesIn,
  toAssignmentRows,
  type AssignmentSort,
  type AssignmentStatusFilter,
} from "./team-assignments";
import { personDetailRelations, type RaterTasksByUser } from "./rater-tasks";
import { isSquadRole, SQUAD_ROLE_LABELS, SQUAD_ROLES, type SquadRole } from "./squad-roles";
import {
  periodLengthDays,
  RATER_TYPE_DESCRIPTIONS,
  TEAM_DETAIL_TAB_LABELS,
  TEAM_DETAIL_TABS,
  teamDetailPath,
  type TeamDetail,
  type TeamDetailTab,
} from "./team-detail";

const RATER_TYPE_ICONS: Record<RaterType, typeof UserRound> = {
  self: UserRound,
  teammate: UsersRound,
  mentor: GraduationCap,
  member_to_mentor: MessageSquareQuote,
  program_team: ClipboardCheck,
  member_to_program_team: MessagesSquare,
};

type TeamDetailViewProps = {
  detail: TeamDetail;
  initialTab: TeamDetailTab;
  /** Whole days left while the period is open; null otherwise. */
  daysLeft: number | null;
  /** Period-wide actions (reminder, extend, close), built by the page. */
  actions?: ReactNode;
  /** Participant id → squad role (rev41); empty when the column is not in the database. */
  squadRoles?: Readonly<Record<string, SquadRole>>;
  /** Participant id → whom they evaluate, with task status (rev43); empty when not read. */
  raterTasks?: RaterTasksByUser;
};

export function TeamDetailView({ detail, initialTab, daysLeft, actions, squadRoles, raterTasks }: TeamDetailViewProps) {
  const { period, team, teamKey } = detail;
  const [tab, setTab] = useState<TeamDetailTab>(initialTab);
  const baseId = useId();

  function selectTab(next: TeamDetailTab) {
    setTab(next);
    // Address only: the data is already on the page, so nothing is fetched again.
    window.history.replaceState(null, "", teamDetailPath(teamKey, period.id, next));
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TEAM_DETAIL_TABS.indexOf(tab);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = TEAM_DETAIL_TABS[(index + step + TEAM_DETAIL_TABS.length) % TEAM_DETAIL_TABS.length]!;
    selectTab(next);
    document.getElementById(`${baseId}-tab-${next}`)?.focus();
  }

  return (
    <section className="space-y-6" aria-labelledby={`${baseId}-title`}>
      <div className="space-y-3">
        <Link
          href={`/genel-bakis?donem=${encodeURIComponent(period.id)}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Genel bakış
        </Link>
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0">
            <h1 id={`${baseId}-title`}>{team.teamName}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--text-secondary)]">
              <span>{period.title}</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatIstanbulDateTime(period.startsAt)}
                {period.endsAt ? ` → ${formatIstanbulDateTime(period.endsAt)}` : ""}
              </span>
              <Badge variant={period.status === "active" ? "info" : "neutral"}>{period.statusLabel}</Badge>
            </p>
          </div>
          {actions ? <div className="ml-auto flex flex-col items-end gap-1.5">{actions}</div> : null}
        </div>
      </div>

      <div role="tablist" aria-label="Ekip detayı" className={`${SEGMENTED_RAIL_CLASS} max-w-full flex-wrap`}>
        {TEAM_DETAIL_TABS.map((key) => (
          <button
            key={key}
            id={`${baseId}-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`${baseId}-panel`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => selectTab(key)}
            onKeyDown={onTabKeyDown}
            className={segmentedButtonClass(tab === key)}
          >
            {TEAM_DETAIL_TAB_LABELS[key]}
          </button>
        ))}
      </div>

      <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === "degerlendirmeler" && <EvaluationsTab detail={detail} daysLeft={daysLeft} />}
        {tab === "atamalar" && <AssignmentsTab detail={detail} squadRoles={squadRoles} raterTasks={raterTasks} />}
        {tab === "formlar" && <FormsTab detail={detail} />}
        {tab === "tamamlanma" && <CompletionTab detail={detail} />}
        {tab === "sure" && <TimeAndRulesTab detail={detail} daysLeft={daysLeft} />}
      </div>
    </section>
  );
}

function EvaluationsTab({ detail, daysLeft }: { detail: TeamDetail; daysLeft: number | null }) {
  const { period, team, byRaterType, participantCount } = detail;
  const { completion } = team;
  const lengthDays = periodLengthDays(period.startsAt, period.endsAt);

  return (
    <div className="grid gap-5 lg:grid-cols-3 lg:items-start">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle as="h2">Bu dönemin değerlendirmeleri</CardTitle>
          <CardDescription>Bu ekibin görevleri, ilişki türüne göre: tamamlanan / atanan</CardDescription>
        </CardHeader>
        <CardContent>
          {byRaterType.length === 0 ? (
            <p className="text-sm text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
          ) : (
            <ul className="divide-y divide-[var(--border-default)]">
              {byRaterType.map((item) => {
                const Icon = RATER_TYPE_ICONS[item.raterType];
                const percent = (item.completed / item.total) * 100;
                return (
                  <li key={item.raterType} className="flex flex-wrap items-center gap-4 py-3.5">
                    <span
                      aria-hidden="true"
                      className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-card)] bg-[var(--bg-muted)] text-[var(--text-primary)]"
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-40 flex-1">
                      <p className="font-semibold">{RATER_TYPE_LABELS[item.raterType]}</p>
                      <p className="text-sm text-muted-foreground">{RATER_TYPE_DESCRIPTIONS[item.raterType]}</p>
                    </div>
                    <div className="w-full min-w-40 sm:w-56">
                      <div className="mb-1 flex justify-between gap-2 text-sm tabular-nums">
                        <span className="text-muted-foreground">%{Math.round(percent)}</span>
                        <span className="font-semibold">
                          {item.completed}/{item.total}
                        </span>
                      </div>
                      <MeterBar
                        size="sm"
                        percent={percent}
                        color={RATER_TYPE_CHART_COLORS[item.raterType]}
                        label={`${RATER_TYPE_LABELS[item.raterType]} tamamlanma oranı`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Sprint bilgisi</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-[var(--border-default)] text-sm">
            <InfoRow label="Dönem" value={period.title} />
            <InfoRow label="Durum" value={period.statusLabel} />
            <InfoRow label="Ekip" value={team.teamName} />
            <InfoRow label="Başlangıç" value={formatIstanbulDateTime(period.startsAt)} />
            {period.endsAt && <InfoRow label="Bitiş" value={formatIstanbulDateTime(period.endsAt)} />}
            {lengthDays !== null && <InfoRow label="Süre" value={`${lengthDays} gün`} />}
            {daysLeft !== null && <InfoRow label="Kalan süre" value={daysLeft === 0 ? "Bugün bitiyor" : `${daysLeft} gün`} />}
            <InfoRow label="Katılımcı" value={`${participantCount} kişi`} />
            <InfoRow label="Toplam görev" value={completion.assigned} />
            <InfoRow label="Tamamlanan" value={completion.completed} />
            <InfoRow label="Kalan görev" value={completion.remaining} />
            <InfoRow label="Tamamlanma" value={completion.percent === null ? "—" : `%${completion.percent}`} />
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function AssignmentsTab({
  detail,
  squadRoles = {},
  raterTasks = {},
}: {
  detail: TeamDetail;
  squadRoles?: Readonly<Record<string, SquadRole>>;
  raterTasks?: RaterTasksByUser;
}) {
  const { period, team, group } = detail;
  // One person open at a time (rev43); clicking the open one closes it.
  const [openId, setOpenId] = useState<string | null>(null);
  const people = new Map((group?.participants ?? []).map((person) => [person.userId, person]));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<AssignmentStatusFilter>("all");
  const [sort, setSort] = useState<AssignmentSort>("progress-asc");
  const fieldId = useId();
  const [squadRole, setSquadRole] = useState<SquadRole | null>(null);
  const allRows = toAssignmentRows(group?.participants ?? [], squadRoles);
  const roleOptions = squadRolesIn(allRows, SQUAD_ROLES);
  const rows = filterAssignmentRows(allRows, { query, status, sort, squadRole });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle as="h2">Atamalar</CardTitle>
          <CardDescription>
            {team.teamName} ekibindeki katılımcıların görevleri: kaç görev atandı, kaçı bitti.
            Görev eklemek ya da kaldırmak için dönemin atama sayfasını aç (tüm dönem).
          </CardDescription>
        </div>
        <Link
          href={`/donemler/${encodeURIComponent(period.id)}/atamalar`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ExternalLink aria-hidden="true" />
          Dönemin atamaları
        </Link>
      </CardHeader>
      <CardContent className="space-y-5">
        {allRows.length === 0 ? (
          <EmptyState
            icon={<UsersRound />}
            titleAs="h3"
            title="Atanmış görev yok"
            description="Bu ekipte bu dönem için değerlendirme görevi atanmış katılımcı bulunmuyor."
          />
        ) : (
          <>
            <div role="search" aria-label="Atama filtreleri" className="flex flex-wrap items-end gap-4">
              <div className="min-w-56 flex-1 space-y-1.5 sm:max-w-xs">
                <label htmlFor={`${fieldId}-q`} className="block text-sm font-semibold">
                  Kişi
                </label>
                <Input
                  id={`${fieldId}-q`}
                  type="search"
                  placeholder="İsimle ara"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${fieldId}-sort`} className="block text-sm font-semibold">
                  Sıralama
                </label>
                <select
                  id={`${fieldId}-sort`}
                  value={sort}
                  onChange={(event) => setSort(event.target.value as AssignmentSort)}
                  className={selectClassName}
                >
                  {(Object.keys(ASSIGNMENT_SORT_LABELS) as AssignmentSort[]).map((key) => (
                    <option key={key} value={key}>
                      {ASSIGNMENT_SORT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              {roleOptions.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor={`${fieldId}-role`} className="block text-sm font-semibold">
                    Rol
                  </label>
                  <select
                    id={`${fieldId}-role`}
                    value={squadRole ?? ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSquadRole(isSquadRole(value) ? value : null);
                    }}
                    className={selectClassName}
                  >
                    <option value="">Tüm roller</option>
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>
                        {SQUAD_ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <fieldset className="space-y-1.5">
                <legend className="mb-1.5 text-sm font-semibold">Durum</legend>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ASSIGNMENT_STATUS_FILTER_LABELS) as AssignmentStatusFilter[]).map((key) => (
                    <Chip key={key} selected={status === key} onClick={() => setStatus(key)}>
                      {ASSIGNMENT_STATUS_FILTER_LABELS[key]}
                    </Chip>
                  ))}
                </div>
              </fieldset>
            </div>

            <p role="status" className="text-sm text-muted-foreground tabular-nums">
              {rows.length} katılımcı gösteriliyor
            </p>

            {rows.length === 0 ? (
              <EmptyState
                icon={<SearchX />}
                titleAs="h3"
                title="Filtreye uyan katılımcı yok"
                description="Aramayı ya da durum filtresini değiştir."
              />
            ) : (
              <Table>
                <TableCaption className="sr-only">
                  {team.teamName} ekibinde katılımcı bazında atanan ve tamamlanan görevler
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Kişi</TableHead>
                    <TableHead scope="col" numeric>
                      Atanan
                    </TableHead>
                    <TableHead scope="col" numeric>
                      Tamamlanan
                    </TableHead>
                    <TableHead scope="col" numeric>
                      Kalan
                    </TableHead>
                    <TableHead scope="col" className="min-w-44">
                      İlerleme
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const isOpen = openId === row.userId;
                    const panelId = `${fieldId}-person-${row.userId}`;
                    const person = people.get(row.userId);
                    return (
                      <Fragment key={row.userId}>
                        <TableRow data-state={isOpen ? "open" : undefined}>
                          <TableHead scope="row" className="font-normal whitespace-normal">
                            <span className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                aria-expanded={isOpen}
                                aria-controls={panelId}
                                onClick={() => setOpenId(isOpen ? null : row.userId)}
                                className="inline-flex items-center gap-1.5 rounded-sm font-semibold text-[var(--text-primary)] hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                              >
                                <ChevronDown
                                  aria-hidden="true"
                                  className={cn("size-4 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")}
                                />
                                {row.userName}
                                <span className="sr-only">{isOpen ? ", detayı kapat" : ", detayı aç"}</span>
                              </button>
                              {row.squadRole && <Badge variant="neutral">{SQUAD_ROLE_LABELS[row.squadRole]}</Badge>}
                            </span>
                          </TableHead>
                          <TableCell numeric>{row.assigned}</TableCell>
                          <TableCell numeric>{row.completed}</TableCell>
                          <TableCell numeric>{row.remaining}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <MeterBar
                                size="sm"
                                className="flex-1"
                                percent={row.percent ?? 0}
                                label={`${row.userName} ilerleme`}
                              />
                              <span className="w-11 text-right text-sm font-semibold tabular-nums">
                                {row.percent === null ? "—" : `%${row.percent}`}
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                        {isOpen && person && (
                          <TableRow className="bg-[var(--bg-surface)] hover:bg-[var(--bg-surface)]">
                            <TableCell colSpan={5} id={panelId} className="whitespace-normal">
                              <PersonDetail
                                name={row.userName}
                                relations={personDetailRelations(
                                  person,
                                  raterTasks[row.userId] ?? [],
                                  squadRoles,
                                  period,
                                )}
                              />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** What one participant evaluates, per relation (rev43). Task status only, no scores or answers. */
export function PersonDetail({ name, relations }: { name: string; relations: ReturnType<typeof personDetailRelations> }) {
  if (relations.length === 0) {
    return <p className="py-2 text-sm text-muted-foreground">{name} için bu dönem atanmış görev yok.</p>;
  }
  return (
    <section aria-label={`${name}: değerlendirdikleri`} className="space-y-4 py-2">
      <ul className="grid items-start gap-3 md:grid-cols-2">
        {relations.map((relation) => (
          <li
            key={relation.raterType}
            className="space-y-2.5 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-card)] p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-sm font-semibold">{relation.label}</h4>
              <p className="text-xs text-muted-foreground tabular-nums">
                Atanan {relation.assigned} · Tamamlanan {relation.completed} · Kalan {relation.remaining}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <MeterBar
                size="sm"
                className="flex-1"
                percent={relation.percent ?? 0}
                label={`${name}, ${relation.label} ilerleme`}
              />
              <span className="w-11 text-right text-sm font-semibold tabular-nums">%{relation.percent ?? 0}</span>
            </div>
            {relation.ratees.length > 0 && (
              <ul aria-label={`${relation.label}: değerlendirilen kişiler`} className="divide-y divide-[var(--border-card)]">
                {relation.ratees.map((ratee, index) => {
                  const meta = ASSIGNMENT_STATUS_META[ratee.status];
                  return (
                    <li key={`${ratee.rateeId}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        {ratee.rateeName}
                        {ratee.squadRole && <Badge variant="neutral">{SQUAD_ROLE_LABELS[ratee.squadRole]}</Badge>}
                      </span>
                      <Badge variant={meta.variant} className={meta.className}>
                        {meta.label}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FormsTab({ detail }: { detail: TeamDetail }) {
  const { period, byRaterType } = detail;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle as="h2">Formlar</CardTitle>
          <CardDescription>
            Sorular dönem için bir kez belirlenir; bütün ekipler aynı formu doldurur. Soruları ve hangi
            ilişkiye sorulduklarını dönemin soru sayfasında gör.
          </CardDescription>
        </div>
        <Link
          href={`/donemler/${encodeURIComponent(period.id)}/sorular`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ExternalLink aria-hidden="true" />
          Dönemin soruları
        </Link>
      </CardHeader>
      {byRaterType.length > 0 && (
        <CardContent>
          <p className="mb-2 text-sm font-semibold">Bu ekipte doldurulan formlar</p>
          <ul className="flex flex-wrap gap-2">
            {byRaterType.map((item) => (
              <li key={item.raterType}>
                <Badge variant="neutral">{RATER_TYPE_LABELS[item.raterType]}</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}

function CompletionTab({ detail }: { detail: TeamDetail }) {
  const { period, group } = detail;
  if (!group || group.participants.length === 0) {
    return (
      <EmptyState
        icon={<UsersRound />}
        titleAs="h2"
        title="Listelenecek katılımcı yok"
        description="Bu ekipte değerlendirme görevi atanmış katılımcı bulunmuyor."
      />
    );
  }
  return (
    <ParticipantCompletionSection
      periodId={period.id}
      canSendReminder={period.status === "active"}
      groups={[group]}
      showTeamFilter={false}
      showBulkReminder={false}
    />
  );
}

function TimeAndRulesTab({ detail, daysLeft }: { detail: TeamDetail; daysLeft: number | null }) {
  const { period } = detail;
  const lengthDays = periodLengthDays(period.startsAt, period.endsAt);

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <Card>
        <CardHeader>
          <CardTitle as="h2">Süre</CardTitle>
          <CardDescription>Türkiye saatiyle</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-[var(--border-default)] text-sm">
            <InfoRow label="Başlangıç" value={formatIstanbulDateTime(period.startsAt)} />
            {period.endsAt && <InfoRow label="Bitiş" value={formatIstanbulDateTime(period.endsAt)} />}
            {lengthDays !== null && <InfoRow label="Süre" value={`${lengthDays} gün`} />}
            <InfoRow
              label="Kalan süre"
              value={daysLeft === null ? "Dönem açık değil" : daysLeft === 0 ? "Bugün bitiyor" : `${daysLeft} gün`}
            />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Anonimlik kuralları</CardTitle>
          <CardDescription>Değerlendirme formunda her ilişki için gösterilen metin</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            {RATER_TYPES.map((raterType) => (
              <li key={raterType}>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {RATER_TYPE_LABELS[raterType]}
                  <Badge variant={ANONYMOUS_RATER_TYPES.includes(raterType) ? "info" : "neutral"}>
                    {ANONYMOUS_RATER_TYPES.includes(raterType) ? "Anonim" : "Anonim değil"}
                  </Badge>
                </p>
                <p className="mt-0.5 text-muted-foreground">{ANONYMITY_NOTICES[raterType]}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
