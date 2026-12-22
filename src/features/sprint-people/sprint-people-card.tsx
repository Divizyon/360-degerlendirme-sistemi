"use client";

// "Sprintin kişileri" kartı (Sonuçlar, yalnız program ekibi). Veri sunucuda rol kontrolünden sonra gelir;
// burada yalnız arama ve sıralama yapılır. Kişiye tıklayınca /sonuclar/ekipler/kisi/<id>?sprint=<id>.
import { ChevronRight, Search, Users } from "lucide-react";
import Link from "next/link";

import { levelStars } from "@/features/program-levels/iteration-level-card";
import { useState } from "react";

import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { HeatCell } from "@/components/ui-kit/heat-cell";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { SectionCard } from "@/components/ui-kit/section-card";

import { filterAndSortPeople, type SprintPeopleSort, type SprintPerson } from "./build-sprint-people";
import { personPageHref } from "./person-view-state";

const SORTS: { value: SprintPeopleSort; label: string }[] = [
  { value: "name", label: "Ada göre" },
  { value: "score", label: "Puana göre" },
  { value: "tasks", label: "Eksik göreve göre" },
];

function formatScore(value: number): string {
  return value.toFixed(1).replace(".", ",");
}

/** Kişi sayfası; Sonuçlar'da ekip seçiliyse ?ekip= geri dönüş için taşınır. */
export function personHref(participantId: string, sprintId: number, teamId: number | null = null): string {
  return personPageHref(participantId, sprintId, { teamId });
}

export function SprintPeopleCard({
  people,
  sprintId,
  sprintName,
  errorMessage,
  teamId = null,
}: {
  people: readonly SprintPerson[];
  sprintId: number;
  /** Sonuçlar'da seçili ekip (?ekip=); kişi bağlantısı geri dönüş için taşır. */
  teamId?: number | null;
  sprintName: string;
  errorMessage?: string;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SprintPeopleSort>("name");
  const visible = filterAndSortPeople(people, query, sort);

  return (
    <SectionCard
      as="h2"
      title="Sprintin kişileri"
      description={`${sprintName} · ${people.length} katılımcı · kişiye tıklayınca puanları, envanteri ve hakkında verilen yanıtlar açılır (yalnız program ekibi görür)`}
    >
      {errorMessage ? (
        <p className="text-sm text-[var(--status-error-fg)]">{errorMessage}</p>
      ) : people.length === 0 ? (
        <EmptyState icon={<Users />} titleAs="h3" title="Bu sprintte katılımcı yok" description="Yayımlanmış değerlendirmelerin katılımcıları burada listelenir." />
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
                    <TableHead numeric>Genel puan (1–5)</TableHead>
                    <TableHead>Seviye</TableHead>
                    <TableHead className="min-w-40">Görevleri</TableHead>
                    <TableHead>
                      <span className="sr-only">Yanıtları</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((person) => {
                    const percent = person.totalTasks === 0 ? 0 : (person.completedTasks / person.totalTasks) * 100;
                    return (
                      <TableRow key={person.participantId}>
                        <TableCell className="font-semibold">
                          <Link
                            href={personHref(person.participantId, sprintId, teamId)}
                            className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--accent-default)]"
                          >
                            {person.name}
                          </Link>
                        </TableCell>
                        <TableCell className="text-[var(--text-secondary)]">{person.teamNames.join(", ")}</TableCell>
                        <TableCell numeric>
                          <HeatCell
                            score={person.score}
                            text={person.score === null ? "" : formatScore(person.score)}
                            empty="—"
                          />
                        </TableCell>
                        <TableCell>
                          {person.levelLabel ? (
                            <span className="whitespace-nowrap">
                              {person.levelLabel}
                              {person.levelRank && (
                                <span
                                  aria-label={`${person.levelRank.total} seviyeden ${person.levelRank.rank}.`}
                                  className="ml-1.5 tracking-[2px] text-[var(--accent-text)]"
                                >
                                  {levelStars(person.levelRank.rank, person.levelRank.total)}
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-[var(--text-secondary)]">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <MeterBar percent={percent} size="sm" className="w-20" />
                            <span className="text-sm tabular-nums">
                              {person.completedTasks}/{person.totalTasks}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            href={personHref(person.participantId, sprintId, teamId)}
                            aria-label={`${person.name}: puanlar ve yanıtlar`}
                            className="inline-flex text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <ChevronRight aria-hidden="true" className="size-4" />
                          </Link>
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
