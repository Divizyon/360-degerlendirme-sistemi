"use client";

// "Sprint değerlendirmesi oluştur" (042 EK 1–4): the wizard's state and steps.
// Steps 3–5 are the components of tasks 043 (Atamalar) and 044 (Formlar,
// Takvim). Each step is one card; the Geri / Devam row sits under it.
// Saving: sprint-wizard-save.ts with the existing Server Actions.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";

import { addBankQuestionsToPeriodAction } from "@/features/question-bank/actions";

import { createPeriodAction, deletePeriodAction, generatePeriodAssignmentsAction, startPeriodAction } from "./actions";
import { WizardBackLink } from "./create-choice-view";
import type { EvaluationTypeKey } from "./evaluation-types";
import { periodListHref } from "./period-list-filters";
import {
  ALL_EVALUATION_TYPE_KEYS,
  buildSavePlan,
  clampStepIndex,
  continueBlocker,
  estimateEvaluationCount,
  MENTOR_SESSION_WARNING,
  nextStepIndex,
  reviewNotes,
  reviewRows,
  saveBlockers,
  SPRINT_WIZARD_STEPS,
  SPRINT_WIZARD_TITLE,
  toAssignmentSprints,
  isAllSelected,
  selectAllLabel,
  toggleAllSelection,
  toggleSelection,
  type WizardSprint,
} from "./sprint-wizard";
import {
  DEFAULT_SPRINT_WIZARD_PEER_COUNT,
  type SprintWizardPeerCount,
} from "./sprint-wizard-assignments";
import { SprintWizardAssignmentsStep } from "./sprint-wizard-assignments-step";
import {
  initialSprintWizardFormChoices,
  noQuestionsBlocker,
  type SprintWizardFormChoices,
  type SprintWizardFormOptions,
  typesWithoutQuestions,
} from "./sprint-wizard-forms";
import { sprintWizardQuestionIdsToCopyAction } from "./sprint-wizard-forms-actions";
import { SprintWizardFormsStep } from "./sprint-wizard-forms-step";
import {
  ReviewStepBody,
  SprintsStepBody,
  SprintWizardStepBar,
  TypesStepBody,
  WizardFooter,
} from "./sprint-wizard-parts";
import { allPairsCreated, pairKey, saveOutcomeSummary, saveSprintWizard, type SaveMode, type SaveOutcome } from "./sprint-wizard-save";
import {
  defaultScheduleForSprints,
  validateSchedule,
  type SprintWizardSchedule,
} from "./sprint-wizard-schedule";
import { SprintWizardScheduleStep } from "./sprint-wizard-schedule-step";

export type SprintWizardScreenProps = {
  iteration: { id: number; name: string } | null;
  sprints: WizardSprint[];
  /** From getSprintWizardFormOptions; "Varsayılan form" options when it failed. */
  formOptions: SprintWizardFormOptions;
  /** Step shown first; set by render tests. */
  initialStepIndex?: number;
  /** Preselected sprints; set by render tests. */
  initialSprintIds?: number[];
};

