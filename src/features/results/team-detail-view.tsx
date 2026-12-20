"use client";

// Team detail page under "Genel bakış" (Efe rev35): one team of the selected period, in tabs.
// The tabs change the address (?sekme=) without reloading the page.
import {
  ArrowLeft,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  MessageSquareQuote,
  MessagesSquare,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ANONYMOUS_RATER_TYPES, ANONYMITY_NOTICES } from "@/features/period/anonymity-notice";
import { formatIstanbulDateTime } from "@/features/period/date-time";
import { MeterBar } from "@/features/ui-kit/meter-bar";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/features/ui-kit/segmented";
import { RATER_TYPE_LABELS, RATER_TYPES, type RaterType } from "@/lib/rater-types";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import { RATER_TYPE_CHART_COLORS } from "./completion-overview";
import { ParticipantCompletionSection } from "./overall-completion-view";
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
  /** First planned end, when the period was extended. */
  originalEndsAt?: string;
  /** Period-wide actions (reminder, extend, close), built by the page. */
  actions?: ReactNode;
};

export function TeamDetailView({ detail, initialTab, daysLeft, originalEndsAt, actions }: TeamDetailViewProps) {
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
        {tab === "atamalar" && <AssignmentsTab detail={detail} />}
        {tab === "formlar" && <FormsTab detail={detail} />}
        {tab === "tamamlanma" && <CompletionTab detail={detail} />}
        {tab === "sure" && <TimeAndRulesTab detail={detail} daysLeft={daysLeft} originalEndsAt={originalEndsAt} />}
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

function AssignmentsTab({ detail }: { detail: TeamDetail }) {
  const { period, byRaterType, team } = detail;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle as="h2">Atamalar</CardTitle>
          <CardDescription>
            {team.teamName} ekibindeki görev sayıları. Görevleri tek tek görmek, eklemek ya da kaldırmak için
            dönemin atama sayfasını aç (tüm dönem).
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
      <CardContent>
        {byRaterType.length === 0 ? (
          <p className="text-sm text-muted-foreground">{SYSTEM_MESSAGES.noAssignments}</p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {byRaterType.map((item) => (
              <div
                key={item.raterType}
                className="rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-4"
              >
                <dt className="text-sm text-muted-foreground">{RATER_TYPE_LABELS[item.raterType]}</dt>
                <dd className="mt-1 font-heading text-xl font-semibold tabular-nums">
                  {item.total} <span className="text-sm font-medium text-muted-foreground">görev</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </CardContent>
    </Card>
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

function TimeAndRulesTab({
  detail,
  daysLeft,
  originalEndsAt,
}: {
  detail: TeamDetail;
  daysLeft: number | null;
  originalEndsAt?: string;
}) {
  const { period } = detail;
  const lengthDays = periodLengthDays(period.startsAt, period.endsAt);
  const extended = Boolean(originalEndsAt && period.endsAt && originalEndsAt !== period.endsAt);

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
            {extended && originalEndsAt && (
              <InfoRow label="İlk planlanan bitiş" value={formatIstanbulDateTime(originalEndsAt)} />
            )}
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
