// Landing page of the growth comparison (approved draft v5, 22 Aralık): three ways to compare, how the
// squads moved, and who improved most in the active term.
import { ChartLine, Flag, type LucideIcon, UsersRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { PageHeader } from "@/components/ui-kit/page-header";
import { BASELINE_COMPARISON_PATH, formatScoreValue, PEER_COMPARISON_PATH } from "@/features/results/comparison-shared";
import { scorePercent } from "@/features/results/result-visuals-math";

import type { GrowthHome, TeamStatus } from "./growth-home";
import { Delta, RankBadge, RankChange, SectionNote } from "./parts";
import { RisersCard } from "./risers-card";
import { buildGrowthHref, GROWTH_PATH, type ComparisonKind } from "./selection";
import { SIDE_COLORS } from "./side-style";

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

const { first: A, second: B } = SIDE_COLORS;

const KINDS: { kind: ComparisonKind; title: string; description: string; art: ReactNode }[] = [
  {
    kind: "donem",
    title: "Dönemler",
    description: "İki program dönemini yan yana koy.",
    art: (
      <>
        {[60, 50, 44].map((y, i) => (
          <rect key={y} x={52 + i * 30} y={y} width={24} height={96 - y} rx={4} fill={A} opacity={0.5 + i * 0.25} />
        ))}
        {[44, 32, 22, 10].map((y, i) => (
          <rect key={y} x={160 + i * 30} y={y} width={24} height={96 - y} rx={4} fill={B} opacity={0.4 + i * 0.2} />
        ))}
      </>
    ),
  },
  {
    kind: "sprint",
    title: "Sprintler",
    description: "Bir ekibin iki sprinti ya da iki farklı ekip.",
    art: (
      <>
        {[
          [64, 174],
          [99, 239],
          [84, 154],
          [124, 209],
        ].map(([x1, x2], i) => (
          <g key={x1}>
            <line x1={x1} x2={x2} y1={16 + i * 24} y2={16 + i * 24} stroke="var(--text-secondary)" strokeWidth={3} opacity={0.45} />
            <circle cx={x1} cy={16 + i * 24} r={7} fill={A} />
            <circle cx={x2} cy={16 + i * 24} r={7} fill={B} />
          </g>
        ))}
      </>
    ),
  },
  {
    kind: "katilimci",
    title: "Katılımcılar",
    description: "İki farklı kişi ya da aynı kişinin iki sprinti.",
    art: (
      <>
        <polygon points="150,8 196,34 196,74 150,98 104,74 104,34" fill="none" stroke="var(--text-secondary)" opacity={0.4} />
        <polygon points="150,30 180,42 172,64 150,84 122,70 116,40" fill={A} fillOpacity={0.25} stroke={A} strokeWidth={2.5} />
        <polygon points="150,16 184,40 190,72 150,80 112,68 128,42" fill={B} fillOpacity={0.22} stroke={B} strokeWidth={2.5} />
      </>
    ),
  },
];

function KindCard({ kind, title, description, art }: (typeof KINDS)[number]) {
  return (
    <li>
      <Link
        href={`${GROWTH_PATH}?tur=${kind}`}
        className={`flex h-full flex-col rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--accent-default)] ${FOCUS}`}
      >
        <svg viewBox="0 0 330 104" aria-hidden="true" className="mb-3 h-26 w-full">
          <g transform="translate(15 0)">{art}</g>
        </svg>
        <h2 className="font-heading text-h3 font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{description}</p>
      </Link>
    </li>
  );
}

// Efe (23 Ara): the two single-person comparisons have their own pages. Like this page they are open to the
// program team only (requireRole in their loaders), so whoever sees these cards can open them.
const PERSON_PAGES: { href: string; title: string; description: string; Icon: LucideIcon }[] = [
  {
    href: PEER_COMPARISON_PATH,
    title: "Akran karşılaştırması",
    description: "Bir kişinin iki dönemdeki akran puanları.",
    Icon: UsersRound,
  },
  {
    href: BASELINE_COMPARISON_PATH,
    title: "Başlangıç karşılaştırması",
    description: "Bir kişinin başlangıç envanteri ile güncel puanları.",
    Icon: Flag,
  },
];

function PersonPageCard({ href, title, description, Icon }: (typeof PERSON_PAGES)[number]) {
  return (
    <li>
      <Link
        href={href}
        className={`flex h-full items-center gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--accent-default)] ${FOCUS}`}
      >
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-card)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="font-heading text-h3 font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{description}</p>
        </div>
      </Link>
    </li>
  );
}

