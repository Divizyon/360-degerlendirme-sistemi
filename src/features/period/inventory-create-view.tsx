"use client";

// "Envanter testi oluştur" (047): a three step wizard (Sorular · Katılımcılar ·
// Özet). The question list arrives ready-made from the page (`questionsSlot`),
// so this feature does not import another feature's data code. Rules:
// inventory-create.ts. "Taslak kaydet" creates draft inventory periods through
// createPeriodAction; "Formu gönder" stays off (an inventory starts after import).
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pencil, Send } from "lucide-react";
import { cn } from "cn";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";

import { createPeriodAction } from "./actions";
import { inventoryDraftSnapshot, restoreInventoryDraft } from "./create-flow-drafts";
import { DraftConflictNotice, DraftSaveStatusText } from "./draft-save-status";
import type { OpenedDraft } from "./evaluation-drafts";
import { useDraftAutosave } from "./use-draft-autosave";
import {
  advanceBlocker,
  allParticipantIds,
  availableSources,
  clampInventoryStep,
  defaultInventorySchedule,
  INVENTORY_CREATE_STEPS,
  INVENTORY_CREATE_TITLE,
  INVENTORY_SOURCE_LABELS,
  INVENTORY_SOURCES,
  inventoryBackLink,
  inventorySaveability,
  inventorySummary,
  initialInventoryState,
  nextStepIndex,
  previousStepIndex,
  saveInventoryDrafts,
  SCOPE_NOTE,
  scheduleErrors,
  selectedCount,
  selectionCountText,
  SEND_HINT,
  toggleAllSelection,
  toggleParticipant,
  type InventoryCreateData,
  type InventoryCreateState,
  type InventorySaveOutcome,
} from "./inventory-create";
import { PERIOD_LIST_PATH } from "./period-list-filters";

const BACK_LINK_CLASS =
  "inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]";

export type InventoryCreateScreenProps = {
  data: InventoryCreateData;
  questionCount: number;
  /** The question list (or its empty state), rendered by the page. */
  questionsSlot: React.ReactNode;
  /** "Soruları düzenle" target. */
  editQuestionsHref: string;
  /** Tests only. */
  initialState?: InventoryCreateState;
  now?: Date;
  /** A half finished wizard opened from "Taslak değerlendirmeler" (?taslak=<id>). */
  draft?: OpenedDraft<"inventory"> | null;
};

