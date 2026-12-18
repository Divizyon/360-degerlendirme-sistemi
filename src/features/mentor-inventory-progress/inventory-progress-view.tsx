// US 9.2.2: mentorun ekip envanter gelişimi ekranı (T9.2.2-01 üye bazında, T9.2.2-02 bölüm karşılaştırması).
// Server Component: iterasyon, görünüm ve bölüm seçimi bağlantı ve GET formuyla yapılır.
// Tasarım: ekran taslağı (US 9.2.2 tuvali, PO onayı 17 Aralık) ve docs/design/design-rules.md.
import Link from "next/link";
import { ArrowRight, ClipboardList, TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";

import { GapChart, ScorePairChart } from "@/components/inventory-progress-charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore } from "@/features/results/calculate-results";
import { PageHeader } from "@/features/ui-kit/page-header";
import { cn } from "@/lib/utils";

import {
  compareSection,
  type MemberProgress,
  type RankedMember,
  type TeamProgress,
} from "./inventory-progress";
import { INVENTORY_PROGRESS_MESSAGES, type GroupOption, type InventoryProgressPageData } from "./load-inventory-progress";
import { GROUP_PARAM, memberDetailHref, teamProgressHref } from "./paths";
import { EMPTY_CELL, GapValue, MemberAvatar } from "./progress-parts";
import { TeamOverview } from "./team-overview";

export const SCORE_NOTE =
  "Yalnızca sonucu yayımlanmış envanterler gösterilir. Puanlar 1–5 ölçeğindedir; fark, bitiş puanı eksi başlangıç puanıdır ve yalnızca iki envanterde de cevaplanan sorulardan hesaplanır.";

const STATUS_NOTES: Record<Exclude<MemberProgress["status"], "compared">, string> = {
  no_end: "Bitiş envanteri sonucu yok",
  no_baseline: "Başlangıç envanteri sonucu yok",
  not_comparable: "Karşılaştırılabilir soru yok",
};

type View = "members" | "sections";

const TITLE = "Envanter gelişimi";
const DESCRIPTION = "Ekibindeki üyelerin başlangıç ve bitiş envanteri arasındaki fark, form bölümü bazında";

export function InventoryProgressView({
  data,
  view,
  sectionParam,
}: {
  data: InventoryProgressPageData;
  view: View;
  sectionParam: string | null;
}) {
  if (data.selected === null || data.progress === null) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={TITLE} description={DESCRIPTION} />
        <EmptyState
          icon={<ClipboardList />}
          role="status"
          title="Gösterilecek envanter sonucu yok"
          description={INVENTORY_PROGRESS_MESSAGES.noResults}
        />
      </div>
    );
  }

  const { selected, progress } = data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={TITLE}
        description={`${DESCRIPTION} · ${[selected.teamName, selected.iterationName].filter(Boolean).join(" · ")}`}
      />
      {data.groups.length > 1 ? <GroupPicker groups={data.groups} selected={selected} view={view} /> : null}
      <TeamOverview progress={progress} />
      <StatusMessage variant="info">{SCORE_NOTE}</StatusMessage>
      <ViewTabs groupKey={selected.key} view={view} />
      {view === "members" ? (
        <MemberCards progress={progress} groupKey={selected.key} />
      ) : (
        <SectionComparisonPanel progress={progress} groupKey={selected.key} sectionParam={sectionParam} />
      )}
    </div>
  );
}

function GroupPicker({ groups, selected, view }: { groups: GroupOption[]; selected: GroupOption; view: View }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="inventory-progress-group">
      <h2 id="inventory-progress-group" className="text-h3">
        İterasyon
      </h2>
      <form method="get" className="flex flex-wrap gap-2">
        {view === "sections" ? <input type="hidden" name="gorunum" value="bolum" /> : null}
        {groups.map((group) => (
          <Chip key={group.key} type="submit" name={GROUP_PARAM} value={group.key} selected={group.key === selected.key}>
            {group.label}
          </Chip>
        ))}
      </form>
    </section>
  );
}