export function SprintWizardScreen({
  iteration,
  sprints,
  formOptions,
  initialStepIndex = 0,
  initialSprintIds = [],
}: SprintWizardScreenProps) {
  const [stepIndex, setStepIndex] = useState(clampStepIndex(initialStepIndex));
  const [sprintIds, setSprintIds] = useState<number[]>(initialSprintIds);
  const [types, setTypes] = useState<EvaluationTypeKey[]>([...ALL_EVALUATION_TYPE_KEYS]);
  const [peerCount, setPeerCount] = useState<SprintWizardPeerCount>(DEFAULT_SPRINT_WIZARD_PEER_COUNT);
  const [formChoices, setFormChoices] = useState<SprintWizardFormChoices>(() =>
    initialSprintWizardFormChoices(formOptions),
  );
  const [schedule, setSchedule] = useState<SprintWizardSchedule>(() =>
    defaultScheduleForSprints(sprints.filter((sprint) => initialSprintIds.includes(sprint.id))),
  );
  // Efe (21 Ara): the "Formlar" preview opens in the step; the wizard keeps everything entered.
  const [formPreview, setFormPreview] = useState<EvaluationTypeKey | null>(null);
  const [scheduleTouched, setScheduleTouched] = useState(false);
  const [showScheduleErrors, setShowScheduleErrors] = useState(false);
  const [saving, setSaving] = useState<SaveMode | null>(null);
  const [outcome, setOutcome] = useState<{ mode: SaveMode; result: SaveOutcome } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // PR #209 review 3: pairs already created (also by a try that failed half way), skipped on a retry.
  const [createdKeys, setCreatedKeys] = useState<ReadonlySet<string>>(() => new Set());
  // K-5: pairs whose period exists with its questions but did not start: a retry goes on with it.
  const [resumeIds, setResumeIds] = useState<ReadonlyMap<string, string>>(() => new Map());
  const stepRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);

  // After a step change, move focus to the new step (not on first render).
  useEffect(() => {
    if (movedRef.current) stepRef.current?.focus();
  }, [stepIndex]);

  const sprintOrder = sprints.map((sprint) => sprint.id);
  const selectedSprints = sprints.filter((sprint) => sprintIds.includes(sprint.id));
  const count = estimateEvaluationCount(selectedSprints, types, peerCount);
  const step = SPRINT_WIZARD_STEPS[stepIndex];
  const plan = buildSavePlan(selectedSprints);
  const questionBlocker = noQuestionsBlocker(typesWithoutQuestions(formOptions, types));
  const blockers = [
    ...saveBlockers({ sprints: selectedSprints, types, peerCount, schedule }),
    ...(questionBlocker ? [questionBlocker] : []),
  ];
  // Every planned pair exists: saving again would only repeat them, so the buttons close.
  const allCreated = allPairsCreated(selectedSprints, createdKeys);
  // Sprint and Türler keep "Devam et" disabled; Takvim shows its date errors instead.
  const nextDisabled = step.id !== "schedule" && continueBlocker(step.id, { sprintIds, types, schedule }) !== null;
  const listHref = periodListHref({ iterationId: iteration?.id });

  function goTo(index: number) {
    movedRef.current = true;
    setFormPreview(null);
    setStepIndex(clampStepIndex(index));
  }

  function goNext() {
    // Until the dates are edited they follow the selected sprints (044's default).
    if (step.id === "forms" && !scheduleTouched) setSchedule(defaultScheduleForSprints(selectedSprints));
    const next = nextStepIndex(stepIndex, { sprintIds, types, schedule });
    if (next === stepIndex) {
      setShowScheduleErrors(true);
      return;
    }
    goTo(next);
  }

  async function save(mode: SaveMode) {
    setSaving(mode);
    setSaveError(null);
    try {
      // The questions are read before any period is made: without them nothing is created.
      const questionIds = await sprintWizardQuestionIdsToCopyAction(types);
      if (!questionIds.ok) {
        setSaveError(questionIds.message);
        return;
      }
      const result = await saveSprintWizard(
        { sprints: selectedSprints, types, peerCount, schedule, mode, questionIds: questionIds.data, done: createdKeys, resume: resumeIds },
        {
          createPeriod: createPeriodAction,
          generateAssignments: generatePeriodAssignmentsAction,
          startPeriod: startPeriodAction,
          addQuestions: addBankQuestionsToPeriodAction,
          deletePeriod: deletePeriodAction,
          onCreated: (pair, done) => {
            const key = pairKey(pair);
            if (done) setCreatedKeys((keys) => new Set(keys).add(key));
            setResumeIds((ids) => {
              const next = new Map(ids);
              if (done) next.delete(key);
              else next.set(key, pair.periodId);
              return next;
            });
          },
        },
      );
      setOutcome({ mode, result });
    } catch {
      setSaveError("Kaydedilemedi. Lütfen tekrar deneyin.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <WizardBackLink />
      <PageHeader title={SPRINT_WIZARD_TITLE} description={iteration?.name ?? null} />
      <SprintWizardStepBar currentIndex={stepIndex} />

      {outcome ? (
        <div className="flex flex-col gap-3">
          <StatusMessage variant={outcome.result.created.length > 0 ? "success" : "warning"} appearance="box">
            {saveOutcomeSummary(outcome.result, outcome.mode)}
          </StatusMessage>
          {outcome.result.problems.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-[var(--text-secondary)]">
              {outcome.result.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-3">
            {/* K-5: failed pairs can be tried again; done ones are skipped. */}
            {outcome.result.problems.length > 0 && !allCreated && (
              <Button type="button" variant="outline" onClick={() => setOutcome(null)}>
                Hatalı olanları tekrar dene
              </Button>
            )}
            <Link href={listHref} className={buttonVariants({ className: "w-fit" })}>
              Değerlendirme dönemlerine dön
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Focus target after a step change: the card's heading is read first. */}
          <div ref={stepRef} tabIndex={-1} data-step={step.id} className="outline-none">
            {step.id === "sprints" && (
              <SectionCard
                as="h2"
                title={step.title}
                action={
                  sprints.length > 0 ? (
                    // 042 EK 9: small button, 44px touch area via ::after (design-rules §5).
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-slot="select-all-sprints"
                      className="relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
                      onClick={() => setSprintIds((current) => toggleAllSelection(current, sprintOrder))}
                    >
                      {selectAllLabel(isAllSelected(sprintIds, sprintOrder))}
                    </Button>
                  ) : undefined
                }
              >
                <SprintsStepBody
                  sprints={sprints}
                  selectedIds={sprintIds}
                  onToggle={(id) => setSprintIds((current) => toggleSelection(current, id, sprintOrder))}
                />
              </SectionCard>
            )}
            {step.id === "types" && (
              <SectionCard as="h2" title={step.title}>
                <TypesStepBody
                  selected={types}
                  onToggle={(key) => setTypes((current) => toggleSelection(current, key, ALL_EVALUATION_TYPE_KEYS))}
                />
              </SectionCard>
            )}
            {step.id === "assignments" && (
              <SprintWizardAssignmentsStep
                sprints={toAssignmentSprints(selectedSprints)}
                types={types}
                peerCount={peerCount}
                onPeerCountChange={setPeerCount}
              />
            )}
            {step.id === "forms" && (
              <SprintWizardFormsStep
                types={types}
                options={formOptions}
                choices={formChoices}
                onChange={(key, value) => setFormChoices((current) => ({ ...current, [key]: value }))}
                previewKey={formPreview}
                onPreviewChange={setFormPreview}
                // Until edited, the dates follow the selected sprints (as goNext sets them).
                previewEndsOn={(scheduleTouched ? schedule : defaultScheduleForSprints(selectedSprints)).endsOn}
              />
            )}
            {step.id === "schedule" && (
              <SprintWizardScheduleStep
                schedule={schedule}
                errors={showScheduleErrors ? validateSchedule(schedule) : {}}
                onChange={(next) => {
                  setScheduleTouched(true);
                  setSchedule(next);
                }}
              />
            )}
            {step.id === "review" && (
              <SectionCard as="h2" title={step.title}>
                <ReviewStepBody
                  rows={reviewRows({
                    iterationName: iteration?.name ?? null,
                    sprints: selectedSprints,
                    types,
                    peerCount,
                    schedule,
                  })}
                  showMentorWarning={types.includes("mentor")}
                  mentorWarning={MENTOR_SESSION_WARNING}
                  notes={reviewNotes(types, schedule)}
                  plan={plan}
                  blockers={blockers}
                />
              </SectionCard>
            )}
          </div>

          <WizardFooter
            onBack={stepIndex > 0 ? () => goTo(stepIndex - 1) : undefined}
            backDisabled={saving !== null}
            count={count}
          >
            {step.id === "review" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={blockers.length > 0 || saving !== null || allCreated}
                  loading={saving === "draft"}
                  loadingText="Kaydediliyor…"
                  onClick={() => void save("draft")}
                >
                  Taslak kaydet
                </Button>
                <Button
                  type="button"
                  disabled={blockers.length > 0 || saving !== null || allCreated}
                  loading={saving === "send"}
                  loadingText="Gönderiliyor…"
                  onClick={() => void save("send")}
                >
                  <Send aria-hidden="true" />
                  Formları gönder
                </Button>
              </>
            ) : (
              <Button type="button" disabled={nextDisabled} onClick={goNext}>
                Devam et
              </Button>
            )}
          </WizardFooter>
          {saveError && <StatusMessage variant="error">{saveError}</StatusMessage>}
        </>
      )}
    </div>
  );
}
