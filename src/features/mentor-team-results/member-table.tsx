"use client";

// Mentorun ekip sonuçlarında üye tablosu ve satır çekmecesi (prototip PAGES.mekip + memberDrawer).
// Veri sunucuda kurulur (member-rows.ts). Değerlendirici sayısına göre puan gizlenmez (PO, 22 Aralık 2026).
import { ChevronRight, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatScore } from "@/features/results/calculate-results";
import { formatSelfGap, SELF_GAP_LABELS } from "@/features/results/self-gap";
import { WeightBreakdown } from "@/features/results/weight-breakdown";
import { Radar, RadarLegend, type RadarSeries } from "@/components/ui-kit/radar";
import { SlideOverDrawer } from "@/components/ui-kit/slide-over-drawer";

import type { MentorMemberRow, MemberPeer } from "./member-rows";

const EMPTY = "—";

function score(value: number | null) {
  return value === null ? <span className="text-[var(--text-secondary)]">{EMPTY}</span> : formatScore(value);
}

function memberInitials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr"))
    .join("");
  return letters || "?";
}

function PeerCell({ peer }: { peer: MemberPeer }) {
  if (peer.status === "none") return <span className="text-[var(--text-secondary)]">{EMPTY}</span>;
  return (
    <span className="tabular-nums">
      {formatScore(peer.score)}
      {peer.raterCount !== null && (
        <span className="text-sm text-[var(--text-secondary)]"> · {peer.raterCount} kişi</span>
      )}
    </span>
  );
}

function GapCell({ row }: { row: MentorMemberRow }) {
  if (row.selfGap === null) return <span className="text-[var(--text-secondary)]">{EMPTY}</span>;
  const { label, gap } = row.selfGap;
  const tone =
    label === "blindSpot"
      ? "text-[var(--status-warning-fg)]"
      : label === "hiddenStrength"
        ? "text-[var(--status-success-fg)]"
        : "text-[var(--text-secondary)]";
  return (
    <span className={`text-sm font-bold ${tone}`}>
      {label ? SELF_GAP_LABELS[label] : "Uyumlu"} · {formatSelfGap(gap)}
    </span>
  );
}

/** Çekmecedeki radar: Öz (kesikli), akran, mentor. */
export function memberRadarSeries(row: MentorMemberRow): RadarSeries[] {
  return [
    { name: "Öz", color: "var(--accent-default)", dashed: true, values: row.competencies.map((c) => c.self) },
    { name: "Akran", color: "var(--status-success-fg)", values: row.competencies.map((c) => c.teammate) },
    { name: "Mentor", color: "var(--status-info-fg)", values: row.competencies.map((c) => c.mentor) },
  ];
}

export function MemberTable({ members, periodLabel }: { members: readonly MentorMemberRow[]; periodLabel: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = members.find((member) => member.id === openId) ?? null;

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Üye</TableHead>
            <TableHead numeric>Genel puan</TableHead>
            <TableHead>Öz</TableHead>
            <TableHead>Akran</TableHead>
            <TableHead>Mentor (sen)</TableHead>
            <TableHead>Öz farkı</TableHead>
            <TableHead>
              <span className="sr-only">Ayrıntı</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((row) => (
            <TableRow key={row.id} className="cursor-pointer" onClick={() => setOpenId(row.id)}>
              <TableCell className="font-semibold">
                <span className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="grid size-[26px] shrink-0 place-items-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--avatar-katilimci)] text-[10.5px] font-bold text-[var(--avatar-text)]"
                  >
                    {memberInitials(row.name)}
                  </span>
                  <span>{row.name}</span>
                </span>
              </TableCell>
              <TableCell numeric>
                <b>{score(row.overall)}</b>
              </TableCell>
              <TableCell>{score(row.self)}</TableCell>
              <TableCell>
                <PeerCell peer={row.peer} />
              </TableCell>
              <TableCell>{score(row.mentor)}</TableCell>
              <TableCell>
                <GapCell row={row} />
              </TableCell>
              <TableCell numeric>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`${row.name} ayrıntısı`}
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpenId(row.id);
                  }}
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <SlideOverDrawer open={open !== null} onClose={() => setOpenId(null)} labelledBy="member-drawer-title">
        {open && <MemberDetail row={open} periodLabel={periodLabel} onClose={() => setOpenId(null)} />}
      </SlideOverDrawer>
    </>
  );
}

export function MemberDetail({
  row,
  periodLabel,
  onClose,
}: {
  row: MentorMemberRow;
  periodLabel: string;
  onClose?: () => void;
}) {
  const series = memberRadarSeries(row);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--avatar-katilimci)] text-lg font-bold text-[var(--avatar-text)]"
        >
          {memberInitials(row.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="member-drawer-title" className="text-h3">
            {row.name}
          </h3>
          <p className="text-sm text-[var(--text-secondary)]">{periodLabel}</p>
        </div>
        {onClose && (
          <Button type="button" variant="ghost" size="icon" aria-label="Kapat" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        )}
      </div>

      {row.competencies.length > 0 && (
        <>
          <Radar
            axes={row.competencies.map((c) => c.name)}
            series={series}
            label={`${row.name}: yetkinlik puanları; değerler aşağıda`}
          />
          <RadarLegend series={series} className="justify-center" />
        </>
      )}

      {row.weightBreakdown ? (
        <WeightBreakdown
          breakdown={row.weightBreakdown}
          headingId={`member-weight-${row.id}`}
          className="rounded-[var(--radius-card)] bg-[var(--bg-card)] p-3"
        />
      ) : null}

      <ul className="grid gap-2">
        {row.competencies.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
          >
            <span className="font-semibold">{c.name}</span>
            <span className="tabular-nums">
              Öz <b>{c.self === null ? EMPTY : formatScore(c.self)}</b> · Akran{" "}
              <b>{c.teammate === null ? EMPTY : formatScore(c.teammate)}</b> · Mentor{" "}
              <b>{c.mentor === null ? EMPTY : formatScore(c.mentor)}</b>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
