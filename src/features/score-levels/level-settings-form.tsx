"use client";

// Program ekibi dönem için genel ve tür bazlı (öz, akran, mentor) puan seviyelerini
// tanımlar (US 5.2.2, CU-z8r3feb5yk). Doğrulama ortak Zod şemasıyla yapılır; kayıt
// Server Action'a gider ve orada oturum, rol, şema ve kilit kuralı tekrar denetlenir.
import Link from "next/link";
import { useMemo, useState } from "react";

import { SCORE_MAX, SCORE_MIN } from "@/features/question-scores/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/action-result";

import { type ExistingScoreLevel, LEVEL_SETTINGS_MESSAGES } from "./level-settings-rules";
import type { SaveLevelSettingsResult } from "./level-settings-save";
import {
  formatLevelScoreInput,
  LEVEL_SECTIONS,
  type LevelRaterType,
  type LevelSettingsInput,
  levelSettingsSchema,
  parseLevelScore,
} from "./level-settings-schemas";

type DraftRow = {
  clientKey: string;
  id?: string;
  raterType: LevelRaterType;
  label: string;
  minScore: string;
  maxScore: string;
};

type RowFieldErrors = {
  label?: string;
  minScore?: string;
  maxScore?: string;
};

type Feedback = { type: "success" | "error"; message: string };

type LevelSettingsFormProps = {
  periodId: string;
  initialLevels: ExistingScoreLevel[];
  editable: boolean;
  lockedReason: string | null;
  onSave: (input: LevelSettingsInput) => Promise<ActionResult<SaveLevelSettingsResult>>;
};

function toDraftRows(levels: readonly ExistingScoreLevel[]): DraftRow[] {
  return levels.map((row) => ({
    clientKey: row.id,
    id: row.id,
    raterType: row.raterType,
    label: row.label,
    minScore: formatLevelScoreInput(row.minScore),
    maxScore: formatLevelScoreInput(row.maxScore),
  }));
}

