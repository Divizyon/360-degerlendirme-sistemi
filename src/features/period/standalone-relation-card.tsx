// "Değerlendirme ilişkisi" card (056): left, the four relations as radio cards;
// right, a preview of who evaluates whom, the task count and the tags.
// Rendered inside the standalone create view (a Client Component).

import { useId, useMemo } from "react";
import { ArrowRight, Building2, User, UserCheck, Users, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import type { StandaloneCreateData, StandaloneState, Subject } from "./standalone-create";
import {
  RELATION_CARD_TEXT,
  RELATION_OPTIONS,
  RELATION_ORDER,
  relationPatch,
  relationPreview,
  type PreviewPerson,
  type PreviewSide,
  type RelationPreview,
} from "./standalone-relation-preview";

const RELATION_ICONS: Record<Subject, LucideIcon> = {
  self: User,
  each_other: Users,
  person: UserCheck,
  program: Building2,
};

export function StandaloneRelationCard({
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
  const subtitleId = useId();
  const personSelectId = useId();
  const everyone = useMemo(
    () => [...data.people, ...data.mentors.filter((mentor) => !data.people.some((person) => person.id === mentor.id))],
    [data],
  );
  const preview = relationPreview(state, data);

  return (
    <section
      aria-labelledby={headingId}
      data-slot="relation-card"
      className="@container rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
    >
      <div className="grid min-w-0 gap-5 @xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id={headingId} className="text-h3">
              {RELATION_CARD_TEXT.title}
            </h2>
            <p id={subtitleId} className="text-sm text-[var(--text-secondary)]">
              {RELATION_CARD_TEXT.subtitle}
            </p>
          </div>
          <div role="radiogroup" aria-labelledby={headingId} aria-describedby={subtitleId} className="flex flex-col gap-3">
            {RELATION_ORDER.map((subject) => (
              <RelationOption
                key={subject}
                name={name}
                subject={subject}
                checked={state.subject === subject}
                onSelect={() => onChange(relationPatch(subject))}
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
        </div>

        <div
          data-slot="relation-preview"
          aria-live="polite"
          className="flex min-w-0 flex-col gap-4 rounded-[var(--radius-card)] bg-[var(--bg-card)] p-5"
        >
          <p className="text-xs font-semibold tracking-[0.02em] text-[var(--accent-text)] uppercase">
            {RELATION_CARD_TEXT.previewLabel}
          </p>
          {preview ? (
            <PreviewBody preview={preview} />
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">{RELATION_CARD_TEXT.empty}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function RelationOption({
  name,
  subject,
  checked,
  onSelect,
}: {
  name: string;
  subject: Subject;
  checked: boolean;
  onSelect(): void;
}) {
  const Icon = RELATION_ICONS[subject];
  const option = RELATION_OPTIONS[subject];
  return (
    <label
      data-slot="relation-option"
      data-checked={checked || undefined}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-card)] border p-3 transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--accent-default)]",
        checked
          ? "border-[var(--bg-inverse)] bg-[var(--accent-subtle)]"
          : "border-[var(--border-card)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]",
      )}
    >
      <input type="radio" name={name} value={subject} checked={checked} onChange={onSelect} className="sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-[var(--radius-card)]",
          checked ? "bg-[var(--accent-default)] text-[var(--text-on-accent)]" : "bg-[var(--bg-muted)] text-[var(--text-primary)]",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold text-[var(--text-primary)]">{option.title}</span>
        <span className="text-sm text-[var(--text-secondary)]">{option.description}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border-2",
          checked ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)]" : "border-[var(--border-strong)] bg-[var(--bg-page)]",
        )}
      >
        {checked ? <span className="size-2 rounded-full bg-[var(--text-on-inverse)]" /> : null}
      </span>
    </label>
  );
}

function PreviewBody({ preview }: { preview: RelationPreview }) {
  return (
    <>
      <div aria-hidden="true" className="flex items-start justify-center gap-4">
        <PreviewSideView side={preview.from} />
        <ArrowRight className="mt-2.5 size-5 shrink-0 text-[var(--accent-default)]" />
        <PreviewSideView side={preview.to} />
      </div>
      <p data-slot="relation-sentence" className="text-sm text-[var(--text-primary)]">
        {preview.sentence.map((part, index) =>
          part.strong ? (
            <strong key={index} className="font-semibold">
              {part.text}
            </strong>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </p>
      <ul className="flex flex-wrap gap-2" aria-label="Özellikler">
        {preview.tags.map((tag) => (
          <li key={tag}>
            <Badge>{tag}</Badge>
          </li>
        ))}
      </ul>
    </>
  );
}

function PreviewSideView({ side }: { side: PreviewSide }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <div className="flex -space-x-2">
        {side.program ? (
          <GenericCircle icon={Building2} />
        ) : side.people.length > 0 ? (
          side.people.map((person) => <Avatar key={person.id} person={person} />)
        ) : (
          <GenericCircle icon={User} />
        )}
      </div>
      <span className="max-w-[12rem] text-sm font-semibold break-words text-[var(--text-primary)]">{side.label}</span>
    </div>
  );
}

function Avatar({ person }: { person: PreviewPerson }) {
  return (
    <span
      title={person.name}
      className="grid size-10 place-items-center rounded-full bg-[var(--bg-inverse)] text-sm font-semibold text-[var(--text-on-inverse)] ring-2 ring-[var(--bg-card)]"
    >
      {person.initials}
    </span>
  );
}

function GenericCircle({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid size-10 place-items-center rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] ring-2 ring-[var(--bg-card)]">
      <Icon className="size-5" />
    </span>
  );
}
