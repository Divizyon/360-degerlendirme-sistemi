"use client";

// "Envanter sonuçları" kişi listesi (yalnız program ekibi; veri sunucuda rol kontrolünden sonra gelir).
// Burada yalnız arama ve sıralama yapılır. Kişiye tıklayınca kişi sayfasının Envanter sekmesi açılır; "Cevaplar"
// envanter görünümündeki kişi ayrıntısını (profil ve ham cevaplar; eski Başlangıç envanteri sonuçları sayfası) açar.
import { ChevronRight, ListChecks, Search, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Delta } from "@/components/ui-kit/change-bars";
import { SectionCard } from "@/components/ui-kit/section-card";
import { EXCLUSION_REASONS } from "@/features/mentor-inventory-progress/inventory-progress";
import { inventoryResultsHref } from "@/features/baseline-inventory-results/params";
import { personPageHref } from "@/features/sprint-people/person-view-state";

import { filterAndSortInventoryPeople, type InventoryPeopleSort, type InventoryPerson } from "./program-inventory";
import { formatOne } from "./format";

const SORTS: { value: InventoryPeopleSort; label: string }[] = [
  { value: "name", label: "Ada göre" },
  { value: "gap", label: "Farka göre" },
  { value: "end", label: "Bitişe göre" },
];

export function inventoryPersonHref(
  person: Pick<InventoryPerson, "participantId" | "sprintId">,
  teamId: number | null = null,
): string | null {
  return person.sprintId === null ? null : personPageHref(person.participantId, person.sprintId, { tab: "envanter", teamId });
}

/** Kişi ayrıntısı: profil ve ham cevaplar (aynı iterasyon ve ekip); üst barda seçili sprint ve ekip korunur. */
export function inventoryAnswersHref(
  person: Pick<InventoryPerson, "participantId" | "teamId">,
  iterationId: number,
  sprintId: number | null = null,
  teamId: number | null = null,
): string {
  const href = inventoryResultsHref({ iterationId, squadId: person.teamId, participantId: person.participantId, tab: "baseline" });
  return `${href}${sprintId ? `&sprint=${sprintId}` : ""}${teamId ? `&ekip=${teamId}` : ""}`;
}

export function InventoryPeopleCard({
  people,
  iterationId,
  sprintId = null,
  teamId = null,
  scopeLabel,
}: {
  people: readonly InventoryPerson[];
  iterationId: number;
  /** Üst barda seçili sprint (Cevaplar bağlantısında korunur). */
  sprintId?: number | null;
  /** Üst barda seçili ekip (Cevaplar bağlantısında korunur); null "Tüm ekipler". */
  teamId?: number | null;
  /** "Divizyon Günlüğü · Sprint 1" ya da "Program geneli · 2026 Güz Dönemi". */
  scopeLabel: string;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<InventoryPeopleSort>("name");
  const visible = filterAndSortInventoryPeople(people, query, sort);

  return (
    <SectionCard
      as="h2"
      title="Kişi bazında"
      description={`${scopeLabel} · ${people.length} kişi · kişiye tıklayınca kişi sayfasının Envanter sekmesi açılır (yalnız program ekibi görür)`}
    >
      {people.length === 0 ? (
        <EmptyState icon={<Users />} titleAs="h3" title="Envanter sonucu yok" description="Bu iterasyonda kişi bazında envanter satırı yok." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-secondary)]"
              />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Kişi ya da ekip ara…"
                aria-label="Kişi ya da ekip ara"
                className="pl-9"
              />
            </div>
            <div role="group" aria-label="Sıralama" className="flex flex-wrap gap-2">
              {SORTS.map((option) => (
                <Chip key={option.value} type="button" selected={sort === option.value} onClick={() => setSort(option.value)}>
                  {option.label}
                </Chip>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Aramayla eşleşen kişi yok.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kişi</TableHead>
                    <TableHead>Ekip</TableHead>
                    <TableHead numeric>Başlangıç</TableHead>
                    <TableHead numeric>Bitiş</TableHead>
                    <TableHead numeric>Fark</TableHead>
                    <TableHead>
                      <span className="sr-only">Profil ve cevaplar</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((person) => {
                    const href = inventoryPersonHref(person, teamId);
                    return (
                      <TableRow key={person.key}>
                        <TableCell className="font-semibold">
                          {href ? (
                            <Link
                              href={href}
                              className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--accent-default)]"
                            >
                              {person.name}
                            </Link>
                          ) : (
                            person.name
                          )}
                        </TableCell>
                        <TableCell className="text-[var(--text-secondary)]">{person.teamName}</TableCell>
                        <TableCell numeric>{formatOne(person.baseline)}</TableCell>
                        <TableCell numeric>{formatOne(person.end)}</TableCell>
                        <TableCell numeric>
                          {person.gap !== null ? (
                            <Delta value={person.gap} />
                          ) : (
                            <span className="text-sm text-[var(--text-secondary)]">
                              {person.status === "compared" ? "—" : EXCLUSION_REASONS[person.status]}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-3">
                          <Link
                            href={inventoryAnswersHref(person, iterationId, sprintId, teamId)}
                            aria-label={`${person.name}: envanter profili ve cevapları`}
                            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold whitespace-nowrap text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline"
                          >
                            <ListChecks aria-hidden="true" className="size-4" />
                            Cevaplar
                          </Link>
                          {href && (
                            <Link
                              href={href}
                              aria-label={`${person.name}: envanter sonucu`}
                              className="inline-flex text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              <ChevronRight aria-hidden="true" className="size-4" />
                            </Link>
                          )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
}