function ViewTabs({ groupKey, view }: { groupKey: string; view: View }) {
  const tabs = [
    { id: "members" as const, label: "Üye bazında", href: teamProgressHref(groupKey) },
    { id: "sections" as const, label: "Bölüm karşılaştırması", href: teamProgressHref(groupKey, { sectionView: true }) },
  ];
  return (
    <nav
      aria-label="Görünüm"
      className="inline-flex w-fit flex-wrap gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1"
    >
      {tabs.map((tab) => {
        const active = tab.id === view;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex min-h-9 items-center rounded-[var(--radius-button)] px-3.5 py-1.5 text-sm font-semibold transition-colors",
              "after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
              active
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-rest)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

function MemberCards({ progress, groupKey }: { progress: TeamProgress; groupKey: string }) {
  return (
    <section aria-labelledby="inventory-progress-members" className="flex flex-col gap-4">
      <h2 id="inventory-progress-members" className="text-h3">
        Üyeler
      </h2>
      <ul className="grid gap-5 xl:grid-cols-2">
        {progress.members.map((member) => (
          <li key={member.participantId}>
            <MemberCard member={member} groupKey={groupKey} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MemberCard({ member, groupKey }: { member: MemberProgress; groupKey: string }) {
  const headingId = `member-${member.participantId}`;
  return (
    <Card className="h-full">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MemberAvatar initials={member.initials} />
          <CardTitle as="h3" id={headingId}>
            {member.name}
          </CardTitle>
        </div>
        {member.status === "compared" ? (
          <span className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            Ortalama fark <GapValue gap={member.averageGap} />
          </span>
        ) : (
          <StatusMessage variant="warning">{STATUS_NOTES[member.status]}</StatusMessage>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ScorePairChart
          label={`${member.name} için bölüm bazında başlangıç ve bitiş puanları; ayrıntılar tabloda`}
          rows={member.sections.map((cell) => ({ name: cell.section, baseline: cell.baseline, end: cell.end }))}
        />
        <details className="group">
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold underline-offset-4 hover:underline">
            Tablo olarak göster
          </summary>
          <MemberTable member={member} />
        </details>
        <div className="flex justify-end">
          <Link
            href={memberDetailHref(member.participantId, groupKey)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
          >
            Ayrıntıyı gör
            <span className="sr-only">: {member.name}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function ScoreCell({ score }: { score: number | null }) {
  if (score === null) return <span className="text-[var(--text-secondary)]">{EMPTY_CELL}</span>;
  return <span className="tabular-nums">{formatScore(score)}</span>;
}

function MemberTable({ member }: { member: MemberProgress }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Bölüm</TableHead>
          <TableHead scope="col" className="text-right">
            Başlangıç (1–5)
          </TableHead>
          <TableHead scope="col" className="text-right">
            Bitiş (1–5)
          </TableHead>
          <TableHead scope="col" className="text-right">
            Fark
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {member.sections.map((cell) => (
          <TableRow key={cell.section}>
            <TableHead scope="row" className="font-normal">
              {cell.section}
            </TableHead>
            <TableCell className="text-right">
              <ScoreCell score={cell.baseline} />
            </TableCell>
            <TableCell className="text-right">
              <ScoreCell score={cell.end} />
            </TableCell>
            <TableCell className="text-right">
              <GapValue gap={cell.gap} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function SectionComparisonPanel({
  progress,
  groupKey,
  sectionParam,
}: {
  progress: TeamProgress;
  groupKey: string;
  sectionParam: string | null;
}) {
  const sectionNames = progress.sections.map((section) => section.section);
  const section =
    sectionNames.find((name) => name === sectionParam) ?? progress.bestSections[0]?.section ?? sectionNames[0];
  if (!section) return null;
  const comparison = compareSection(progress, section);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="inventory-progress-section">
        <h2 id="inventory-progress-section" className="text-h3">
          Bölüm
        </h2>
        <nav aria-label="Bölüm seçimi" className="flex flex-wrap gap-2">
          {sectionNames.map((name) => (
            <Link
              key={name}
              href={teamProgressHref(groupKey, { sectionView: true, section: name })}
              aria-current={name === section ? "page" : undefined}
              className={cn(
                "inline-flex h-[34px] items-center rounded-[var(--radius-button)] border px-3 text-[13px] font-medium transition-colors",
                name === section
                  ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] font-semibold text-[var(--text-on-inverse)]"
                  : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] shadow-[var(--shadow-rest)] hover:border-[color-mix(in_srgb,var(--accent-default)_55%,var(--border-card))] hover:bg-[var(--accent-subtle)] hover:text-[var(--text-primary)]",
              )}
            >
              {name}
            </Link>
          ))}
        </nav>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <HighlightCard
          title="En çok gelişen"
          icon={<TrendingUp className="size-5 text-[var(--status-success-fg)]" aria-hidden="true" />}
          members={comparison.mostImproved}
          emptyText="Bu bölümde gelişen üye yok."
        />
        <HighlightCard
          title="En çok gerileyen"
          icon={<TrendingDown className="size-5 text-[var(--status-error-fg)]" aria-hidden="true" />}
          members={comparison.mostDeclined}
          emptyText="Bu bölümde gerileyen üye yok."
        />
      </div>

      <Card>
        <CardHeader className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle as="h2">{section}: üyelerin farkı</CardTitle>
          <p className="text-sm text-[var(--text-secondary)] tabular-nums">
            {comparison.ranked.length} / {progress.members.length} üye karşılaştırıldı
          </p>
        </CardHeader>
        <CardContent>
          {comparison.ranked.length > 0 ? (
            <GapChart
              label={`${section} bölümünde üyelerin başlangıç ile bitiş arasındaki farkı, büyükten küçüğe; ayrıntılar tabloda`}
              rows={comparison.ranked.map((member) => ({ name: member.name, gap: member.gap }))}
            />
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Bu bölümde karşılaştırılabilen üye yok.</p>
          )}
        </CardContent>
      </Card>

      {comparison.excluded.length > 0 ? (
        <section
          aria-labelledby="inventory-progress-excluded"
          className="flex flex-col gap-3 rounded-[var(--radius-card)] border-[1.5px] border-dashed border-[var(--border-strong)] p-5"
        >
          <h2 id="inventory-progress-excluded" className="text-h3">
            Sıralamaya girmeyenler
          </h2>
          <ul className="flex flex-col gap-2">
            {comparison.excluded.map((member) => (
              <li key={member.participantId} className="flex flex-wrap gap-x-2 text-sm">
                <span className="font-semibold">{member.name}</span>
                <span className="text-[var(--text-secondary)]">{member.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {comparison.ranked.length > 0 ? (
        <section aria-labelledby="inventory-progress-table" className="flex flex-col gap-3">
          <h2 id="inventory-progress-table" className="text-h3">
            Tablo
          </h2>
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Üye</TableHead>
                  <TableHead scope="col" className="text-right">
                    Başlangıç (1–5)
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Bitiş (1–5)
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Fark
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Karşılaştırılan soru
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {comparison.ranked.map((member) => (
                  <TableRow key={member.participantId}>
                    <TableHead scope="row" className="font-normal">
                      <Link
                        href={memberDetailHref(member.participantId, groupKey)}
                        className="underline underline-offset-4"
                      >
                        {member.name}
                      </Link>
                    </TableHead>
                    <TableCell className="text-right">
                      <ScoreCell score={member.baseline} />
                    </TableCell>
                    <TableCell className="text-right">
                      <ScoreCell score={member.end} />
                    </TableCell>
                    <TableCell className="text-right">
                      <GapValue gap={member.gap} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{member.comparedQuestions}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function HighlightCard({
  title,
  icon,
  members,
  emptyText,
}: {
  title: string;
  icon: ReactNode;
  members: RankedMember[];
  emptyText: string;
}) {
  return (
    <Card className="gap-3 px-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
        {icon}
        {title}
      </h2>
      {members.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{emptyText}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {members.map((member) => (
            <li key={member.participantId} className="flex flex-col gap-0.5">
              <span className="font-heading text-h3 font-semibold">{member.name}</span>
              <span className="inline-flex flex-wrap items-center gap-2 text-sm tabular-nums">
                {formatScore(member.baseline)} → {formatScore(member.end)}
                <GapValue gap={member.gap} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

