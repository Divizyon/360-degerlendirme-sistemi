// One page report card of the selected period; saved as PDF from the browser's print window.
// Comments are not part of it.
import Link from "next/link";

import { PrintButton } from "@/components/print-button";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { formatScore, RELATIONS } from "./calculate-results";
import { LightPrint } from "./light-print";
import { hasScore, type JourneyPeriod, strengthsAndGrowth } from "./my-journey";
import { myResultsHref } from "./my-results-nav";
import { RELATION_SHORT_LABELS } from "./result-pieces";

const text = (score: number | null) => (score === null ? "—" : formatScore(score));

export function MyReportCard({ period, fullName }: { period: JourneyPeriod; fullName: string | null }) {
  const { strengths, growth } = strengthsAndGrowth(period);
  const list = (items: typeof strengths) => items.map((item) => `${item.name} (${formatScore(item.score)})`).join(", ");
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <LightPrint />
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={myResultsHref({ periodId: period.id })} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ← Sonuçlarıma dön
        </Link>
        <PrintButton label="PDF olarak kaydet" />
        <p className="text-sm text-[var(--text-secondary)]">Açılan pencerede hedef olarak “PDF olarak kaydet”i seç.</p>
      </div>
      <article className="flex flex-col gap-6 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-8 print:border-0 print:bg-transparent print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1>{fullName ?? "Sonuç karnem"}</h1>
            <p className="mt-1 text-[var(--text-secondary)]">{period.title}</p>
          </div>
          <div className="text-right">
            <p className="font-heading text-display font-semibold tabular-nums">
              {text(period.overall)}
              <span className="ml-1 text-base font-normal text-[var(--text-secondary)]">/ 5</span>
            </p>
            <p className="text-sm text-[var(--text-secondary)]">Genel dönem puanı</p>
          </div>
        </div>
        <section className="flex flex-col gap-3">
          <h2 className="text-h3">Yetkinlik puanların (1–5)</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Yetkinlik</TableHead>
                {RELATIONS.map((relation) => (
                  <TableHead key={relation} scope="col" numeric>
                    {RELATION_SHORT_LABELS[relation]}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {period.competencies.filter(hasScore).map((item) => (
                <TableRow key={item.id}>
                  <TableHead scope="row">{item.name}</TableHead>
                  {RELATIONS.map((relation) => (
                    <TableCell key={relation} numeric>
                      {text(item.scores[relation])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
        {strengths.length > 0 && (
          <>
            <section className="flex flex-col gap-1">
              <h2 className="text-h3">Güçlü yönlerin</h2>
              <p>{list(strengths)}</p>
            </section>
            <section className="flex flex-col gap-1">
              <h2 className="text-h3">Gelişim alanların</h2>
              <p>{list(growth)}</p>
            </section>
          </>
        )}
        <p className="text-sm text-[var(--text-secondary)]">
          {strengths.length > 0 && "Güçlü yönler ve gelişim alanları akran ve mentor ortalamasına göre sıralanır. "}
          Akran puanları tek ortalamadır, kimin hangi puanı verdiği gösterilmez.
        </p>
      </article>
    </div>
  );
}
