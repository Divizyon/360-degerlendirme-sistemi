// Sonuçlar → "Envanter sonuçları" (Efe, 22 Aralık 2026): seçili iterasyonun başlangıç ve bitiş envanteri.
// Program geneli (genel ortalama + bölüm tablosu), ekip × bölüm tablosu ve (yalnız program ekibine) kişi listesi.
// Kapsam başlık satırındaki ortak sprint seçiciden gelir: seçili sprintin iterasyonu ve ekibi ya da "Tüm sprintler · program
// geneli". Değerler get_inventory_section_progress'ten.
import { ClipboardList, ShieldCheck, TrendingUp, Users } from "lucide-react";
import type * as React from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Delta } from "@/components/ui-kit/change-bars";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";

import { formatOne } from "./format";
import { InventoryPeopleCard } from "./inventory-people-card";
import { INVENTORY_RESULTS_MESSAGES, type InventoryResultsData } from "./load-inventory-results";
import type { InventorySection, InventoryTriple } from "./program-inventory";
import { resultsModeLabel } from "./results-mode";
import { SprintResultsLink } from "./results-mode-switch";

function GapValue({ gap }: { gap: number | null }) {
  return gap === null ? <span className="text-[var(--text-secondary)]">—</span> : <Delta value={gap} />;
}

/** Ekip tablosu hücresi: "başlangıç → bitiş" ve altında fark. */
function TripleCell({ value }: { value: InventoryTriple }) {
  return (
    <div className="flex flex-col items-end gap-0.5">
      <span className="whitespace-nowrap tabular-nums">
        {formatOne(value.baseline)} → {formatOne(value.end)}
      </span>
      <GapValue gap={value.gap} />
    </div>
  );
}

function SectionTable({ sections }: { sections: readonly InventorySection[] }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Bölüm</TableHead>
            <TableHead numeric>Başlangıç</TableHead>
            <TableHead numeric>Bitiş</TableHead>
            <TableHead numeric>Fark</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sections.map((section) => (
            <TableRow key={section.section}>
              <TableCell className="font-semibold">{section.section}</TableCell>
              <TableCell numeric>{formatOne(section.baseline)}</TableCell>
              <TableCell numeric>{formatOne(section.end)}</TableCell>
              <TableCell numeric>
                <GapValue gap={section.gap} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function InventoryResultsView({
  data,
  selectors,
}: {
  data: InventoryResultsData;
  /** Dönem → Sprint → Ekip seçicileri (ResultsScopeSelectors); başlık satırının sağında durur. */
  selectors?: React.ReactNode;
}) {
  const director = data.audience === "director";
  // Efe (23 Ara): başlık görünümün adıdır; sprint görünümüne dönüş bağlantısı başlık satırında (sekme barı kalktı).
  const header = (
    <PageHeader
      title={resultsModeLabel("envanter")}
      actions={
        <>
          <SprintResultsLink iterationId={data.iterationId} />
          {selectors}
        </>
      }
    />
  );

  const inventory = data.inventory;
  if (inventory === null) {
    return (
      <div className="flex flex-col gap-5">
          {header}
        <EmptyState
          icon={<ClipboardList />}
          role="status"
          title={INVENTORY_RESULTS_MESSAGES.empty}
          description={
            data.selectedTeamId !== null
              ? `${data.scopeLabel}: ${INVENTORY_RESULTS_MESSAGES.emptyTeamDescription}`
              : INVENTORY_RESULTS_MESSAGES.emptyDescription
          }
        />
      </div>
    );
  }

  const sections = inventory.sections;
  return (
    <div className="flex flex-col gap-4">
      {header}
      {director && (
        <p className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--status-info-fg)_25%,transparent)] bg-[color-mix(in_srgb,var(--status-info-fg)_8%,var(--bg-surface))] p-3.5 text-sm">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--status-info-fg)]" />
          <span>
            Bu ekranda yalnızca <b>ortalamalar</b> var. Kişi bazında envanter sonuçları direktörlüğe gösterilmez.
          </span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Başlangıç envanteri ortalaması"
          value={formatOne(inventory.overall.baseline)}
          hint={`${data.scopeLabel} · ${inventory.overall.personCount} kişi`}
          icon={<ClipboardList />}
        />
        <KpiCard
          label="Bitiş envanteri ortalaması"
          value={formatOne(inventory.overall.end)}
          hint={`${inventory.overall.comparedCount} kişide iki envanter de var`}
          icon={<ClipboardList />}
          tone="success"
        />
        <KpiCard
          label="Fark (bitiş − başlangıç)"
          value={inventory.overall.gap === null ? "—" : <Delta value={inventory.overall.gap} className="text-2xl" />}
          hint="Ortalamalar iki envanteri de olan kişilerden"
          icon={<TrendingUp />}
        />
      </div>

      <SectionCard
        as="h2"
        title={data.selectedTeamId !== null ? "Bölüm bazında" : "Program geneli · bölüm bazında"}
        description={`${data.scopeLabel}${data.iterationName && data.selectedTeamId !== null ? ` (${data.iterationName})` : ""} · her satır o bölümdeki kişi değerlerinin ortalaması (1–5); yalnız iki envanteri de olan kişiler.`}
      >
        <SectionTable sections={sections} />
      </SectionCard>

      <SectionCard as="h2" title="Ekip bazında" description="Her hücre: başlangıç → bitiş, altında fark. Genel: ekipteki kişilerin ortalaması.">
        {inventory.teams.length === 0 ? (
          <EmptyState icon={<Users />} titleAs="h3" title={INVENTORY_RESULTS_MESSAGES.empty} description={INVENTORY_RESULTS_MESSAGES.emptyDescription} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ekip</TableHead>
                  <TableHead numeric>Genel</TableHead>
                  {sections.map((section) => (
                    <TableHead key={section.section} numeric>
                      {section.section}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventory.teams.map((team) => (
                  <TableRow key={team.teamId ?? 0}>
                    <TableCell className="font-semibold">
                      {team.teamName}
                      <span className="block text-xs font-normal text-[var(--text-secondary)]">{team.personCount} kişi</span>
                    </TableCell>
                    <TableCell numeric>
                      <TripleCell value={team.overall} />
                    </TableCell>
                    {team.sections.map((section) => (
                      <TableCell key={section.section} numeric>
                        <TripleCell value={section} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      {inventory.people && data.iterationId !== null && (
        <InventoryPeopleCard people={inventory.people} iterationId={data.iterationId}
          sprintId={data.selectedSprint?.id ?? null}
          teamId={data.selectedTeamId}
          scopeLabel={data.scopeLabel} />
      )}
    </div>
  );
}
