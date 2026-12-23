// US 9.2.2: kişi detayı. Mentor bir üyenin bölüm puanlarını ekip ortalamasıyla ve
// puanlanmayan soruların cevap değişimlerini görür (ekran taslağı, PO onayı 17 Aralık).
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BackLink } from "@/components/ui-kit/back-link";

import { ScorePairChart } from "@/components/inventory-progress-charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore } from "@/features/results/calculate-results";
import { cn } from "@/lib/utils";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { InfoTip } from "@/components/ui-kit/info-tip";

import { SCORE_NOTE } from "./inventory-progress-view";

import { memberHighlights, type AnswerChange, type MemberSectionCell } from "./inventory-progress";
import type { MemberDetailData } from "./load-inventory-progress";
import { MemberSwitcher } from "./member-switcher";
import { memberDetailHref, teamProgressHref } from "./paths";
import { EMPTY_CELL, GapValue, MemberAvatar, SummaryCard } from "./progress-parts";

const STATUS_NOTES = {
  no_end: "Bu üyenin bitiş envanteri sonucu yok; fark hesaplanamadı.",
  no_baseline: "Bu üyenin başlangıç envanteri sonucu yok; fark hesaplanamadı.",
  not_comparable: "İki envanterde de cevaplanan puanlı soru yok; fark hesaplanamadı.",
} as const;

export function MemberDetailView({ data, onlyChanged }: { data: MemberDetailData; onlyChanged: boolean }) {
  const { member, group } = data;
  const highlights = memberHighlights(member);
  const teamGaps = new Map(data.teamSections.map((section) => [section.section, section.averageGap]));

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={teamProgressHref(group.key)}>Ekip envanter gelişimine dön</BackLink>

      {/* UI/UX review (23 Ara): the h1 comes first, with nothing before it, so in the top band it starts at
          the same left edge as every other page's title (the avatar before it pushed it ~70px right). */}
      <header className="flex flex-col gap-3">
        <h1>
          {member.name}
          {/* The team page's score note, here as an (i) (Efe, 23 Ara). */}
          <InfoTip text={SCORE_NOTE} />
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <MemberAvatar initials={member.initials} />
            <p className="text-sm font-semibold text-[var(--accent-text)]">
              {[group.teamName, group.iterationName].filter(Boolean).join(" · ")}
            </p>
          </div>
          {data.members.length > 1 ? (
            <MemberSwitcher members={data.members} selectedId={member.participantId} groupKey={group.key} />
          ) : null}
        </div>
      </header>

      {/* Efe (23 Ara): the score note stays on the team page only (it was repeated here). */}
      {member.status !== "compared" ? (
        <StatusMessage variant="warning">{STATUS_NOTES[member.status]}</StatusMessage>
      ) : null}

      <div className="grid gap-5 md:grid-cols-3">
        <SummaryCard
          label="Ortalama fark"
          value={member.averageGap === null ? EMPTY_CELL : <GapValue gap={member.averageGap} />}
          note={
            data.teamAverageGap === null ? null : (
              <span className="inline-flex items-center gap-1">
                Ekip ortalaması <GapValue gap={data.teamAverageGap} />
              </span>
            )
          }
        />
        <HighlightSummary label="En çok geliştiği bölüm" cells={highlights.best} />
        <HighlightSummary label="En az geliştiği bölüm" cells={highlights.worst} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle as="h2">Bölüm puanları</CardTitle>
        </CardHeader>
        <CardContent>
          <ScorePairChart
            label={`${member.name} için bölüm bazında başlangıç ve bitiş puanları; ayrıntılar aşağıdaki tabloda`}
            rows={member.sections.map((cell) => ({ name: cell.section, baseline: cell.baseline, end: cell.end }))}
          />
        </CardContent>
      </Card>

      <section aria-labelledby="member-detail-table" className="flex flex-col gap-3">
        <h2 id="member-detail-table" className="text-h3">
          Tablo
        </h2>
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
              <TableHead scope="col" className="text-right">
                Ekip ortalaması farkı
              </TableHead>
              <TableHead scope="col" className="text-right">
                Karşılaştırılan soru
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
                  <Score value={cell.baseline} />
                </TableCell>
                <TableCell className="text-right">
                  <Score value={cell.end} />
                </TableCell>
                <TableCell className="text-right">
                  <GapValue gap={cell.gap} />
                </TableCell>
                <TableCell className="text-right">
                  <GapValue gap={teamGaps.get(cell.section) ?? null} className="font-normal" />
                </TableCell>
                <TableCell className="text-right tabular-nums">{cell.comparedQuestions}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <AnswerChanges data={data} onlyChanged={onlyChanged} />
    </div>
  );
}

