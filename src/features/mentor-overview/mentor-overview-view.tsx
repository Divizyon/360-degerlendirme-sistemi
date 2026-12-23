// Mentorun "Genel bakış" sayfası (Efe, 23 Ara: "yan menüye genel bakış ekler misin, program ekibi sayfasındaki
// grafikleri taklit edebilirsin"). Düzen program ekibinin Genel bakış'ıyla aynı: üstte dört kart, ortada iki
// grafik, altta ayrıntılar. Veri yalnız mentorun zaten açabildiği sayfaların okuyucularından gelir.
import type * as React from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Delta } from "@/components/ui-kit/change-bars";
import { LinkButton } from "@/components/ui-kit/link-button";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { ScoreBar } from "@/components/ui-kit/score-bar";
import type { FormsSummary } from "@/features/participant-overview/overview";
import { formatScore } from "@/features/results/calculate-results";
import { sprintChoiceLabel } from "@/features/results/program-name";
import type { ActionResult } from "@/lib/action-result";
import { RATER_COLORS } from "@/lib/ui-kit/chart-colors";

import {
  memberChanges,
  scoreChange,
  teamTrend,
  type InventorySummary,
  type TeamSnapshot,
} from "./mentor-overview";
import { TeamTrendCard } from "./team-trend-card";

export const MENTOR_OVERVIEW_PATH = "/mentor-genel-bakis";
export const PERIOD_PARAM = "donem";

export type MentorTeamOverview = {
  /** Published team periods, newest first. */
  periods: readonly { id: string; label: string }[];
  /** The selected period first in `trend`'s last place; null without a published period. */
  current: TeamSnapshot | null;
  previous: TeamSnapshot | null;
  /** The selected period and the ones before it, oldest first. */
  trend: readonly TeamSnapshot[];
};

export type MentorOverviewProps = {
  forms: ActionResult<FormsSummary | null>;
  team: ActionResult<MentorTeamOverview>;
  inventory: ActionResult<InventorySummary | null>;
  /** Latest notifications, drawn by the notifications feature (the page composes it); null when none. */
  news: React.ReactNode;
};

const TYPE_ROWS = [
  { key: "self", label: "Öz" },
  { key: "teammate", label: "Akran" },
  { key: "mentor", label: "Mentor (sen)" },
] as const;

export function MentorOverviewView({
  forms,
  team,
  inventory,
  news,
}: MentorOverviewProps) {
  const teamData = team.ok ? team.data : null;
  const current = teamData?.current ?? null;
  const previous = teamData?.previous ?? null;
  const periodSelect =
    teamData && current && teamData.periods.length > 0 ? (
      <PeriodSelect
        label="Dönem"
        selectedId={current.periodId}
        options={teamData.periods.map((period) => ({
          id: period.id,
          label: sprintChoiceLabel(period.label),
          href: `?${new URLSearchParams({ [PERIOD_PARAM]: period.id })}`,
        }))}
      />
    ) : null;

  return (
    <section
      className="flex w-full flex-col gap-6"
      aria-labelledby="mentor-overview-heading"
    >
      <PageHeader
        title="Genel bakış"
        titleId="mentor-overview-heading"
        actions={periodSelect}
      />

      {/* Efe (23 Ara, "çok fazla boşluk"): cards in a row are the same height (no items-start) and fill it. */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <FormsCard forms={forms} />
        <ClosingCard forms={forms} />
        <InventoryCard inventory={inventory} />
      </div>

      {current ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <TeamTrendCard
            trend={teamTrend(teamData?.trend ?? [])}
            teamResultsHref={`/ekip-sonuclarim?${new URLSearchParams({ [PERIOD_PARAM]: current.periodId })}`}
          />
          <TypesCard current={current} previous={previous} />
        </div>
      ) : null}

      <div className="flex flex-col gap-4">
        <h2 className="text-h3">Ayrıntılar</h2>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
          <MembersCard current={current} previous={previous} />
          <NewsCard news={news} />
        </div>
      </div>
    </section>
  );
}

function ErrorText({ message }: { message: string }) {
  return <StatusMessage variant="error">{message}</StatusMessage>;
}

function FormsCard({ forms }: { forms: ActionResult<FormsSummary | null> }) {
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          Değerlendirmelerim
        </CardTitle>
        {!forms.ok ? null : forms.data ? (
          <>
            <p className="font-heading text-3xl font-semibold tabular-nums">
              %{forms.data.percent}
            </p>
            <CardDescription className="tabular-nums">
              {forms.data.headline} · {forms.data.done}/{forms.data.total} form
              tamam
            </CardDescription>
          </>
        ) : (
          <CardDescription>Şu an doldurman gereken form yok.</CardDescription>
        )}
      </CardHeader>
      <CardContent className="mt-auto flex flex-col gap-3">
        {!forms.ok ? (
          <ErrorText message={forms.message} />
        ) : forms.data ? (
          <MeterBar
            percent={forms.data.percent}
            label="Gönderdiğin formların oranı"
            className="overview-meter-rise"
          />
        ) : null}
        <LinkButton href="/degerlendirmelerim" arrow>
          Formlara git
        </LinkButton>
      </CardContent>
    </Card>
  );
}

