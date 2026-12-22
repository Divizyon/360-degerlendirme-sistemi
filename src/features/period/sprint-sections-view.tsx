"use client";

// The sprint page's filter and its sections: one per squad with its evaluations in order, then the
// inventories (not split by squad: one entry per kind). Everything is already on the page, so a choice
// applies at once in the browser; the address keeps it for reload, back and sharing. The choices are
// links, so they also work before the script loads.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { ChevronRight, ClipboardList } from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { MeterBar } from "@/components/ui-kit/meter-bar";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";
import { TONE_ICON_CLASSES } from "@/lib/ui-kit/tones";

import { periodDetailPath } from "./period-detail";
import { SprintFilterSelect } from "./sprint-filter-select";
import { SprintSquadCards } from "./period-list";
import { completionPercent } from "./period-overview-table";
import { OverviewStatusPill } from "./period-overview-table-view";
import {
  ALL_SPRINT_EVALUATIONS,
  filterSprintSections,
  INVENTORY_EVALUATION,
  knownFilters,
  parseSprintPageFilters,
  sprintFilterHref,
  sprintFilterOptions,
  sprintViewOf,
  type SprintInventory,
  type SprintPageFilters,
  type SprintSections,
} from "./sprint-sections";

const CARD_CLASS =
  "rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]";
/** Value of each menu's "all" choice (Tüm squadlar, Tüm türler, İkisi de). */
const ALL_VALUE = "tum";
const FOCUS_CLASS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export function SprintSectionsView({
  sections,
  pageHref,
  canManage,
  canDelete,
}: {
  sections: SprintSections;
  pageHref: string;
  canManage: boolean;
  canDelete: boolean;
}) {
  // The address is the only state: Next.js updates this hook on history.replaceState too.
  const filters = knownFilters(sections, parseSprintPageFilters(Object.fromEntries(useSearchParams())));
  const shown = filterSprintSections(sections, filters);

  return (
    <>
      <SprintFilter sections={sections} filters={filters} pageHref={pageHref} />
      {shown.squads.map((squad) => {
        const headingId = `squad-${squad.teamId}`;
        return (
          <section key={squad.teamId} aria-labelledby={headingId} className="flex flex-col gap-3">
            <h2 id={headingId} className="text-h2 font-semibold text-[var(--text-primary)]">
              {squad.label} · {squad.name}
            </h2>
            {squad.cards.length > 0 ? (
              <SprintSquadCards cards={squad.cards} canManage={canManage} canDelete={canDelete} />
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Henüz değerlendirme yok.</p>
            )}
          </section>
        );
      })}
      {shown.inventories.length > 0 && <InventorySection inventories={shown.inventories} />}
      {shown.squads.length === 0 && shown.inventories.length === 0 && (
        <p className="text-sm text-[var(--text-secondary)]">Bu squad’da seçilen türde değerlendirme yok.</p>
      )}
    </>
  );
}

function SprintFilter({
  sections,
  filters,
  pageHref,
}: {
  sections: SprintSections;
  filters: SprintPageFilters;
  pageHref: string;
}) {
  const options = sprintFilterOptions(sections);
  const view = sprintViewOf(filters);
  const { teamId, evaluation } = filters;
  // Without the tabs the page has one view, so its own choices are always shown.
  const showTypes = options.types.length > 1 && (view === ALL_SPRINT_EVALUATIONS || options.views.length === 0);
  const showSquads = options.squads.length > 1 && view !== INVENTORY_EVALUATION;
  const showKinds = options.inventoryKinds.length > 0 && (view === INVENTORY_EVALUATION || options.views.length === 0);
  if (options.views.length === 0 && !showTypes && !showSquads && !showKinds) return null;

  const link = (next: SprintPageFilters) => sprintFilterHref(pageHref, next);
  // A chosen evaluation type (not a view or an inventory kind), and the "all types" address.
  const typeChoice = options.types.some((option) => option.value === evaluation) ? evaluation : undefined;
  const typeReset = options.views.length > 0 ? ALL_SPRINT_EVALUATIONS : undefined;
  const filtered = (showSquads && teamId !== undefined) || (showTypes && typeChoice !== undefined);
  // How many evaluations a choice shows, together with the other filter.
  const countText = (next: SprintPageFilters) => {
    const count = filterSprintSections(sections, next).squads.reduce((sum, squad) => sum + squad.cards.length, 0);
    return `${count} değerlendirme`;
  };
  return (
    <div role="group" aria-label="Değerlendirmeleri filtrele" className="flex flex-col gap-4">
      {options.views.length > 0 && (
        <nav aria-label="Değerlendirme türü" className={cn(SEGMENTED_RAIL_CLASS, "w-full sm:w-fit")}>
          {[{ value: undefined, label: "Tümü" }, ...options.views].map((option) => (
            <FilterLink
              key={option.label}
              href={link({ evaluation: option.value })}
              selected={view === (option.value ?? "all")}
              className={segmentedButtonClass(
                view === (option.value ?? "all"),
                "min-h-11 flex-1 justify-center px-2 text-center sm:min-h-9 sm:flex-none sm:px-4",
              )}
            >
              {option.label}
            </FilterLink>
          ))}
        </nav>
      )}
      {(showSquads || showTypes || showKinds) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {showSquads && (
            <SprintFilterSelect
              label="Squad"
              selectedValue={teamId === undefined ? ALL_VALUE : String(teamId)}
              options={[
                {
                  value: ALL_VALUE,
                  label: "Tüm squadlar",
                  description: countText({ evaluation: typeChoice }),
                  href: link({ evaluation }),
                },
                ...options.squads.map((option) => ({
                  value: option.value,
                  label: option.label,
                  description: countText({ teamId: Number(option.value), evaluation: typeChoice }),
                  href: link({ teamId: Number(option.value), evaluation: evaluation ?? ALL_SPRINT_EVALUATIONS }),
                })),
              ]}
            />
          )}
          {showTypes && (
            <SprintFilterSelect
              label="Tür"
              selectedValue={typeChoice ?? ALL_VALUE}
              options={[
                {
                  value: ALL_VALUE,
                  label: "Tüm türler",
                  description: countText({ teamId }),
                  href: link({ teamId, evaluation: typeReset }),
                },
                ...options.types.map((option) => ({
                  value: option.value,
                  label: option.label,
                  description: countText({ teamId, evaluation: option.value }),
                  href: link({ teamId, evaluation: option.value }),
                })),
              ]}
            />
          )}
          {showKinds && (
            <SprintFilterSelect
              label="Envanter"
              selectedValue={options.inventoryKinds.some((option) => option.value === evaluation) ? evaluation! : ALL_VALUE}
              options={[
                {
                  value: ALL_VALUE,
                  label: "İkisi de",
                  href: link({ evaluation: options.views.length > 0 ? INVENTORY_EVALUATION : undefined }),
                },
                ...options.inventoryKinds.map((option) => ({
                  value: option.value,
                  label: option.label,
                  href: link({ evaluation: option.value }),
                })),
              ]}
            />
          )}
          {filtered && (
            <FilterLink
              href={link({ evaluation: showTypes ? typeReset : evaluation })}
              selected={false}
              className={cn("text-sm font-semibold text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline", FOCUS_CLASS)}
            >
              Filtreleri temizle
            </FilterLink>
          )}
        </div>
      )}
    </div>
  );
}