/** Bölüm içindeki satırların alt sınıra göre sıra numarasını (1 = en düşük) hesaplar. */
function computeSectionRanks(rows: readonly DraftRow[]): Map<string, number> {
  const ranked = rows
    .map((row) => {
      const min = parseLevelScore(row.minScore);
      const max = parseLevelScore(row.maxScore);
      return min.ok
        ? {
            clientKey: row.clientKey,
            min: min.value,
            max: max.ok ? max.value : min.value,
            label: row.label.trim(),
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .toSorted((a, b) => a.min - b.min || a.max - b.max || a.label.localeCompare(b.label, "tr"));

  const ranks = new Map<string, number>();
  ranked.forEach((item, index) => ranks.set(item.clientKey, index + 1));
  return ranks;
}

export function LevelSettingsForm({
  periodId,
  initialLevels,
  editable,
  lockedReason,
  onSave,
}: LevelSettingsFormProps) {
  const [rows, setRows] = useState<DraftRow[]>(() => toDraftRows(initialLevels));
  const [rowErrors, setRowErrors] = useState<Record<string, RowFieldErrors>>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [needsRecompute, setNeedsRecompute] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DraftRow | null>(null);

  const sectionRanks = useMemo(() => {
    const map = new Map<string, number>();
    for (const section of LEVEL_SECTIONS) {
      const sectionRows = rows.filter((row) => row.raterType === section.raterType);
      for (const [key, rank] of computeSectionRanks(sectionRows)) {
        map.set(key, rank);
      }
    }
    return map;
  }, [rows]);

  function addRow(raterType: LevelRaterType) {
    setFeedback(null);
    setRows((current) => [
      ...current,
      {
        clientKey: crypto.randomUUID(),
        raterType,
        label: "",
        minScore: "",
        maxScore: "",
      },
    ]);
  }

  function updateRow(clientKey: string, field: "label" | "minScore" | "maxScore", value: string) {
    setRows((current) =>
      current.map((row) => (row.clientKey === clientKey ? { ...row, [field]: value } : row)),
    );
    setRowErrors((current) => {
      const existing = current[clientKey];
      if (!existing?.[field]) return current;
      const next = { ...existing, [field]: undefined };
      return { ...current, [clientKey]: next };
    });
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    const keyToDelete = pendingDelete.clientKey;
    setRows((current) => current.filter((row) => row.clientKey !== keyToDelete));
    setRowErrors((current) => {
      if (!(keyToDelete in current)) return current;
      const next = { ...current };
      delete next[keyToDelete];
      return next;
    });
    setPendingDelete(null);
    setFeedback(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || isSaving) return;

    setFeedback(null);
    setNeedsRecompute(false);

    const payload: LevelSettingsInput = {
      levels: rows.map((row) => ({
        ...(row.id ? { id: row.id } : {}),
        raterType: row.raterType,
        label: row.label,
        minScore: row.minScore,
        maxScore: row.maxScore,
      })),
    };

    const parsed = levelSettingsSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, RowFieldErrors> = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "levels" && typeof issue.path[1] === "number") {
          const targetRow = rows[issue.path[1]];
          const field = issue.path[2];
          if (targetRow && (field === "label" || field === "minScore" || field === "maxScore")) {
            nextErrors[targetRow.clientKey] = {
              ...nextErrors[targetRow.clientKey],
              [field]: nextErrors[targetRow.clientKey]?.[field] ?? issue.message,
            };
          }
        }
      }
      setRowErrors(nextErrors);
      setFeedback({
        type: "error",
        message: parsed.error.issues[0]?.message ?? LEVEL_SETTINGS_MESSAGES.invalidForm,
      });
      return;
    }

    setRowErrors({});
    setIsSaving(true);
    try {
      const result = await onSave(payload);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        return;
      }

      setRows(toDraftRows(result.data.levels));
      setNeedsRecompute(result.data.needsRecompute);
      setFeedback({ type: "success", message: "Seviyeler kaydedildi." });
    } catch {
      setFeedback({ type: "error", message: LEVEL_SETTINGS_MESSAGES.saveFailed });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-6">
      <p className="text-sm text-[var(--text-secondary)]">
        Puan aralıkları {SCORE_MIN}–{SCORE_MAX} ölçeğinde tanımlanır ve sınırlar dahildir. Her bölümde sıra, en düşük
        puana göre otomatik belirlenir. Tür için özel seviye tanımlanmazsa Genel liste kullanılır.
      </p>

      {!editable && lockedReason && (
        <p role="status" className="text-sm font-medium text-[var(--status-warning-fg)]">
          {lockedReason}
        </p>
      )}

      {LEVEL_SECTIONS.map((section) => {
        const sectionRows = rows.filter((row) => row.raterType === section.raterType);

        return (
          <Card key={section.key}>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <CardTitle>{section.title}</CardTitle>
                <CardDescription>{section.description}</CardDescription>
              </div>
              {editable && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addRow(section.raterType)}
                >
                  Seviye ekle
                </Button>
              )}
            </CardHeader>

            <CardContent className="flex flex-col gap-3">
              {sectionRows.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  {section.raterType === null
                    ? "Henüz genel seviye tanımlanmamış."
                    : "Özel seviye tanımlanmamış; sonuçlarda Genel liste kullanılır."}
                </p>
              ) : (
                sectionRows.map((row, index) => {
                  const errors = rowErrors[row.clientKey] ?? {};
                  const rank = sectionRanks.get(row.clientKey);
                  const labelId = `${row.clientKey}-label`;
                  const minId = `${row.clientKey}-min`;
                  const maxId = `${row.clientKey}-max`;

                  return (
                    <div
                      key={row.clientKey}
                      className="flex flex-col gap-2 border-b border-border pb-3 last:border-b-0 last:pb-0"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr_7rem_7rem_auto] sm:items-end">
                        <div className="flex items-center sm:pb-2">
                          <Badge variant="neutral">{rank ? `Sıra ${rank}` : `#${index + 1}`}</Badge>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label htmlFor={labelId} className="text-xs font-medium text-[var(--text-secondary)]">
                            Seviye adı
                          </label>
                          <Input
                            id={labelId}
                            value={row.label}
                            disabled={!editable}
                            placeholder="Örn. Güçlü"
                            aria-invalid={errors.label ? true : undefined}
                            aria-describedby={errors.label ? `${labelId}-error` : undefined}
                            onChange={(e) => updateRow(row.clientKey, "label", e.target.value)}
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <label htmlFor={minId} className="text-xs font-medium text-[var(--text-secondary)]">
                            En düşük
                          </label>
                          <Input
                            id={minId}
                            inputMode="decimal"
                            value={row.minScore}
                            disabled={!editable}
                            placeholder={`${SCORE_MIN}`}
                            className="text-right tabular-nums"
                            aria-label={`${section.title} seviyesi en düşük puan`}
                            aria-invalid={errors.minScore ? true : undefined}
                            aria-describedby={errors.minScore ? `${minId}-error` : undefined}
                            onChange={(e) => updateRow(row.clientKey, "minScore", e.target.value)}
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <label htmlFor={maxId} className="text-xs font-medium text-[var(--text-secondary)]">
                            En yüksek
                          </label>
                          <Input
                            id={maxId}
                            inputMode="decimal"
                            value={row.maxScore}
                            disabled={!editable}
                            placeholder={`${SCORE_MAX}`}
                            className="text-right tabular-nums"
                            aria-label={`${section.title} seviyesi en yüksek puan`}
                            aria-invalid={errors.maxScore ? true : undefined}
                            aria-describedby={errors.maxScore ? `${maxId}-error` : undefined}
                            onChange={(e) => updateRow(row.clientKey, "maxScore", e.target.value)}
                          />
                        </div>

                        {editable && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            aria-label={`${row.label.trim() || `${section.title} ${index + 1}. seviye`} sil`}
                            onClick={() => setPendingDelete(row)}
                          >
                            Sil
                          </Button>
                        )}
                      </div>

                      {errors.label && <FieldError id={`${labelId}-error`}>{errors.label}</FieldError>}
                      {errors.minScore && <FieldError id={`${minId}-error`}>{errors.minScore}</FieldError>}
                      {errors.maxScore && <FieldError id={`${maxId}-error`}>{errors.maxScore}</FieldError>}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        );
      })}

      {editable && (
        <div className="flex flex-col items-start gap-3">
          <Button type="submit" disabled={isSaving}>
            {isSaving ? "Kaydediliyor…" : "Kaydet"}
          </Button>

          {feedback && (
            <p
              role={feedback.type === "error" ? "alert" : "status"}
              className={
                feedback.type === "error"
                  ? "text-sm text-[var(--status-error-fg)]"
                  : "text-sm text-[var(--status-success-fg)]"
              }
            >
              {feedback.message}
            </p>
          )}

          {needsRecompute && (
            <p role="status" className="text-sm text-[var(--status-info-fg)]">
              {LEVEL_SETTINGS_MESSAGES.recomputeHint}{" "}
              <Link href={`/donemler/${periodId}/sonuclar`} className="font-medium underline">
                Sonuçlar sayfasına git
              </Link>
            </p>
          )}
        </div>
      )}

      {/* Seviye silmeden önce kullanıcı onayı (kayıtlı sonuçtaki level_id bağlantısı silinince boşalır). */}
      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingDelete(null);
        }}
        disablePointerDismissal
      >
        <DialogPopup role="alertdialog" showCloseButton={false}>
          <DialogHeader className="pr-0">
            <DialogTitle>Seviyeyi sil</DialogTitle>
            <DialogDescription>
              {pendingDelete?.label.trim()
                ? `"${pendingDelete.label.trim()}" seviyesi listeden kaldırılacak.`
                : "Seçili seviye satırı listeden kaldırılacak."}{" "}
              Kaydettiğinizde bu seviyeye bağlı hesaplanmış sonuçların seviye alanı yeniden hesaplanana kadar boş kalır.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setPendingDelete(null)}>
              Vazgeç
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDelete}>
              Seviyeyi sil
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </form>
  );
}
