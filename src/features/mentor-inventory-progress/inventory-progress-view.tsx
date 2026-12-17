// US 9.2.2: mentorun ekip envanter gelişimi ekranı (T9.2.2-01 üye bazında, T9.2.2-02 bölüm karşılaştırması).
// Server Component: iterasyon, görünüm ve bölüm seçimi bağlantı ve GET formuyla yapılır.
// Tasarım: ekran taslağı (US 9.2.2 tuvali, PO onayı 17 Aralık) ve docs/design/design-rules.md.
import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore } from "@/features/results/calculate-results";

import type { MemberProgress, TeamProgress } from "./inventory-progress";
import { INVENTORY_PROGRESS_MESSAGES, type GroupOption, type InventoryProgressPageData } from "./load-inventory-progress";
import { GROUP_PARAM, memberDetailHref } from "./paths";
import { ScorePairChart } from "./progress-charts";
import { EMPTY_CELL, GapValue, MemberAvatar, SummaryCard } from "./progress-parts";

export const SCORE_NOTE =
  "Yalnızca sonucu yayımlanmış envanterler gösterilir. Puanlar 1–5 ölçeğindedir; fark, bitiş puanı eksi başlangıç puanıdır ve yalnızca iki envanterde de cevaplanan sorulardan hesaplanır.";

const STATUS_NOTES: Record<Exclude<MemberProgress["status"], "compared">, string> = {
  no_end: "Bitiş envanteri sonucu yok",
  no_baseline: "Başlangıç envanteri sonucu yok",
  not_comparable: "Karşılaştırılabilir soru yok",
};

type View = "members" | "sections";

export function InventoryProgressView({
  data,
  view,
}: {
  data: InventoryProgressPageData;
  view: View;
  sectionParam: string | null;
}) {
  if (data.selected === null || data.progress === null) {
    return (
      <EmptyState
        icon={<ClipboardList />}
        role="status"
        title="Gösterilecek envanter sonucu yok"
        description={INVENTORY_PROGRESS_MESSAGES.noResults}
      />
    );
  }

  const { selected, progress } = data;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm font-semibold text-[var(--accent-text)]">
        {[selected.teamName, selected.iterationName].filter(Boolean).join(" · ")}
      </p>
      {data.groups.length > 1 ? <GroupPicker groups={data.groups} selected={selected} view={view} /> : null}
      <StatusMessage variant="info">{SCORE_NOTE}</StatusMessage>
      <TeamSummary progress={progress} />
      <MemberCards progress={progress} groupKey={selected.key} />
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

function TeamSummary({ progress }: { progress: TeamProgress }) {
  const best = progress.bestSections;
  return (
    <div className="grid gap-5 md:grid-cols-3">
      <SummaryCard
        label="Karşılaştırılan üye"
        value={
          <span className="tabular-nums">
            {progress.comparedMemberCount} / {progress.members.length}
          </span>
        }
        note="İki envanteri de olan üyeler"
      />
      <SummaryCard
        label="Ekip ortalaması farkı"
        value={progress.teamAverageGap === null ? EMPTY_CELL : <GapValue gap={progress.teamAverageGap} />}
        note="Üyelerin ortalama farklarının ortalaması"
      />
      <SummaryCard
        label="En çok gelişen bölüm"
        value={best.length === 0 ? EMPTY_CELL : <span className="text-h3">{best.map((s) => s.section).join(", ")}</span>}
        note={
          best[0]?.averageGap != null ? (
            <span className="inline-flex items-center gap-1">
              Ekip ortalaması <GapValue gap={best[0].averageGap} />
            </span>
          ) : null
        }
      />
    </div>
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