function FilterLink({
  href,
  selected,
  className,
  children,
}: {
  href: string;
  selected: boolean;
  className: string;
  children: ReactNode;
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    // A new tab or window keeps the browser's own behaviour.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.replaceState(null, "", href);
  }
  return (
    <a href={href} aria-current={selected ? "true" : undefined} onClick={onClick} className={className}>
      {children}
    </a>
  );
}

function InventorySection({ inventories }: { inventories: readonly SprintInventory[] }) {
  return (
    <section aria-labelledby="sprint-inventories" className="flex flex-col gap-3">
      <h2 id="sprint-inventories" className="text-h2 font-semibold text-[var(--text-primary)]">
        Envanter testleri
      </h2>
      {inventories.map((inventory) => (
        <InventoryCard key={inventory.source} inventory={inventory} />
      ))}
    </section>
  );
}

/** One inventory for the whole program period; the stored squad periods are behind "Kayıtları yönet". */
function InventoryCard({ inventory }: { inventory: SprintInventory }) {
  const { summary, periods } = inventory;
  const meta = [
    summary && summary.participantCount !== null ? `${summary.participantCount} katılımcı` : null,
    inventory.dateRange || null,
    summary && summary.assigned > 0 ? `${summary.completed} / ${summary.assigned} tamamlandı` : "Henüz atama yok",
  ].filter((part): part is string => part !== null);

  return (
    <article className={cn(CARD_CLASS, "flex flex-col gap-4 p-5")}>
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-[var(--radius-card)] [&_svg]:size-4",
            TONE_ICON_CLASSES.accent,
          )}
        >
          <ClipboardList />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-h3 font-semibold text-[var(--text-primary)]">{inventory.title}</h3>
          <p className="text-sm text-[var(--text-secondary)] tabular-nums">{meta.join(" · ")}</p>
        </div>
        <OverviewStatusPill status={inventory.status} />
      </div>
      {summary && summary.assigned > 0 && (
        <MeterBar
          size="sm"
          percent={completionPercent(summary.completed, summary.assigned)}
          label={`${inventory.title} tamamlanma oranı`}
        />
      )}
      {periods.length === 1 ? (
        <Link href={periodDetailPath(periods[0]!.id)} className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
          Envanteri yönet
        </Link>
      ) : (
        <details className="group">
          <summary
            className={cn(
              "flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-[var(--text-primary)] [&::-webkit-details-marker]:hidden",
              FOCUS_CLASS,
            )}
          >
            <ChevronRight aria-hidden="true" className="size-4 transition-transform group-open:rotate-90" />
            Kayıtları yönet ({periods.length})
          </summary>
          <ul className="flex flex-col divide-y divide-[var(--border-default)]">
            {periods.map((period) => (
              <li key={period.id}>
                <Link
                  href={periodDetailPath(period.id)}
                  className={cn("flex min-h-11 items-center text-sm hover:underline", FOCUS_CLASS)}
                >
                  {period.name}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
