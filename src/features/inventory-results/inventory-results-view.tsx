// Sonuçlar → "Envanter sonuçları" (Efe, 22 Aralık 2026): seçili iterasyonun başlangıç ve bitiş envanteri.
// Program geneli (genel ortalama + bölüm tablosu), ekip × bölüm tablosu ve (yalnız program ekibine) kişi listesi.
// Kapsam başlık satırındaki ortak sprint seçiciden gelir: seçili sprintin iterasyonu ve ekibi ya da "Tüm sprintler · program
// geneli". Değerler get_inventory_section_progress'ten.
import { ClipboardList, TrendingUp, Users } from "lucide-react";
import type * as React from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Delta } from "@/components/ui-kit/change-bars";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { InfoTip } from "@/components/ui-kit/info-tip";
import { PageHeader } from "@/components/ui-kit/page-header";
import { ROW_LINK_ROW, RowLink } from "@/components/ui-kit/row-link";
import { SectionCard } from "@/components/ui-kit/section-card";

import { formatOne } from "./format";
import { InventoryPeopleCard } from "./inventory-people-card";
import { INVENTORY_RESULTS_MESSAGES, type InventoryResultsData } from "./load-inventory-results";
import type { InventorySection, InventoryTriple } from "./program-inventory";
import { inventoryScopeHref, resultsModeLabel } from "./results-mode";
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
  // Direktöre gizlilik notu başlıktaki bilgi ipucunda (bant kalktı).
  const header = (
    <PageHeader
      title={
        director ? (
          <>
            {resultsModeLabel("envanter")}
            <InfoTip text="Yalnızca program ve ekip ortalamaları gösterilir; kişi bazında envanter sonuçları direktörlüğe açık değildir." />
          </>
        ) : (
          resultsModeLabel("envanter")
        )
      }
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

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Başlangıç envanteri ortalaması"
          value={formatOne(inventory.overall.baseline)}
          hint={`${inventory.overall.personCount} kişi`}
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
          icon={<TrendingUp />}
        />
      </div>

      <SectionCard
        as="h2"
        title={data.selectedTeamId !== null ? "Bölüm bazında" : "Program geneli · bölüm bazında"}
        description="1–5 ölçeği · yalnız iki envanteri de olan kişiler"
      >
        <SectionTable sections={sections} />
      </SectionCard>

      <SectionCard as="h2" title="Ekip bazında" description="Başlangıç → bitiş, altında fark">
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
                {inventory.teams.map((team) => {
                  // Satıra basınca üstteki Ekip seçicisi o ekibe geçer; seçici yalnız sprintin ekiplerini tanır.
                  const pickable = data.selectedTeamId === null && team.teamId !== null && (data.selectedSprint?.teamIds ?? []).includes(team.teamId);
                  return (
                    <TableRow key={team.teamId ?? 0} className={pickable ? ROW_LINK_ROW : undefined}>
                      <TableCell className="font-semibold">
                        {pickable ? (
                          <RowLink
                            href={inventoryScopeHref({ iterationId: data.iterationId, sprintId: data.selectedSprint?.id ?? null, teamId: team.teamId })}
                            scroll={false}
                          >
                            {team.teamName}
                          </RowLink>
                        ) : (
                          team.teamName
                        )}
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
                  );
                })}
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