function Sparkline({ points }: { points: TeamStatus["points"] }) {
  // One sprint is not a trend.
  if (points.length < 2) return null;
  const step = 108 / (points.length - 1);
  const xy = points.map((point, i) => ({ x: 6 + i * step, y: 36 - (point.average / 5) * 32 }));
  const [last, previous] = [xy[xy.length - 1], xy[xy.length - 2]];
  return (
    <svg viewBox="0 0 120 40" aria-hidden="true" className="hidden h-10 w-30 shrink-0 sm:block">
      <polyline
        points={xy.map(({ x, y }) => `${x},${y}`).join(" ")}
        fill="none"
        stroke="var(--text-secondary)"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <circle cx={previous.x} cy={previous.y} r={4.5} fill={A} />
      <circle cx={last.x} cy={last.y} r={4.5} fill={B} />
    </svg>
  );
}

function TeamRow({ team }: { team: TeamStatus }) {
  const body = (
    <>
      <RankBadge rank={team.rank} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-[var(--text-primary)]">{team.name}</span>
        <span className="block text-sm text-[var(--text-secondary)]">
          {team.participantCount} katılımcı · {team.latest.label}
        </span>
        <MeterBar
          percent={scorePercent(team.latest.average)}
          size="sm"
          color={team.rank === 1 ? undefined : "var(--border-strong)"}
          className="mt-2 max-w-72"
        />
      </span>
      <Sparkline points={team.points} />
      <span className="flex shrink-0 flex-col items-end gap-x-4 sm:flex-row sm:items-center">
        <span className="font-heading text-h2 font-semibold tabular-nums">{formatScoreValue(team.latest.average)}</span>
        <span className="flex items-center gap-2 sm:w-28">
          {team.delta === null ? <span className="text-sm text-[var(--text-secondary)]">İlk sprint</span> : <Delta value={team.delta} />}
          {team.rankChange !== null && <RankChange value={team.rankChange} />}
        </span>
      </span>
    </>
  );
  const rowClass = "flex min-h-11 items-center gap-3 border-t border-[var(--border-default)] px-2 py-3.5 sm:gap-4";
  if (!team.previous) {
    return <li className={rowClass}>{body}</li>;
  }
  const side = (sprintId: number) => ({ kind: "sprint" as const, sprintId, teamId: team.teamId });
  return (
    <li>
      <Link
        href={buildGrowthHref({ kind: "sprint", first: side(team.previous.sprintId), second: side(team.latest.sprintId) })}
        className={`${rowClass} hover:bg-[var(--bg-row-hover)] ${FOCUS}`}
      >
        {body}
      </Link>
    </li>
  );
}

export function GrowthHomeView({ home }: { home: GrowthHome }) {
  return (
    <section className="space-y-5" aria-labelledby="growth-heading">
      {/* Efe (23 Ara): no description under the title; the choice cards start right below it. */}
      <PageHeader title="Gelişim Karşılaştırması" titleId="growth-heading" />

      {home.teams.length === 0 ? (
        <EmptyState
          icon={<ChartLine />}
          title="Henüz karşılaştırılacak sonuç yok"
          description="Bir sprintin sonuçları yayımlanınca karşılaştırma burada açılır."
          action={
            <Link href="/donemler" className={buttonVariants()}>
              Dönemlere git
            </Link>
          }
        />
      ) : (
        <>
          <ul className="grid gap-5 md:grid-cols-3">
            {KINDS.map((item) => (
              <KindCard key={item.kind} {...item} />
            ))}
          </ul>
          <ul className="grid gap-5 md:grid-cols-2">
            {PERSON_PAGES.map((item) => (
              <PersonPageCard key={item.href} {...item} />
            ))}
          </ul>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle as="h2">Ekipler ne durumda?</CardTitle>
                <CardDescription>
                  {home.teams.some((team) => team.previous)
                    ? "Son sprint puanına göre sıralı; puan ve sıra değişimi bir önceki sprinte göre. Karşılaştırmak için ekibe tıkla."
                    : "Son sprint puanına göre sıralı. Değişim, ikinci sprintin sonucu yayımlanınca görünür."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol>
                  {home.teams.map((team) => (
                    <TeamRow key={team.teamId} team={team} />
                  ))}
                </ol>
              </CardContent>
            </Card>
            {home.activeIteration && home.sinceTermStart && home.lastSprint ? (
              <RisersCard
                iterationName={home.activeIteration.name}
                sinceTermStart={home.sinceTermStart}
                lastSprint={home.lastSprint}
              />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle as="h2">Puanı en çok artan 5 kişi</CardTitle>
                </CardHeader>
                <CardContent>
                  <SectionNote>
                    {home.activeIteration ? `Aktif dönem: ${home.activeIteration.name}. ` : ""}
                    Bu liste, dönemde en az iki sprintin sonucu yayımlanınca dolar.
                  </SectionNote>
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}
    </section>
  );
}
