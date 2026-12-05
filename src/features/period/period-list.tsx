// Period list with filters (US 1.1.2). A Server Component: no client JS.
// The filter form is a plain GET form, so it works without JavaScript.

import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { formatIstanbulDateTime } from "./date-time";
import { selectClassName } from "./form-styles";
import type { SelectOption } from "./load-period-form-options";
import type { PeriodList as PeriodListData, PeriodListItem } from "./load-period-list";
import {
  hasPeriodListFilters,
  PERIOD_LIST_PATH,
  type PeriodListFilters,
} from "./period-list-filters";
import {
  PERIOD_STATUS_BADGE_VARIANTS,
  PERIOD_STATUS_LABELS,
  PERIOD_STATUSES,
} from "./period-status";

type PeriodListProps = PeriodListData;

export function PeriodList({
  appliedFilters,
  periods,
  sprints,
  teams,
}: PeriodListProps) {
  const filtered = hasPeriodListFilters(appliedFilters);

  // AC4: no periods at all -> a message instead of an empty table.
  if (periods.length === 0 && !filtered) {
    return (
      <p className="text-sm text-muted-foreground">
        Henüz değerlendirme dönemi yok
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PeriodListFilterForm
        filters={appliedFilters}
        sprints={sprints}
        teams={teams}
      />

      {periods.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Bu filtrelere uygun dönem yok.{" "}
          <ClearFiltersLink />
        </p>
      ) : (
        <PeriodTable periods={periods} />
      )}
    </div>
  );
}

type PeriodListFilterFormProps = {
  filters: PeriodListFilters;
  sprints: SelectOption[];
  teams: SelectOption[];
};

function PeriodListFilterForm({
  filters,
  sprints,
  teams,
}: PeriodListFilterFormProps) {
  return (
    <form
      method="get"
      action={PERIOD_LIST_PATH}
      className="flex flex-wrap items-end gap-3"
    >
      <FilterSelect
        id="filter-sprint"
        name="sprint"
        label="Sprint"
        defaultValue={filters.sprintId?.toString() ?? ""}
        options={sprints}
      />
      <FilterSelect
        id="filter-team"
        name="team"
        label="Ekip"
        defaultValue={filters.teamId?.toString() ?? ""}
        options={teams}
      />
      <FilterSelect
        id="filter-status"
        name="status"
        label="Durum"
        defaultValue={filters.status ?? ""}
        options={PERIOD_STATUSES.map((status) => ({
          id: status,
          name: PERIOD_STATUS_LABELS[status],
        }))}
      />
      <Button type="submit" variant="outline">
        Filtrele
      </Button>
      {hasPeriodListFilters(filters) && <ClearFiltersLink />}
    </form>
  );
}

type FilterSelectProps = {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  options: SelectOption[];
};

function FilterSelect({ id, name, label, defaultValue, options }: FilterSelectProps) {
  return (
    <div className="flex w-44 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        className={selectClassName}
      >
        <option value="">Tümü</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function ClearFiltersLink() {
  return (
    <Link href={PERIOD_LIST_PATH} className="text-sm font-medium underline">
      Temizle
    </Link>
  );
}

function PeriodTable({ periods }: { periods: PeriodListItem[] }) {
  return (
    <Table>
      <TableCaption className="sr-only">Değerlendirme dönemleri</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Sprint</TableHead>
          <TableHead scope="col">Ekip</TableHead>
          <TableHead scope="col">Başlangıç (Türkiye saati)</TableHead>
          <TableHead scope="col">Bitiş (Türkiye saati)</TableHead>
          <TableHead scope="col">Durum</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {periods.map((period) => (
          <TableRow key={period.id}>
            <TableCell>{period.sprintName}</TableCell>
            <TableCell>{period.teamName}</TableCell>
            <TableCell>{formatIstanbulDateTime(period.startsAt)}</TableCell>
            <TableCell>{formatIstanbulDateTime(period.endsAt)}</TableCell>
            <TableCell>
              <Badge variant={PERIOD_STATUS_BADGE_VARIANTS[period.status]}>
                {PERIOD_STATUS_LABELS[period.status]}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
