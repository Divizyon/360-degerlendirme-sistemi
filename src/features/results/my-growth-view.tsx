// "Gelişimim" tab: every sprint together, then the inventory from start to end.
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import type { ActionResult } from "@/lib/action-result";
import { scoreScale } from "@/features/growth-comparison/side-style";
import { cn } from "@/lib/utils";

import { SelfOthersCard } from "./journey-cards";
import { MyCompetencyHeatTable } from "./my-competency-heat-table";
import type { MyInventoryPageData } from "./my-inventory-progress";
import { MY_INVENTORY_STATUS_NOTES } from "./my-inventory-progress";
import type { JourneyPeriod } from "./my-journey";
import type { LoadedPeriod } from "./my-journey-data";
import { mostImprovedSentence } from "./my-result-sentences";
import { myResultsHref } from "./my-results-nav";
import { ChangeRow, ChangeRowAxis, ChangeRowLegend, Insight, SinglePeriodNote } from "./result-pieces";
import { formatWeight } from "./weight-breakdown-rows";

const WEIGHT_NAMES = { self: "öz", teammate: "akran", mentor: "mentor", program_team: "program ekibi" } as const;

export function MyGrowthView({
  periods,
  inventory,
}: {
  /** Oldest first, at least one. */
  periods: readonly LoadedPeriod[];
  inventory: ActionResult<MyInventoryPageData>;
}) {
  const journey = periods.map((period) => period.journey);
  const newest = periods[periods.length - 1];
  return (
    <div className="flex flex-col gap-5">
      {journey.length > 1 ? (
        <SelfOthersCard periods={journey} />
      ) : (
        <SinglePeriodNote
          title="Gelişim grafiklerin ikinci sprintle başlar"
          description="Çizgi için en az iki yayımlanmış sprint gerekiyor. Şimdilik ilk sprintinde kim nasıl değerlendirdi, ona bak."
          period={journey[0]}
        />
      )}
      <MyCompetencyHeatTable
        periods={journey}
        commentLinks={newest.view.competencies.flatMap((item) => {
          const count = item.comments.reduce((sum, group) => sum + group.texts.length, 0);
          return count === 0
            ? []
            : [
                {
                  competencyId: item.id,
                  count,
                  href: myResultsHref({ view: "yorumlar", periodId: newest.view.period.id, competencyId: item.id }),
                },
              ];
        })}
        note={weightNote(journey)}
      >
        <Raters newest={newest} />
      </MyCompetencyHeatTable>
      <InventoryCard inventory={inventory} />
    </div>
  );
}

const MISSING_NOTE = "Yetkinliği puanlamayanlar hesaba girmez; akran ve mentor puanı yoksa ortalama çıkmaz.";

function weightNote(journey: readonly JourneyPeriod[]): string {
  const texts = new Set(
    journey.map((period) =>
      (period.weights ?? []).map(({ relation, weight }) => `${WEIGHT_NAMES[relation]} ${formatWeight(weight)}`).join(", "),
    ),
  );
  const [only] = texts;
  const program = journey.some((period) => period.weights?.some(({ relation }) => relation === "program_team"))
    ? ""
    : " Program ekibi puanı genel ortalamaya katılmaz.";
  if (texts.size > 1) return `Genel ortalama her sprintin kendi ağırlıklarıyla hesaplanır. ${MISSING_NOTE}${program}`;
  return only ? `Genel ortalama: ${only}. ${MISSING_NOTE}${program}` : "Ağırlıklar okunamadığı için genel ortalama gösterilemiyor.";
}

/** Who gave the newest scores. Peers are only a number (anonymity, AGENTS.md §6). */
function Raters({ newest }: { newest: LoadedPeriod }) {
  const cells = newest.view.competencies.flatMap((item) => item.relations);
  const peers = Math.max(0, ...cells.flatMap((cell) => (cell.relation === "teammate" ? [cell.raterCount ?? 0] : [])));
  const namesOf = (relation: "mentor" | "program_team") =>
    [...new Set(cells.flatMap((cell) => (cell.relation === relation ? cell.raters.map((rater) => rater.raterName) : [])))]
      .sort((a, b) => a.localeCompare(b, "tr"))
      .join(", ") || "—";
  const items = [
    ["Akran", peers > 0 ? `${peers} kişi, anonim` : "—"],
    ["Mentor", namesOf("mentor")],
    ["Program ekibi", namesOf("program_team")],
  ];
  return (
    <details className="border-t border-[var(--border-default)] pt-3">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]">
        Kimler değerlendirdi?
      </summary>
      <p className="mb-3 text-sm text-[var(--text-secondary)]">{newest.view.period.title}</p>
      <dl className="grid gap-4 sm:grid-cols-3">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function InventoryCard({ inventory }: { inventory: ActionResult<MyInventoryPageData> }) {
  const progress = inventory.ok ? inventory.data.progress : null;
  // One zoomed axis for all the sections (Efe 23 Ara), as on the competency rows.
  const inventoryScale = scoreScale(progress?.sections.flatMap((item) => [item.baseline, item.end]) ?? []);
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle as="h2">Envanter gelişimin</CardTitle>
          <CardDescription>
            Program başındaki ve dönem sonundaki envanterin. Sprint puanına eklenmez.
            {progress && inventory.ok && inventory.data.groups.length > 1 ? ` ${progress.group.label}.` : ""}
          </CardDescription>
        </div>
        {progress && <ChangeRowLegend first="Başlangıç" second="Bitiş" />}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!inventory.ok ? (
          <StatusMessage variant="error">{inventory.message}</StatusMessage>
        ) : !progress ? (
          <p className="text-[var(--text-secondary)]">
            Yayımlanmış envanter sonucun henüz yok. Yayımlanınca başlangıç ve bitiş puanların burada görünür.
          </p>
        ) : (
          <>
            {progress.status !== "compared" && (
              <StatusMessage variant="info">{MY_INVENTORY_STATUS_NOTES[progress.status]}</StatusMessage>
            )}
            <ul>
              {progress.sections.map((item) => (
                <ChangeRow
                  key={item.section}
                  name={item.section}
                  first={item.baseline}
                  second={item.end}
                  difference={item.gap}
                  scale={inventoryScale}
                />
              ))}
            </ul>
            <ChangeRowAxis scale={inventoryScale} />
            <Insight>
              {mostImprovedSentence(
                progress.sections.map((item) => ({ name: item.section, difference: item.gap === null ? null : Math.round(item.gap * 10) / 10 })),
                "bölümünde",
              )}
            </Insight>
            <Link
              href="/sonuclarim/envanter-gelisimi"
              // Efe (23 Ara): a link that changes the page is a button (outline, ArrowRight).
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit")}
            >
              Cevap değişimleri ve bütün ayrıntılar <ArrowRight aria-hidden="true" />
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}