export function InventoryCreateScreen({
  data,
  questionCount,
  questionsSlot,
  editQuestionsHref,
  initialState,
  now,
  draft = null,
}: InventoryCreateScreenProps) {
  const [state, setState] = useState<InventoryCreateState>(
    () => (draft ? restoreInventoryDraft(draft, data) : null) ?? initialState ?? initialInventoryState(data),
  );
  // Taslak değerlendirmeler (Efe, 21 Ara): kept as a draft while it is half finished.
  const drafts = useDraftAutosave({ kind: "inventory", draft, snapshot: inventoryDraftSnapshot(state, data) });
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<InventorySaveOutcome | null>(null);
  const [failed, setFailed] = useState(false);
  const stepRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const back = inventoryBackLink(data.iteration);
  const stepIndex = clampInventoryStep(state.stepIndex);
  const step = INVENTORY_CREATE_STEPS[stepIndex];
  const available = availableSources(data);
  const selected = selectedCount(data, state.selectedIds);
  const blocker = advanceBlocker(step.id, {
    questionCount,
    selected,
    source: state.source,
    available: available.length,
  });

  // After a step change, move focus to the new step (not on first render).
  useEffect(() => {
    if (movedRef.current) stepRef.current?.focus();
  }, [stepIndex]);

  function update(patch: Partial<InventoryCreateState>) {
    setOutcome(null);
    setFailed(false);
    setState((current) => ({ ...current, ...patch }));
  }

  function goTo(index: number) {
    movedRef.current = true;
    update({ stepIndex: index });
  }

  async function saveDraft(plan: Parameters<typeof saveInventoryDrafts>[0]) {
    if (saving) return;
    setSaving(true);
    setOutcome(null);
    setFailed(false);
    try {
      const result = await saveInventoryDrafts(plan, createPeriodAction);
      setOutcome(result);
      // Periods were made: the half finished draft is done (best effort).
      if (result.created.length > 0) void drafts.complete().catch(() => {});
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link href={back.href} className={BACK_LINK_CLASS}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        {back.label}
      </Link>
      <PageHeader
        title={INVENTORY_CREATE_TITLE}
        description={data.iteration?.name.trim() || null}
        actions={<DraftSaveStatusText status={drafts.status} />}
      />
      <InventoryStepBar currentIndex={stepIndex} />
      <DraftConflictNotice
        status={drafts.status}
        onReload={drafts.reload}
        onSaveAsNew={() => void drafts.saveAsNew()}
      />

      {/* Focus target after a step change: the card's heading is read first. */}
      <div ref={stepRef} tabIndex={-1} data-step={step.id} className="flex flex-col gap-5 outline-none">
        {step.id === "questions" && (
          <SectionCard
            as="h2"
            title={step.title}
            description={questionCount > 0 ? `${questionCount} soru · salt görüntüleme` : undefined}
            action={
              <Link
                href={editQuestionsHref}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2",
                })}
              >
                <Pencil aria-hidden="true" />
                Soruları düzenle
              </Link>
            }
          >
            {questionsSlot}
          </SectionCard>
        )}

        {step.id === "participants" && (
          <ParticipantsStep data={data} state={state} available={available} onChange={update} />
        )}

        {step.id === "review" && (
          <ReviewStep
            data={data}
            state={state}
            questionCount={questionCount}
            now={now}
            onChange={update}
            saving={saving}
            outcome={outcome}
            failed={failed}
            onBack={() => goTo(previousStepIndex(stepIndex))}
            onSave={saveDraft}
          />
        )}
      </div>

      {step.id !== "review" && (
        <div className="flex flex-wrap items-center gap-3">
          {stepIndex > 0 ? (
            <Button type="button" variant="outline" onClick={() => goTo(previousStepIndex(stepIndex))}>
              <ArrowLeft aria-hidden="true" />
              Geri
            </Button>
          ) : null}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {blocker ? (
              <p id="inventory-next-blocker" className="text-sm text-[var(--text-secondary)]">
                {blocker}
              </p>
            ) : null}
            <Button
              type="button"
              disabled={blocker !== null}
              aria-describedby={blocker ? "inventory-next-blocker" : undefined}
              onClick={() =>
                goTo(nextStepIndex(stepIndex, { questionCount, selected, source: state.source, available: available.length }))
              }
            >
              İleri
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Three equal parts, the same look as the sprint wizard's step bar. */
export function InventoryStepBar({ currentIndex }: { currentIndex: number }) {
  return (
    <ol aria-label="Adımlar" className="grid grid-cols-3 gap-2 sm:gap-3">
      {INVENTORY_CREATE_STEPS.map((step, index) => {
        const active = index === currentIndex;
        return (
          <li key={step.id} aria-current={active ? "step" : undefined} className="flex min-w-0 flex-col gap-2">
            <span
              aria-hidden="true"
              className={cn(
                "h-1 rounded-[var(--radius-card)]",
                index <= currentIndex ? "bg-[var(--text-primary)]" : "bg-[var(--bg-muted)]",
              )}
            />
            <span
              className={cn(
                "truncate text-xs sm:text-sm",
                active ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
              )}
            >
              {step.label}
              {index < currentIndex && <span className="sr-only"> (tamamlandı)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Step 2

function ParticipantsStep({
  data,
  state,
  available,
  onChange,
}: {
  data: InventoryCreateData;
  state: InventoryCreateState;
  available: readonly string[];
  onChange(patch: Partial<InventoryCreateState>): void;
}) {
  const typeName = useId();
  const total = allParticipantIds(data).length;
  const selected = selectedCount(data, state.selectedIds);
  const allSelected = total > 0 && selected === total;

  return (
    <SectionCard as="h2" title="Atanacak katılımcılar" description="Envanter öz değerlendirmedir: her katılımcı kendini değerlendirir.">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Envanter türü</legend>
        <div className="inline-flex w-full flex-wrap gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1 sm:w-fit">
          {INVENTORY_SOURCES.map((source) => {
            const exists = !available.includes(source);
            const checked = state.source === source;
            return (
              <label
                key={source}
                data-checked={checked || undefined}
                className={cn(
                  "relative flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-button)] px-4 text-sm font-semibold whitespace-nowrap has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]",
                  checked ? "bg-[var(--bg-seg-active)] text-[var(--text-primary)] shadow-[var(--shadow-seg-active)]" : "text-[var(--text-secondary)]",
                  exists ? "cursor-not-allowed opacity-45" : "cursor-pointer",
                )}
              >
                <input
                  type="radio"
                  name={typeName}
                  value={source}
                  checked={checked}
                  disabled={exists}
                  onChange={() => onChange({ source, ...defaultInventorySchedule(source, data.sprints) })}
                  className="sr-only"
                />
                {INVENTORY_SOURCE_LABELS[source]}
                {exists ? <span className="text-xs font-medium">· zaten var</span> : null}
              </label>
            );
          })}
        </div>
        {available.length === 0 ? (
          <StatusMessage variant="warning">
            Bu dönemde başlangıç ve bitiş envanteri zaten var. Özet yalnız önizleme olarak gösterilir.
          </StatusMessage>
        ) : null}
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm font-semibold tabular-nums">
          {selectionCountText(selected, total)}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
          onClick={() => onChange({ selectedIds: toggleAllSelection(data, state.selectedIds) })}
          disabled={total === 0}
        >
          {allSelected ? "Tümünü kaldır" : "Tümünü seç"}
        </Button>
      </div>

      {data.squads.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">Bu dönemin sprintlerinde squad yok.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.squads.map((squad) => {
            const squadSelected = squad.members.filter((member) => state.selectedIds.includes(member.id)).length;
            return (
              <fieldset
                key={squad.id}
                className="flex min-w-0 flex-col rounded-[var(--radius-card)] border border-[var(--border-card)] p-3"
              >
                <legend className="px-1 text-sm font-semibold">
                  {squad.name}{" "}
                  <span className="font-normal text-[var(--text-secondary)] tabular-nums">
                    ({squadSelected} / {squad.members.length})
                  </span>
                </legend>
                {squad.members.length === 0 ? (
                  <p className="p-2 text-sm text-[var(--text-secondary)]">Aktif üye yok.</p>
                ) : (
                  <ul className="flex flex-col">
                    {squad.members.map((member) => (
                      <li key={member.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-field)] px-2 hover:bg-[var(--bg-muted)] has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]">
                          <input
                            type="checkbox"
                            checked={state.selectedIds.includes(member.id)}
                            onChange={() => onChange({ selectedIds: toggleParticipant(state.selectedIds, member.id) })}
                            className="size-5 shrink-0 accent-[var(--bg-inverse)]"
                          />
                          <span className="text-sm">{member.name}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

// ---------------------------------------------------------------------------
// Step 3

function ReviewStep({
  data,
  state,
  questionCount,
  now,
  onChange,
  saving,
  outcome,
  failed,
  onBack,
  onSave,
}: {
  data: InventoryCreateData;
  state: InventoryCreateState;
  questionCount: number;
  now?: Date;
  onChange(patch: Partial<InventoryCreateState>): void;
  saving: boolean;
  outcome: InventorySaveOutcome | null;
  failed: boolean;
  onBack(): void;
  onSave(plan: Parameters<typeof saveInventoryDrafts>[0]): void;
}) {
  const startId = useId();
  const endId = useId();
  const noteId = useId();
  const rows = inventorySummary(data, state, questionCount);
  const errors = scheduleErrors(state, now);
  const saveability = inventorySaveability(data, state, questionCount, now);
  const savedAll = outcome !== null && outcome.problems.length === 0 && outcome.created.length > 0;

  return (
    <>
      <SectionCard as="h2" title="Özet">
        <dl className="flex flex-col divide-y divide-[var(--border-default)]">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <dt className="text-sm text-[var(--text-secondary)]">{row.label}</dt>
              <dd className="text-right font-semibold tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-semibold">Süre</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={startId} className="text-sm font-semibold">
                Açılış
              </label>
              <Input
                id={startId}
                type="date"
                value={state.startsOn}
                aria-invalid={errors.startsOn ? true : undefined}
                aria-describedby={errors.startsOn ? `${startId}-error` : undefined}
                onChange={(event) => onChange({ startsOn: event.target.value })}
              />
              {errors.startsOn ? (
                <StatusMessage id={`${startId}-error`} variant="error">
                  {errors.startsOn}
                </StatusMessage>
              ) : null}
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
                aria-invalid={errors.endsOn ? true : undefined}
                aria-describedby={errors.endsOn ? `${endId}-error` : undefined}
                onChange={(event) => onChange({ endsOn: event.target.value })}
              />
              {errors.endsOn ? (
                <StatusMessage id={`${endId}-error`} variant="error">
                  {errors.endsOn}
                </StatusMessage>
              ) : null}
            </div>
          </div>
        </fieldset>

        <div id={noteId} className="flex flex-col gap-1 text-xs text-[var(--text-secondary)]">
          {saveability.ok ? (
            <p>
              Kayıt: {saveability.plan.length} taslak envanter dönemi (squad başına bir, {saveability.sprint.label} sprintine
              bağlı).
            </p>
          ) : (
            <p className="font-semibold text-[var(--text-primary)]">{saveability.reason}</p>
          )}
          <p>{SCOPE_NOTE}</p>
          <p>{SEND_HINT}</p>
        </div>

        {failed ? (
          <StatusMessage variant="error" appearance="box">
            Taslak kaydedilemedi. Lütfen tekrar deneyin.
          </StatusMessage>
        ) : null}
        {outcome ? <SaveOutcomeMessage outcome={outcome} /> : null}
      </SectionCard>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          Geri
        </Button>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={!saveability.ok || saving || savedAll}
            loading={saving}
            loadingText="Kaydediliyor…"
            aria-describedby={noteId}
            onClick={() => {
              if (saveability.ok) onSave(saveability.plan);
            }}
          >
            Taslak kaydet
          </Button>
          <Button type="button" disabled title={SEND_HINT} aria-describedby={noteId}>
            <Send aria-hidden="true" />
            Formu gönder
          </Button>
        </div>
      </div>
    </>
  );
}

function SaveOutcomeMessage({ outcome }: { outcome: InventorySaveOutcome }) {
  return (
    <div className="flex flex-col gap-2">
      {outcome.created.length > 0 ? (
        <StatusMessage variant="success" appearance="box">
          <span className="flex flex-col gap-1">
            <span>{outcome.created.length} taslak envanter dönemi kaydedildi.</span>
            {outcome.created.map((item) => (
              <Link key={item.periodId} href={`${PERIOD_LIST_PATH}/${item.periodId}`} className="font-semibold underline">
                {item.squadName} dönemine git
              </Link>
            ))}
          </span>
        </StatusMessage>
      ) : null}
      {outcome.problems.length > 0 ? (
        <StatusMessage variant="error" appearance="box">
          <span className="flex flex-col gap-1">
            {outcome.problems.map((problem) => (
              <span key={problem.squadName}>
                {problem.squadName}: {problem.message}{" "}
                {problem.periodId ? (
                  <Link href={`${PERIOD_LIST_PATH}/${problem.periodId}`} className="font-semibold underline">
                    Döneme git
                  </Link>
                ) : null}
              </span>
            ))}
          </span>
        </StatusMessage>
      ) : null}
    </div>
  );
}
