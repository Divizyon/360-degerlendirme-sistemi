// "Katılımcılar" page: one flat table of everyone (participants, program team,
// directors, mentors), kind tabs with counts and a name search. No grouping
// (user, 20 Ara). A name opens the person's page (EK 3).
import { Check, Plus, SearchX } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SoftGetForm } from "@/components/ui-kit/soft-get-form";
import { pillClass } from "@/lib/ui-kit/segmented";

import { NEW_PARTICIPANT_PATH, PARTICIPANTS_PATH, personHref } from "./paths";
import {
  buildRosterEntries,
  countByKind,
  filterEntries,
  fullName,
  initials,
  mainSquads,
  PERSON_KIND_LABELS,
  PERSON_KIND_TAB_LABELS,
  PERSON_KINDS,
  rosterHref,
  SQUAD_ROLE_LABELS,
  visibleEntries,
  type PersonKind,
  type RosterData,
  type RosterFilters,
} from "./roster";

export const PARTICIPANTS_TITLE = "Katılımcılar";

export function participantsDescription(data: RosterData): string {
  const counts = countByKind(buildRosterEntries(data));
  return `${mainSquads(data.squads).length} squad · ${counts.katilimci} katılımcı · toplam ${counts.all} kişi`;
}

const EMPTY = "—";

export function ParticipantsView({
  data,
  filters,
  canAdd = false,
  notice = null,
}: {
  data: RosterData;
  filters: RosterFilters;
  /** Shows "Kişi ekle" (program team only; the action checks again). */
  canAdd?: boolean;
  /** Success message after an action (e.g. "Kişi silindi."). */
  notice?: string | null;
}) {
  const entries = visibleEntries(buildRosterEntries(data), filters.showInactive);
  const counts = countByKind(entries);
  const shown = filterEntries(entries, filters);
  const tabs: { kind: PersonKind | null; label: string; count: number }[] = [
    { kind: null, label: "Tümü", count: counts.all },
    ...PERSON_KINDS.map((kind) => ({ kind, label: PERSON_KIND_TAB_LABELS[kind], count: counts[kind] })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={PARTICIPANTS_TITLE}
        description={participantsDescription(data)}
        actions={
          canAdd ? (
            <Link href={NEW_PARTICIPANT_PATH} className={buttonVariants({ variant: "default" })}>
              <Plus aria-hidden="true" />
              Kişi ekle
            </Link>
          ) : null
        }
      />

      {notice ? <StatusMessage variant="success">{notice}</StatusMessage> : null}

      <div className="flex flex-col gap-4">
        <nav aria-label="Kişi türü" className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const selected = tab.kind === filters.kind;
            return (
              <Link
                key={tab.kind ?? "all"}
                href={rosterHref(PARTICIPANTS_PATH, { ...filters, kind: tab.kind })}
                aria-current={selected ? "page" : undefined}
                scroll={false}
                className={pillClass(selected)}
              >
                {tab.label}
                <span className="tabular-nums">{tab.count}</span>
              </Link>
            );
          })}
        </nav>

        <SoftGetForm aria-label="Kişi ara" className="flex flex-wrap items-end gap-3">
          {filters.kind ? <input type="hidden" name="tur" value={filters.kind} /> : null}
          {filters.showInactive ? <input type="hidden" name="pasif" value="1" /> : null}
          <Field className="w-full sm:w-72">
            <FieldLabel htmlFor="q">Ad ile ara</FieldLabel>
            <Input
              key={`q-${filters.query}`}
              id="q"
              name="q"
              type="search"
              defaultValue={filters.query}
              placeholder="Ad ya da soyad"
              autoComplete="off"
            />
          </Field>
          <Button type="submit" variant="secondary">
            Ara
          </Button>
          {filters.query ? (
            <Link
              href={rosterHref(PARTICIPANTS_PATH, { ...filters, query: "" })}
              className={buttonVariants({ variant: "ghost" })}
            >
              Temizle
            </Link>
          ) : null}
          {/* A toggle link (GET): "Pasifleri göster", off by default. */}
          <Link
            href={rosterHref(PARTICIPANTS_PATH, { ...filters, showInactive: !filters.showInactive })}
            scroll={false}
            className={`${pillClass(filters.showInactive)} self-center`}
            aria-label={filters.showInactive ? "Pasifleri göster: açık. Kapatmak için seç." : "Pasifleri göster: kapalı. Açmak için seç."}
          >
            {filters.showInactive ? <Check aria-hidden="true" className="size-4" /> : null}
            Pasifleri göster
          </Link>
        </SoftGetForm>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="Eşleşen kişi yok"
          description={
            filters.kind !== null || filters.query !== ""
              ? "Seçtiğin türe ya da aramaya uyan kimse bulunamadı. Türü değiştir ya da aramayı temizle."
              : "Henüz kimse eklenmemiş."
          }
        />
      ) : (
        <Table aria-label="Kişiler">
          <TableHeader>
            <TableRow>
              <TableHead>Ad soyad</TableHead>
              <TableHead>Tür</TableHead>
              <TableHead>Squad</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Durum</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((entry) => (
              // EK 4: the whole row opens the person's page. The name stays a real
              // <Link>; its ::after covers the row (the row is `relative`), so it
              // stays a server-rendered link (keyboard, middle-click, screen reader).
              // The first cell is not sticky on mobile here: a positioned cell
              // would clip the stretched area to that cell.
              <TableRow
                key={entry.person.id}
                data-person-row=""
                className="relative cursor-pointer has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2 has-[a:focus-visible]:outline-[var(--accent-default)]"
              >
                <TableCell className="max-sm:first:static">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-inverse)] text-sm font-semibold text-[var(--text-on-inverse)]"
                    >
                      {initials(entry.person)}
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={personHref(entry.person.id)}
                        className="font-semibold underline-offset-4 outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
                      >
                        {fullName(entry.person)}
                      </Link>
                      {entry.title ? (
                        <p className="text-sm text-[var(--text-secondary)]">{entry.title}</p>
                      ) : null}
                    </div>
                  </div>
                </TableCell>
                <TableCell>{PERSON_KIND_LABELS[entry.kind]}</TableCell>
                <TableCell>{entry.squads.length > 0 ? entry.squads.join(", ") : EMPTY}</TableCell>
                <TableCell>{entry.squadRole ? SQUAD_ROLE_LABELS[entry.squadRole] : EMPTY}</TableCell>
                <TableCell>
                  {entry.person.isActive ? (
                    <Badge variant="success">Aktif</Badge>
                  ) : (
                    <Badge variant="neutral">Pasif</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {shown.length > 0 && shown.length !== counts.all ? (
        <p role="status" className="text-sm text-[var(--text-secondary)]">
          {shown.length} / {counts.all} kişi gösteriliyor.
        </p>
      ) : null}
    </div>
  );
}
