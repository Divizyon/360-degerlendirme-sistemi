"use client";

// Tekil akran değerlendirme kayıtları ekranı (US 6.3.2, T6.3.2-01, CU-z8r3feba69).
// Kayıtlar sunucudan gelir; burada yalnızca görselleştirilir ve filtrelenir.
import { ArrowRight, ChevronRight, Search, Users, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { selectClassName } from "@/features/period/form-styles";

import type { PeriodOption, RateeView } from "./load-peer-review-records";
import {
  buildPeerReviewNetwork,
  flattenEvaluationRows,
  getInitials,
  type EvaluationRow,
  type PeerReviewNetwork,
} from "./network";
import { PEER_REVIEW_RECORDS_MESSAGES as M } from "./rules";

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

const scoreFormat = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function PeerReviewRecordsView({
  periods,
  selectedPeriodId,
  ratees,
}: {
  periods: PeriodOption[];
  selectedPeriodId: string;
  ratees: RateeView[];
}) {
  const [query, setQuery] = useState("");
  const [selectedRow, setSelectedRow] = useState<EvaluationRow | null>(null);

  const allRows = flattenEvaluationRows(ratees);
  const network = buildPeerReviewNetwork(allRows);

  const normalizedQuery = query.trim().toLocaleLowerCase("tr");
  const visibleRows = normalizedQuery
    ? allRows.filter(
        (r) =>
          r.raterName.toLocaleLowerCase("tr").includes(normalizedQuery) ||
          r.rateeName.toLocaleLowerCase("tr").includes(normalizedQuery),
      )
    : allRows;

  const selectedPeriodTitle =
    periods.find((p) => p.id === selectedPeriodId)?.title ?? "Seçili dönem";

  useEffect(() => {
    if (!selectedRow) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedRow(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedRow]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <Field className="w-full sm:w-72">
            <FieldLabel htmlFor="donem">Dönem</FieldLabel>
            <select
              // Adres başka bir dönemle açılınca seçim de değişsin.
              key={selectedPeriodId}
              id="donem"
              name="donem"
              defaultValue={selectedPeriodId}
              className={selectClassName}
            >
              {periods.map((period) => (
                <option key={period.id} value={period.id}>
                  {period.title}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" variant="secondary">
            Göster
          </Button>
        </form>

        {periods.length > 1 && periods.length <= 4 && (
          <div className="flex flex-wrap gap-2" role="navigation" aria-label="Dönem kısayolları">
            {periods.map((period) => {
              const active = period.id === selectedPeriodId;
              return (
                <Link
                  key={period.id}
                  href={`/akran-degerlendirme-kayitlari?donem=${encodeURIComponent(period.id)}`}
                  className={`rounded-[var(--radius-button)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
                      : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-card)]"
                  }`}
                >
                  {period.title}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <StatusMessage variant="info">
        Bu kayıtlar akran değerlendirmesinde kimin kimi değerlendirdiğini gösterir. Sonuçlar yayımlanmadan da ve
        3&apos;ten az akran olsa da görünür; her görüntüleme kayda geçer. Katılımcılarla paylaşmayın.
      </StatusMessage>

      {ratees.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={M.noRecords}
          description="Akran değerlendirmeleri tamamlandıkça burada değerlendirilen kişiye göre listelenir."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_2fr]">
          {/* Network Graph Card */}
          <Card>
            <CardContent className="flex flex-col gap-3 p-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Değerlendirme ağı</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Kimin kimi değerlendirdiği · daire boyutu alınan değerlendirme sayısı
                </p>
              </div>
              <NetworkGraph network={network} />
            </CardContent>
          </Card>

          {/* Records Table */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-xs">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-secondary)]"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Kişi ara…"
                  aria-label="Değerlendiren veya değerlendirilen kişi ara"
                  className="h-10 w-full rounded-[var(--radius-field)] border border-[var(--border-default)] bg-[var(--bg-surface)] pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-default)] focus:outline-none"
                />
              </div>
              <p role="status" className="text-sm text-[var(--text-secondary)] tabular-nums">
                {visibleRows.length} değerlendirme
              </p>
            </div>

            {visibleRows.length === 0 ? (
              <EmptyState
                icon={<Users />}
                title="Eşleşen kayıt yok"
                description="Arama metnini değiştirin ya da temizleyin."
              />
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
                <Table>
                  <TableCaption className="sr-only">
                    {selectedPeriodTitle} akran değerlendirme kayıtları
                  </TableCaption>
                  <TableHeader>
                    <TableRow className="bg-[var(--bg-card)] hover:bg-[var(--bg-card)]">
                      <TableHead scope="col">Değerlendiren → Değerlendirilen</TableHead>
                      <TableHead scope="col">Tamamlandı</TableHead>
                      <TableHead scope="col" className="text-right">
                        Ortalama
                      </TableHead>
                      <TableHead scope="col">
                        <span className="sr-only">Detay</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleRows.map((row) => (
                      <TableRow
                        key={row.assignmentId}
                        onClick={() => setSelectedRow(row)}
                        className="cursor-pointer transition-colors hover:bg-[var(--accent-subtle)]"
                      >
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)] text-[11px] font-semibold text-[var(--text-primary)]">
                              {getInitials(row.raterName)}
                            </span>
                            <span className="font-semibold text-[var(--text-primary)]">{row.raterName}</span>
                            <ArrowRight aria-hidden="true" className="size-3.5 text-[var(--text-secondary)]" />
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[11px] font-semibold text-[var(--text-primary)]">
                              {getInitials(row.rateeName)}
                            </span>
                            <span className="font-semibold text-[var(--text-primary)]">{row.rateeName}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-[var(--text-secondary)] tabular-nums">
                          {row.completedAt ? dateFormat.format(new Date(row.completedAt)) : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.numericAverage !== null ? (
                            <span className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]">
                              {scoreFormat.format(row.numericAverage)}
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--text-secondary)]">
                              {row.answers.length} yanıt
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-[var(--text-secondary)]">
                          <ChevronRight aria-hidden="true" className="inline size-4" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedRow && (
        <EvaluationDrawer
          row={selectedRow}
          periodTitle={selectedPeriodTitle}
          onClose={() => setSelectedRow(null)}
        />
      )}
    </div>
  );
}

function NetworkGraph({ network }: { network: PeerReviewNetwork }) {
  const { nodes, edges } = network;
  if (nodes.length === 0) return null;

  const cx = 170;
  const cy = 150;
  const radius = 108;
  const positions = nodes.map((_, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / nodes.length;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius] as const;
  });

  return (
    <svg viewBox="0 0 340 300" className="mx-auto w-full max-w-[360px]" role="img" aria-label="Akran değerlendirme ağı">
      {edges.map((edge, idx) => {
        const [x1, y1] = positions[edge.fromIndex];
        const [x2, y2] = positions[edge.toIndex];
        const mx = (x1 + x2) / 2 + (y2 - y1) * 0.15;
        const my = (y1 + y2) / 2 - (x2 - x1) * 0.15;
        return (
          <path
            key={`${edge.fromIndex}-${edge.toIndex}-${idx}`}
            d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`}
            fill="none"
            stroke="var(--border-card)"
            strokeWidth={1.6}
          />
        );
      })}
      {positions.map(([x, y], index) => {
        const node = nodes[index];
        const r = Math.min(26, 14 + node.receivedCount * 2);
        const hasReceived = node.receivedCount > 0;
        return (
          <g key={node.name}>
            <circle
              cx={x}
              cy={y}
              r={r}
              fill={hasReceived ? "var(--bg-muted)" : "var(--bg-card)"}
              stroke={hasReceived ? "var(--accent-default)" : "var(--border-strong)"}
              strokeWidth={2}
              strokeDasharray={hasReceived ? undefined : "4 3"}
            >
              <title>{`${node.name} · ${node.receivedCount} değerlendirme aldı`}</title>
            </circle>
            <text
              x={x}
              y={y + 4}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--text-primary)"
              pointerEvents="none"
            >
              {node.initials}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function EvaluationDrawer({
  row,
  periodTitle,
  onClose,
}: {
  row: EvaluationRow;
  periodTitle: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-lg flex-col gap-5 overflow-y-auto border-l border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 id="record-drawer-title" className="text-lg font-semibold text-[var(--text-primary)]">
            Değerlendirme detayı
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Detayı kapat"
            className="inline-flex size-9 items-center justify-center rounded-[var(--radius-button)] text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-around gap-3 rounded-[var(--radius-card)] bg-[var(--bg-card)] p-4">
          <div className="flex flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)]">
              {getInitials(row.raterName)}
            </span>
            <span className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">{row.raterName}</span>
            <span className="text-xs text-[var(--text-secondary)]">Değerlendiren</span>
          </div>
          <ArrowRight aria-hidden="true" className="size-5 text-[var(--text-secondary)]" />
          <div className="flex flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)]">
              {getInitials(row.rateeName)}
            </span>
            <span className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">{row.rateeName}</span>
            <span className="text-xs text-[var(--text-secondary)]">Değerlendirilen</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2.5 py-1 font-semibold text-[var(--text-primary)]">
            {periodTitle}
          </span>
          {row.completedAt && (
            <span className="tabular-nums">Tamamlandı · {dateFormat.format(new Date(row.completedAt))}</span>
          )}
        </div>

        {row.answers.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{M.noAnswers}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {row.answers.map((answer, index) => {
              const numericScore = /^[1-5]$/.test(answer.answer.trim()) ? Number(answer.answer.trim()) : null;
              return (
                <div
                  key={`${answer.position ?? "x"}-${index}`}
                  className="rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-page)] p-4"
                >
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {answer.position !== null ? `${answer.position}. ` : ""}
                      {answer.question}
                    </span>
                    {answer.competency && (
                      <span className="shrink-0 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                        {answer.competency}
                      </span>
                    )}
                  </div>
                  {numericScore !== null ? (
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span
                          key={n}
                          className={`flex h-8 items-center justify-center rounded-[var(--radius-button)] text-xs font-semibold tabular-nums ${
                            n === numericScore
                              ? "bg-[var(--accent-default)] text-[var(--text-on-accent)]"
                              : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-[var(--radius-field)] bg-[var(--bg-card)] p-2.5 text-sm text-[var(--text-primary)]">
                      {answer.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
