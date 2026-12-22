"use client";

// "Sprintten bağımsız değerlendirme" create screen (045). Left: four cards (form,
// who fills it in, subject, name and dates); right: a sticky summary with the
// buttons. The rules live in standalone-create.ts; only "Ana Envanter + Kendisi"
// is really saved (a draft inventory period through createPeriodAction).
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { ArrowLeft, Plus, Send } from "lucide-react";
import { cn } from "cn";

import { Button, buttonVariants } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";

import { createPeriodAction } from "./actions";
import { restoreStandaloneDraft, standaloneDraftSnapshot } from "./create-flow-drafts";
import { DraftConflictNotice, DraftSaveStatusText } from "./draft-save-status";
import type { OpenedDraft } from "./evaluation-drafts";
import { useDraftAutosave } from "./use-draft-autosave";
import { PERIOD_LIST_PATH } from "./period-list-filters";
import {
  AUDIENCE_MODE_LABELS,
  AUDIENCE_MODES,
  filterPeople,
  INITIAL_STANDALONE_STATE,
  PREVIEW_ONLY_HINT,
  questionCountLabel,
  SEND_UNAVAILABLE_NOTE,
  standaloneBackLink,
  standaloneSaveability,
  standaloneSummary,
  SUBJECT_OPTIONS,
  SUBJECTS,
  suggestedEvaluationName,
  toCreatePeriodInput,
  type StandaloneCreateData,
  type StandalonePerson,
  type StandaloneState,
} from "./standalone-create";

export const STANDALONE_TITLE = "Sprintten bağımsız değerlendirme";
export const NEW_FORM_HREF = "/soru-havuzu/yeni";

const BACK_LINK_CLASS =
  "inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

const CARD_CLASS =
  "flex min-w-0 flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]";

type Feedback =
  | { type: "success"; message: string; periodId: string }
  | { type: "error"; message: string; periodId?: string };

export type StandaloneCreateViewProps = {
  data: StandaloneCreateData;
  /** Starting values (tests); the screen starts empty. */
  initialState?: StandaloneState;
  /** A half finished screen opened from "Taslak değerlendirmeler" (?taslak=<id>). */
  draft?: OpenedDraft<"standalone"> | null;
};