function ClosingCard({ forms }: { forms: ActionResult<FormsSummary | null> }) {
  const summary = forms.ok ? forms.data : null;
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          Kapanışa kalan
        </CardTitle>
        <p className="font-heading text-3xl font-semibold tabular-nums">
          {summary?.daysLabel ?? "Açık değil"}
        </p>
        {summary?.deadlineLabel ? (
          <CardDescription className="tabular-nums">
            {summary.deadlineLabel}
          </CardDescription>
        ) : null}
      </CardHeader>
      {summary ? (
        <CardContent>
          <p className="text-sm text-[var(--text-secondary)]">
            {sprintChoiceLabel(summary.periodTitle)}
          </p>
        </CardContent>
      ) : null}
    </Card>
  );
}

function InventoryCard({
  inventory,
}: {
  inventory: ActionResult<InventorySummary | null>;
}) {
  const data = inventory.ok ? inventory.data : null;
  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          Envanter gelişimi
        </CardTitle>
        {data ? (
          <>
            <p className="font-heading text-3xl font-semibold tabular-nums">
              {data.teamAverageGap === null ? (
                "—"
              ) : (
                <Delta value={data.teamAverageGap} className="text-3xl" />
              )}
            </p>
            <CardDescription className="tabular-nums">
              Ekip ortalama farkı · {data.comparedMemberCount}/
              {data.memberCount} üye
            </CardDescription>
          </>
        ) : inventory.ok ? (
          <CardDescription>Yayımlanmış envanter sonucu yok.</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="mt-auto flex flex-col gap-3">
        {!inventory.ok ? <ErrorText message={inventory.message} /> : null}
        {data && data.bestSections.length > 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            En çok gelişen: {data.bestSections.join(", ")}
          </p>
        ) : null}
        <LinkButton href="/envanter-gelisimi" arrow>
          Envanter gelişimi
        </LinkButton>
      </CardContent>
    </Card>
  );
}

function TypesCard({
  current,
  previous,
}: {
  current: TeamSnapshot;
  previous: TeamSnapshot | null;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle as="h2">Değerlendirme türleri</CardTitle>
        <CardDescription>
          Ekip ortalaması · {sprintChoiceLabel(current.label)}
        </CardDescription>
      </CardHeader>
      {/* Fills the row's height: the bars spread out, the button stays at the bottom. */}
      <CardContent className="flex flex-1 flex-col justify-between gap-6">
        {TYPE_ROWS.map((row) => {
          const change = scoreChange(current[row.key], previous?.[row.key]);
          return (
            <ScoreBar
              key={row.key}
              label={row.label}
              score={current[row.key]}
              color={RATER_COLORS[row.key]}
              layout="stacked"
              rise
              trailing={change !== null ? <Delta value={change} /> : null}
            />
          );
        })}
        <div className="mt-auto">
          <LinkButton
            href={`/ekip-sonuclarim?${new URLSearchParams({ [PERIOD_PARAM]: current.periodId })}`}
            arrow
          >
            Ekip sonuçları
          </LinkButton>
        </div>
      </CardContent>
    </Card>
  );
}

function MembersCard({
  current,
  previous,
}: {
  current: TeamSnapshot | null;
  previous: TeamSnapshot | null;
}) {
  const members = current?.members ?? null;
  const changes = members
    ? memberChanges(members, previous?.members ?? null)
    : new Map<string, number | null>();
  const sorted = members
    ? [...members].sort(
        (a, b) =>
          (b.overall ?? -1) - (a.overall ?? -1) ||
          a.name.localeCompare(b.name, "tr"),
      )
    : [];
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle as="h2">Üyeler</CardTitle>
        {current ? (
          <LinkButton
            href={`/ekip-sonuclarim?${new URLSearchParams({ [PERIOD_PARAM]: current.periodId })}`}
            arrow
          >
            Ekip sonuçları
          </LinkButton>
        ) : null}
      </CardHeader>
      <CardContent>
        {sorted.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {current
              ? "Üye sonuçları okunamadı."
              : "Yayımlanmış ekip sonucu yok."}
          </p>
        ) : (
          <Table aria-label="Üyelerin genel puanı">
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-40">Üye</TableHead>
                <TableHead numeric>Genel puan</TableHead>
                <TableHead numeric>Değişim</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((member) => {
                const change = changes.get(member.id) ?? null;
                return (
                  <TableRow key={member.id}>
                    <TableCell className="font-semibold whitespace-nowrap">
                      {member.name}
                    </TableCell>
                    <TableCell numeric>
                      {member.overall === null
                        ? "—"
                        : formatScore(member.overall)}
                    </TableCell>
                    <TableCell numeric>
                      {change === null ? (
                        <span className="text-[var(--text-secondary)]">—</span>
                      ) : (
                        <Delta value={change} />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function NewsCard({ news }: { news: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle as="h2">Yeni ne var?</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {news ?? (
          <p className="text-sm text-[var(--text-secondary)]">
            Yeni bir bildirim yok.
          </p>
        )}
        <div className="mt-auto flex flex-wrap gap-3">
          <LinkButton href="/geri-bildirimler" arrow>
            Geri bildirimler
          </LinkButton>
          <LinkButton href="/bildirimler" arrow>
            Tüm bildirimler
          </LinkButton>
        </div>
      </CardContent>
    </Card>
  );
}