function Score({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[var(--text-secondary)]">{EMPTY_CELL}</span>;
  return <span className="tabular-nums">{formatScore(value)}</span>;
}

function HighlightSummary({ label, cells }: { label: string; cells: MemberSectionCell[] }) {
  if (cells.length === 0) return <SummaryCard label={label} value={EMPTY_CELL} />;
  const first = cells[0];
  return (
    <SummaryCard
      label={label}
      value={<span className="text-h3">{cells.map((cell) => cell.section).join(", ")}</span>}
      note={
        <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
          {first.baseline !== null && first.end !== null ? (
            <span>
              {formatScore(first.baseline)} → {formatScore(first.end)}
            </span>
          ) : null}
          <GapValue gap={first.gap} />
        </span>
      }
    />
  );
}

function AnswerChanges({ data, onlyChanged }: { data: MemberDetailData; onlyChanged: boolean }) {
  const changedCount = data.answers.filter((answer) => answer.changed === true).length;
  const shown = onlyChanged ? data.answers.filter((answer) => answer.changed === true) : data.answers;
  const filters = [
    { id: "all", label: `Tümü (${data.answers.length})`, active: !onlyChanged, changed: false },
    { id: "changed", label: `Değişenler (${changedCount})`, active: onlyChanged, changed: true },
  ];

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle as="h2">Cevap değişimleri</CardTitle>
        {/* UI/UX review (23 Ara): no "Tümü (0) / Değişenler (0)" without answers; the empty text below says it. */}
        {data.answers.length === 0 ? null : (
          <nav aria-label="Cevap süzgeci" className={SEGMENTED_RAIL_CLASS}>
            {filters.map((filter) => (
              <Link
                key={filter.id}
                href={memberDetailHref(data.member.participantId, data.group.key, { onlyChanged: filter.changed })}
                aria-current={filter.active ? "page" : undefined}
                scroll={false}
                className={segmentedButtonClass(filter.active)}
              >
                {filter.label}
              </Link>
            ))}
          </nav>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="max-w-[75ch] text-sm text-[var(--text-secondary)]">
          Puanlanmayan envanter sorularında başlangıç ve bitiş cevabı. Bu cevaplar puana girmez; üyenin hedef ve
          alışkanlıklarındaki değişimi gösterir.
        </p>
        {shown.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            {data.answers.length === 0 ? "Bu envanterde puanlanmayan soru yok." : "Cevabı değişen soru yok."}
          </p>
        ) : (
          <ul className="flex flex-col">
            {shown.map((answer) => (
              <AnswerRow key={answer.questionId} answer={answer} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

const CHANGE_BADGES = {
  changed: { label: "Değişti", variant: "info" },
  same: { label: "Aynı", variant: "neutral" },
  unknown: { label: "Karşılaştırılamaz", variant: "warning" },
} as const;

function AnswerRow({ answer }: { answer: AnswerChange }) {
  const badge =
    answer.changed === true ? CHANGE_BADGES.changed : answer.changed === false ? CHANGE_BADGES.same : CHANGE_BADGES.unknown;
  return (
    <li className="grid gap-2 border-t border-[var(--border-default)] py-3.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_minmax(0,1fr)_auto] md:items-center md:gap-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold tracking-[.02em] text-[var(--text-secondary)] uppercase">
          {answer.section}
        </span>
        <span>{answer.question}</span>
      </div>
      <span className="text-[var(--text-secondary)]">
        <span className="sr-only">Başlangıç: </span>
        {answer.before ?? EMPTY_CELL}
      </span>
      <ArrowRight className="hidden size-4 text-[var(--text-secondary)] md:block" aria-hidden="true" />
      <span className={cn(answer.changed === true && "font-semibold")}>
        <span className="sr-only">Bitiş: </span>
        {answer.after ?? EMPTY_CELL}
      </span>
      <Badge variant={badge.variant} className="justify-self-start md:justify-self-end">
        {badge.label}
      </Badge>
    </li>
  );
}
