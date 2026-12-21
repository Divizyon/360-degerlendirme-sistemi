"use client";

// Prototip "Program seviyesi" kartı ve seviye seçme penceresi (PAGES.dir, DIR-2; CU-z8r3fedk9n).
// Bir dönem için: seviye adı, yıldızlar (listedeki sırası), puan aralığı, kim/ne zaman, Kilitli / Düzenlenebilir.
// Ekip sonuçları ana ekranı da bu kartı kullanabilir. Kaydetme ve kaldırma mevcut Server Action'larla yapılır.
import { Lock, PencilLine } from "lucide-react";
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { StatusMessage } from "@/components/ui/status-message";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";

import type { ProgramLevelOption, ProgramLevelPeriodRow } from "./load-program-levels";
import { PROGRAM_LEVEL_MESSAGES } from "./rules";

type SaveAction = (input: unknown) => Promise<ActionResult<{ periodId: string; levelId: string }>>;
type DeleteAction = (input: unknown) => Promise<ActionResult<{ periodId: string }>>;

const scoreFormat = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" });

/** "1,0 – 2,4" */
export function formatLevelRange(level: Pick<ProgramLevelOption, "minScore" | "maxScore">): string {
  return `${scoreFormat.format(level.minScore)} – ${scoreFormat.format(level.maxScore)}`;
}

/** Filled and empty stars: the level's place in the period's list (lowest = 1 star). */
export function levelStars(rank: number, total: number): string {
  const filled = Math.max(0, Math.min(rank, total));
  return "★".repeat(filled) + "☆".repeat(Math.max(0, total - filled));
}

export function ProgramLevelCard({
  row,
  onSave,
  onDelete,
  className,
}: {
  row: ProgramLevelPeriodRow;
  onSave: SaveAction;
  onDelete: DeleteAction;
  className?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(row.selectedLevelId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const selected = row.levels.find((level) => level.id === selectedId) ?? null;
  const total = row.levels.length;
  const subtitle = [row.sprintName, row.teamName, row.roundLabel].filter((part) => part && part !== "—").join(" · ");

  return (
    <section
      aria-label={`Program seviyesi: ${subtitle}`}
      className={cn(
        "flex flex-col gap-1 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[linear-gradient(150deg,var(--bg-surface),var(--accent-subtle))] p-5",
        className,
      )}
      data-slot="program-level-card"
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-h3">Program seviyesi</h3>
          <p className="truncate text-xs text-[var(--text-secondary)]">
            {subtitle || "—"} · dönem başına bir seviye
          </p>
        </div>
        {row.locked ? (
          <Badge variant="neutral">
            <Lock aria-hidden="true" className="size-3" /> Kilitli
          </Badge>
        ) : (
          <Badge variant="warning">Düzenlenebilir</Badge>
        )}
      </div>

      <p className="font-heading text-3xl font-extrabold">{selected?.label ?? "Seçilmedi"}</p>
      {selected && (
        <>
          <p aria-label={`${total} seviyeden ${selected.rank}.`} className="text-xl tracking-[4px] text-[var(--accent-text)]">
            {levelStars(selected.rank, total)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Puan aralığı {formatLevelRange(selected)}
            {row.entry && selectedId === row.selectedLevelId && (
              <>
                {" "}
                · {row.entry.byName ?? "—"}, {dateFormat.format(new Date(row.entry.at))}
              </>
            )}
          </p>
        </>
      )}

      <div className="mt-auto pt-4">
        {row.locked ? (
          <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Lock aria-hidden="true" className="size-3.5" /> {PROGRAM_LEVEL_MESSAGES.publishedLocked}
          </p>
        ) : total === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">{PROGRAM_LEVEL_MESSAGES.noLevelsDefined}</p>
        ) : (
          <Button type="button" variant="outline" onClick={() => (setFeedback(null), setDialogOpen(true))}>
            <PencilLine aria-hidden="true" className="size-4" /> {selected ? "Seviyeyi değiştir" : "Seviye seç"}
          </Button>
        )}
        {feedback && (
          <StatusMessage variant="success" className="mt-2">
            {feedback}
          </StatusMessage>
        )}
      </div>

      <LevelPickerDialog
        open={dialogOpen}
        row={row}
        currentId={selectedId}
        onClose={() => setDialogOpen(false)}
        onSave={onSave}
        onDelete={onDelete}
        onDone={(levelId, message) => {
          setSelectedId(levelId);
          setFeedback(message);
          setDialogOpen(false);
        }}
      />
    </section>
  );
}

function LevelPickerDialog({
  open,
  row,
  currentId,
  onClose,
  onSave,
  onDelete,
  onDone,
}: {
  open: boolean;
  row: ProgramLevelPeriodRow;
  currentId: string | null;
  onClose: () => void;
  onSave: SaveAction;
  onDelete: DeleteAction;
  onDone: (levelId: string | null, message: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(currentId);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const total = row.levels.length;

  function run(task: () => Promise<{ ok: boolean; levelId: string | null; message: string }>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await task();
        if (!result.ok) setError(result.message);
        else onDone(result.levelId, result.message);
      } catch {
        setError(PROGRAM_LEVEL_MESSAGES.saveFailed);
      }
    });
  }

  function save() {
    if (!choice) {
      setError(PROGRAM_LEVEL_MESSAGES.levelRequired);
      return;
    }
    run(async () => {
      const result = await onSave({ periodId: row.periodId, levelId: choice });
      return result.ok
        ? { ok: true, levelId: result.data.levelId, message: "Program seviyesi kaydedildi." }
        : { ok: false, levelId: null, message: result.message };
    });
  }

  function remove() {
    run(async () => {
      const result = await onDelete({ periodId: row.periodId });
      return result.ok
        ? { ok: true, levelId: null, message: "Program seviyesi kaldırıldı." }
        : { ok: false, levelId: null, message: result.message };
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next) setChoice(currentId);
        if (!next && !isPending) {
          setError(null);
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Program seviyesini seç</AlertDialogTitle>
          <AlertDialogDescription>
            {[row.sprintName, row.teamName, row.roundLabel].filter((part) => part && part !== "—").join(" · ")} için genel seviye listesinden bir
            seviye seç. Sonuçlar yayımlanınca seviye kilitlenir.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div role="radiogroup" aria-label="Seviyeler" className="flex flex-col gap-2">
          {row.levels.map((level) => {
            const checked = choice === level.id;
            return (
              <button
                key={level.id}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => setChoice(level.id)}
                className={cn(
                  "flex items-center gap-3 rounded-[var(--radius-card)] border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                  checked
                    ? "border-[var(--accent-default)] bg-[var(--accent-subtle)]"
                    : "border-[var(--border-default)] hover:bg-[var(--bg-card)]",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{level.label}</span>
                  <span className="block text-xs tabular-nums text-[var(--text-secondary)]">
                    Puan aralığı {formatLevelRange(level)}
                  </span>
                </span>
                <span aria-hidden="true" className="tracking-[3px] text-[var(--accent-text)]">
                  {levelStars(level.rank, total)}
                </span>
              </button>
            );
          })}
        </div>
        {error && <FieldError>{error}</FieldError>}
        <AlertDialogFooter>
          {currentId && (
            <Button type="button" variant="ghost" disabled={isPending} onClick={remove} className="mr-auto">
              Seviyeyi kaldır
            </Button>
          )}
          <AlertDialogCancel variant="ghost" disabled={isPending}>
            Vazgeç
          </AlertDialogCancel>
          <AlertDialogAction type="button" onClick={save} disabled={isPending || !choice}>
            {isPending ? "Kaydediliyor…" : "Kaydet"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
