"use client";

import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";

import { selectClassName } from "@/features/period/form-styles";
import { cn } from "@/lib/utils";

import type { GrowthOptions } from "./load-growth-comparison";
import { SideDot } from "./parts";
import { PersonCombobox } from "./person-combobox";
import { quickPicks } from "./quick-picks";
import { buildGrowthHref, type ComparisonSide, type Selection } from "./selection";
import { SIDE_COLORS } from "./side-style";

type PickerProps = { selection: Selection; options: GrowthOptions };

/** A little tighter than the shared select, so "360° Değerlendirme" and "Güz 2026 · SPR-04" fit side by side. */
const sideSelectClass = cn(selectClassName, "px-2.5 text-sm");

function SprintOptions({ options, enabled }: { options: GrowthOptions; enabled?: readonly number[] }) {
  return options.iterations.map((iteration) => (
    <optgroup key={iteration.id} label={iteration.name}>
      {options.sprints
        .filter((sprint) => sprint.iterationId === iteration.id)
        .map((sprint) => {
          const missing = enabled !== undefined && !enabled.includes(sprint.id);
          return (
            <option key={sprint.id} value={sprint.id} disabled={missing}>
              {iteration.name} · {sprint.name}
              {missing ? " (sonuç yok)" : ""}
            </option>
          );
        })}
    </optgroup>
  ));
}

function SideFields({
  side,
  options,
  onChange,
}: {
  side: ComparisonSide;
  options: GrowthOptions;
  onChange: (side: ComparisonSide) => void;
}) {
  const id = useId();
  const field = (name: string, label: string, control: React.ReactNode) => (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={`${id}-${name}`} className="block text-sm font-medium">
        {label}
      </label>
      {control}
    </div>
  );

  if (side.kind === "donem") {
    return field(
      "term",
      "Dönem",
      <select
        id={`${id}-term`}
        value={side.iterationId}
        onChange={(event) => onChange({ ...side, iterationId: Number(event.target.value) })}
        className={sideSelectClass}
      >
        {options.iterations.map((iteration) => (
          <option key={iteration.id} value={iteration.id}>
            {iteration.name}
          </option>
        ))}
      </select>,
    );
  }

  const person = side.kind === "katilimci" ? options.people.find((row) => row.id === side.participantId) : undefined;
  const sprintField = field(
    "sprint",
    "Sprint",
    <select
      id={`${id}-sprint`}
      value={side.sprintId}
      onChange={(event) => onChange({ ...side, sprintId: Number(event.target.value) })}
      className={sideSelectClass}
    >
      <SprintOptions options={options} enabled={person?.sprintIds} />
    </select>,
  );

  if (side.kind === "sprint") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {sprintField}
        {field(
          "team",
          "Ekip",
          <select
            id={`${id}-team`}
            value={side.teamId ?? ""}
            onChange={(event) => onChange({ ...side, teamId: Number(event.target.value) })}
            className={sideSelectClass}
          >
            {options.teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>,
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PersonCombobox
        label="Katılımcı"
        people={options.people}
        value={side.participantId}
        onSelect={(participantId) => {
          const sprintIds = options.people.find((row) => row.id === participantId)?.sprintIds ?? [];
          // Keep the sprint when the new person has a result in it; otherwise their latest one.
          const sprintId = sprintIds.includes(side.sprintId) ? side.sprintId : (sprintIds.at(-1) ?? side.sprintId);
          onChange({ ...side, participantId, sprintId });
        }}
      />
      {sprintField}
    </div>
  );
}

/** The two sides, chosen independently. The choice lives in the URL, so a comparison can be shared. */
export function ComparisonPicker({ selection, options }: PickerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = (next: Selection) => startTransition(() => router.push(buildGrowthHref(next), { scroll: false }));
  const picks = quickPicks(selection, options);

  const panel = (key: "first" | "second", title: string) => (
    <fieldset
      className="min-w-0 rounded-[var(--radius-card)] border border-l-[3px] border-[var(--border-card)] bg-[var(--bg-surface)] p-4"
      style={{ borderLeftColor: SIDE_COLORS[key] }}
    >
      <legend className="sr-only">{title} taraf</legend>
      <p aria-hidden="true" className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-[var(--text-secondary)]">
        <SideDot side={key} />
        {title}
      </p>
      <SideFields side={selection[key]} options={options} onChange={(side) => go({ ...selection, [key]: side })} />
    </fieldset>
  );

  return (
    <div className="space-y-4" aria-busy={pending}>
      {picks.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-[var(--text-secondary)]">Hızlı seçim:</span>
          {picks.map((pick) => (
            <Link
              key={pick.label}
              href={buildGrowthHref(pick.selection)}
              scroll={false}
              className="relative inline-flex h-[34px] items-center rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-3 text-sm font-semibold outline-none after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 hover:bg-[color-mix(in_srgb,var(--bg-muted),black_6%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
            >
              {pick.label}
            </Link>
          ))}
        </div>
      ) : null}
      <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {panel("first", "Birinci")}
        <button
          type="button"
          aria-label="Tarafları değiştir"
          title="Tarafları değiştir"
          onClick={() => go({ ...selection, first: selection.second, second: selection.first })}
          className="mx-auto flex size-11 cursor-pointer items-center justify-center rounded-[var(--radius-button)] bg-[var(--bg-muted)] transition-colors outline-none hover:bg-[var(--accent-default)] hover:text-[var(--text-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
        >
          <ArrowLeftRight aria-hidden="true" className="size-5" />
        </button>
        {panel("second", "İkinci")}
      </div>
      <p role="status" className={cn("text-sm text-[var(--text-secondary)]", !pending && "sr-only")}>
        {pending ? "Karşılaştırma güncelleniyor…" : ""}
      </p>
    </div>
  );
}