export function StandaloneCreateView({
  data,
  initialState = INITIAL_STANDALONE_STATE,
  draft = null,
}: StandaloneCreateViewProps) {
  const [state, setState] = useState<StandaloneState>(() => (draft ? restoreStandaloneDraft(draft, data) : initialState));
  // Taslak değerlendirmeler (Efe, 21 Ara): kept as a draft while it is half finished.
  const drafts = useDraftAutosave({ kind: "standalone", draft, snapshot: standaloneDraftSnapshot(state, data) });
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const back = standaloneBackLink(data.iteration);
  const summary = standaloneSummary(state, data);
  const saveability = standaloneSaveability(state, data);
  const noteId = useId();

  function update(patch: Partial<StandaloneState>) {
    setFeedback(null);
    setState((current) => ({ ...current, ...patch }));
  }

  function chooseForm(formId: string) {
    const form = data.forms.find((item) => item.id === formId) ?? null;
    setFeedback(null);
    setState((current) => ({
      ...current,
      formId,
      // The suggestion follows the form until the user writes their own name.
      name: current.nameEdited ? current.name : suggestedEvaluationName(form, data.iteration?.name ?? null),
    }));
  }

  async function saveDraft() {
    if (saveability.kind !== "inventory" || pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await createPeriodAction(toCreatePeriodInput(state, saveability));
      if (result.ok) {
        // A period was made: the half finished draft is done (best effort).
        void drafts.complete().catch(() => {});
        setFeedback({
          type: "success",
          message: `Envanter dönemi taslak olarak kaydedildi (${saveability.sprintLabel} · ${saveability.squadName}).`,
          periodId: result.data.id,
        });
        return;
      }
      const fieldMessage =
        "fieldErrors" in result && result.fieldErrors
          ? Object.values(result.fieldErrors).flat()[0]
          : undefined;
      setFeedback({
        type: "error",
        message: fieldMessage ?? result.message,
        periodId: "existingPeriodId" in result ? result.existingPeriodId : undefined,
      });
    } catch {
      setFeedback({ type: "error", message: "Değerlendirme kaydedilemedi. Lütfen tekrar deneyin." });
    } finally {
      setPending(false);
    }
  }

  const canSave = saveability.kind === "inventory" && !pending;
  const note =
    saveability.kind === "preview"
      ? saveability.reason
      : saveability.kind === "inventory"
        ? SEND_UNAVAILABLE_NOTE
        : null;

  return (
    <div className="flex flex-col gap-6">
      <Link href={back.href} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        {back.label}
      </Link>

      <PageHeader
        title={STANDALONE_TITLE}
        description={data.iteration?.name.trim() || null}
        actions={<DraftSaveStatusText status={drafts.status} />}
      />
      <DraftConflictNotice
        status={drafts.status}
        onReload={drafts.reload}
        onSaveAsNew={() => void drafts.saveAsNew()}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <FormCard data={data} selectedId={state.formId} onSelect={chooseForm} />
          <AudienceCard data={data} state={state} onChange={update} />
          <SubjectCard data={data} state={state} onChange={update} />
          <NameAndDatesCard state={state} onChange={update} />
        </div>

        <aside aria-labelledby="standalone-summary-title" className={cn(CARD_CLASS, "lg:sticky lg:top-6")}>
          <h2 id="standalone-summary-title" className="text-h3">
            Özet
          </h2>
          <dl className="flex flex-col divide-y divide-[var(--border-default)] text-sm">
            <SummaryRow label="Form" value={summary.form} />
            <SummaryRow label="Dolduracak" value={summary.audience} />
            <SummaryRow label="Konu" value={summary.subject} />
            <SummaryRow label="Süre" value={summary.duration} />
            <SummaryRow label="Sonucu gören" value={summary.viewers} />
          </dl>

          <div className="flex flex-col gap-2">
            <Button
              type="button"
              disabled
              title={saveability.kind === "incomplete" ? undefined : PREVIEW_ONLY_HINT}
              aria-describedby={note ? noteId : undefined}
            >
              <Send aria-hidden="true" />
              Formu gönder
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!canSave}
              loading={pending}
              loadingText="Kaydediliyor…"
              title={saveability.kind === "preview" ? PREVIEW_ONLY_HINT : undefined}
              aria-describedby={note ? noteId : undefined}
              onClick={saveDraft}
            >
              Taslak kaydet
            </Button>
          </div>

          {saveability.kind === "incomplete" ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-semibold">Eksikler</p>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-[var(--text-secondary)]">
                {saveability.missing.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {note ? (
            <p id={noteId} className="text-xs text-[var(--text-secondary)]">
              {saveability.kind === "preview" ? `${PREVIEW_ONLY_HINT}. ` : null}
              {note}
            </p>
          ) : null}

          {feedback ? (
            <StatusMessage variant={feedback.type} appearance="box">
              <span className="flex flex-col gap-1">
                <span>{feedback.message}</span>
                {feedback.periodId ? (
                  <Link href={`${PERIOD_LIST_PATH}/${feedback.periodId}`} className="font-semibold underline">
                    Döneme git
                  </Link>
                ) : null}
              </span>
            </StatusMessage>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-[var(--text-secondary)]">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cards

function CardHeading({ id, title, action }: { id: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      {action}
    </div>
  );
}

function FormCard({
  data,
  selectedId,
  onSelect,
}: {
  data: StandaloneCreateData;
  selectedId: string | null;
  onSelect(id: string): void;
}) {
  const name = useId();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={CARD_CLASS}>
      <CardHeading
        id={headingId}
        title="Form"
        action={
          <Link href={NEW_FORM_HREF} className={buttonVariants({ variant: "outline", size: "sm", className: "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2" })}>
            <Plus aria-hidden="true" />
            Yeni form hazırla
          </Link>
        }
      />
      <div role="radiogroup" aria-labelledby={headingId} className="grid gap-3 sm:grid-cols-2">
        {data.forms.map((form) => (
          <RadioCard
            key={form.id}
            name={name}
            value={form.id}
            checked={selectedId === form.id}
            onChange={() => onSelect(form.id)}
            title={form.name}
            description={`${form.description} · ${questionCountLabel(form.questionCount)}`}
          />
        ))}
      </div>
    </section>
  );
}

function AudienceCard({
  data,
  state,
  onChange,
}: {
  data: StandaloneCreateData;
  state: StandaloneState;
  onChange(patch: Partial<StandaloneState>): void;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={CARD_CLASS}>
      <CardHeading id={headingId} title="Dolduracak kişiler" />
      <div role="group" aria-label="Dolduracak kişiler" className={cn(SEGMENTED_RAIL_CLASS, "flex w-full flex-wrap")}>
        {AUDIENCE_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={state.audienceMode === mode}
            onClick={() => onChange({ audienceMode: mode })}
            className={segmentedButtonClass(state.audienceMode === mode, "min-h-11 flex-1 justify-center")}
          >
            {AUDIENCE_MODE_LABELS[mode]}
          </button>
        ))}
      </div>

      {state.audienceMode === "sprint" ? (
        <ChipPicker
          label="Sprintler"
          options={data.sprints.map((sprint) => ({ id: sprint.id, label: sprint.label }))}
          selected={state.sprintIds}
          onChange={(sprintIds) => onChange({ sprintIds })}
          empty="Bu dönemde sprint yok."
        />
      ) : null}
      {state.audienceMode === "squad" ? (
        <ChipPicker
          label="Squad'lar"
          options={data.squads.map((squad) => ({ id: squad.id, label: `${squad.name} · ${squad.memberIds.length}` }))}
          selected={state.squadIds}
          onChange={(squadIds) => onChange({ squadIds })}
          empty="Bu dönemde squad yok."
        />
      ) : null}
      {state.audienceMode === "person" ? (
        <PersonPicker
          people={data.people}
          selected={state.personIds}
          onChange={(personIds) => onChange({ personIds })}
        />
      ) : null}
      {state.audienceMode === "mentors" ? (
        <p className="text-sm text-[var(--text-secondary)]">
          {data.mentors.length > 0 ? `${data.mentors.length} mentor: ${data.mentors.map((m) => m.name).join(", ")}` : "Mentor rolünde kimse yok."}
        </p>
      ) : null}
      {state.audienceMode === "all" ? (
        <p className="text-sm text-[var(--text-secondary)]">
          Dönemin squad&apos;larındaki {data.people.length} katılımcı.
        </p>
      ) : null}
    </section>
  );
}

function SubjectCard({
  data,
  state,
  onChange,
}: {
  data: StandaloneCreateData;
  state: StandaloneState;
  onChange(patch: Partial<StandaloneState>): void;
}) {
  const name = useId();
  const headingId = useId();
  const personSelectId = useId();
  const everyone = useMemo(() => [...data.people, ...data.mentors.filter((m) => !data.people.some((p) => p.id === m.id))], [data]);
  return (
    <section aria-labelledby={headingId} className={CARD_CLASS}>
      <CardHeading id={headingId} title="Değerlendirme konusu" />
      <div role="radiogroup" aria-labelledby={headingId} className="grid gap-3 sm:grid-cols-2">
        {SUBJECTS.map((subject) => (
          <RadioCard
            key={subject}
            name={name}
            value={subject}
            checked={state.subject === subject}
            onChange={() => onChange({ subject })}
            title={SUBJECT_OPTIONS[subject].title}
            description={SUBJECT_OPTIONS[subject].description}
          />
        ))}
      </div>
      {state.subject === "person" ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={personSelectId} className="text-sm font-semibold">
            Değerlendirilecek kişi
          </label>
          <select
            id={personSelectId}
            value={state.subjectPersonId ?? ""}
            onChange={(event) => onChange({ subjectPersonId: event.target.value || null })}
            className="h-[var(--button-height)] w-full rounded-[var(--radius-field)] border-0 bg-[var(--bg-card)] px-3.5 text-base text-[var(--text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]"
          >
            <option value="">Kişi seçin</option>
            {everyone.map((person) => (
              <option key={person.id} value={person.id}>
                {person.squadName ? `${person.name} · ${person.squadName}` : `${person.name} · Mentor`}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </section>
  );
}

function NameAndDatesCard({
  state,
  onChange,
}: {
  state: StandaloneState;
  onChange(patch: Partial<StandaloneState>): void;
}) {
  const headingId = useId();
  const nameId = useId();
  const startId = useId();
  const endId = useId();
  const endError = state.startsOn !== "" && state.endsOn !== "" && state.endsOn <= state.startsOn;
  return (
    <section aria-labelledby={headingId} className={CARD_CLASS}>
      <CardHeading id={headingId} title="Ad ve süre" />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-sm font-semibold">
          Değerlendirme adı
        </label>
        <Input
          id={nameId}
          value={state.name}
          maxLength={120}
          placeholder="Form seçince önerilen ad gelir"
          onChange={(event) => onChange({ name: event.target.value, nameEdited: true })}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={startId} className="text-sm font-semibold">
            Açılış
          </label>
          <Input id={startId} type="date" value={state.startsOn} onChange={(event) => onChange({ startsOn: event.target.value })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={endId} className="text-sm font-semibold">
            Bitiş
          </label>
          <Input
            id={endId}
            type="date"
            value={state.endsOn}
            min={state.startsOn || undefined}
            aria-invalid={endError || undefined}
            aria-describedby={endError ? `${endId}-error` : undefined}
            onChange={(event) => onChange({ endsOn: event.target.value })}
          />
          {endError ? (
            <StatusMessage id={`${endId}-error`} variant="error">
              Bitiş, açılıştan sonra olmalı.
            </StatusMessage>
          ) : null}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pieces

function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange(): void;
  title: string;
  description: string;
}) {
  return (
    <label
      data-slot="radio-card"
      data-checked={checked || undefined}
      className={cn(
        "relative flex min-h-11 cursor-pointer flex-col gap-1 rounded-[var(--radius-card)] border p-4 pr-11 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]",
        checked
          ? "border-[var(--bg-inverse)] bg-[var(--accent-subtle)]"
          : "border-[var(--border-card)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-4 right-4 grid size-5 place-items-center rounded-full border-2",
          checked ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)]" : "border-[var(--border-strong)] bg-[var(--bg-page)]",
        )}
      >
        {checked ? <span className="size-2 rounded-full bg-[var(--text-on-inverse)]" /> : null}
      </span>
      <span className="font-semibold text-[var(--text-primary)]">{title}</span>
      <span className="text-sm text-[var(--text-secondary)]">{description}</span>
    </label>
  );
}

function ChipPicker<T extends number>({
  label,
  options,
  selected,
  onChange,
  empty,
}: {
  label: string;
  options: { id: T; label: string }[];
  selected: readonly T[];
  onChange(next: T[]): void;
  empty: string;
}) {
  if (options.length === 0) return <p className="text-sm text-[var(--text-secondary)]">{empty}</p>;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isSelected = selected.includes(option.id);
        return (
          <Chip
            key={option.id}
            selected={isSelected}
            className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
            onClick={() =>
              onChange(isSelected ? selected.filter((id) => id !== option.id) : [...selected, option.id])
            }
          >
            {option.label}
          </Chip>
        );
      })}
    </div>
  );
}

function PersonPicker({
  people,
  selected,
  onChange,
}: {
  people: readonly StandalonePerson[];
  selected: readonly string[];
  onChange(next: string[]): void;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const shown = filterPeople(people, query);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={searchId} className="text-sm font-semibold">
        Kişi ara
      </label>
      <Input id={searchId} type="search" value={query} placeholder="Ad ya da squad" onChange={(event) => setQuery(event.target.value)} />
      <p className="text-xs text-[var(--text-secondary)]" aria-live="polite">
        {selected.length} kişi seçildi
      </p>
      <ul className="flex max-h-72 flex-col overflow-y-auto rounded-[var(--radius-field)] border border-[var(--border-default)]">
        {shown.length === 0 ? (
          <li className="p-3 text-sm text-[var(--text-secondary)]">Eşleşen kişi yok.</li>
        ) : (
          shown.map((person) => {
            const isSelected = selected.includes(person.id);
            return (
              <li key={person.id} className="border-b border-[var(--border-default)] last:border-b-0">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() =>
                      onChange(isSelected ? selected.filter((id) => id !== person.id) : [...selected, person.id])
                    }
                    className="size-5 accent-[var(--bg-inverse)]"
                  />
                  <span className="flex-1 text-sm">{person.name}</span>
                  {person.squadName ? (
                    <span className="text-xs text-[var(--text-secondary)]">{person.squadName}</span>
                  ) : null}
                </label>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
