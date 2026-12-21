"use client";

import { Layers, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusMessage } from "@/components/ui/status-message";

import { setCompetencyActiveAction } from "./actions";
import { sortCompetencies } from "./competencies";
import { CompetencyForm } from "./competency-form";
import {
  COMPETENCY_STATUS_LABELS,
  COMPETENCY_TYPE_LABELS,
  type CompetencyItem,
} from "./schemas";

type DialogMode =
  | { kind: "list" }
  | { kind: "create" }
  | { kind: "edit"; competency: CompetencyItem };

type CompetenciesDialogProps = {
  initialCompetencies: CompetencyItem[];
  loadError?: string | null;
  canCreate: boolean;
  canUpdate: boolean;
};

export function CompetenciesDialog({
  initialCompetencies,
  loadError = null,
  canCreate,
  canUpdate,
}: CompetenciesDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CompetencyItem[]>(() =>
    sortCompetencies(initialCompetencies),
  );
  const [mode, setMode] = useState<DialogMode>({ kind: "list" });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setItems(sortCompetencies(initialCompetencies));
      setMode({ kind: "list" });
      setFeedback(null);
      setActionError(null);
      setPendingId(null);
    }
  }

  function handleSaved(saved: CompetencyItem, isNew: boolean) {
    setItems((current) =>
      sortCompetencies(
        isNew
          ? [...current, saved]
          : current.map((item) => (item.id === saved.id ? saved : item)),
      ),
    );
    setMode({ kind: "list" });
    setActionError(null);
    setFeedback(isNew ? `"${saved.name}" yetkinliği eklendi.` : `"${saved.name}" güncellendi.`);
    router.refresh();
  }

  async function handleToggleActive(competency: CompetencyItem) {
    setPendingId(competency.id);
    setActionError(null);
    setFeedback(null);
    try {
      const result = await setCompetencyActiveAction({
        id: competency.id,
        isActive: !competency.isActive,
      });
      if (!result.ok) {
        setActionError(result.message);
        return;
      }
      setItems((current) =>
        sortCompetencies(
          current.map((item) => (item.id === result.data.id ? result.data : item)),
        ),
      );
      setFeedback(
        result.data.isActive
          ? `"${result.data.name}" aktifleştirildi.`
          : `"${result.data.name}" pasife alındı.`,
      );
      router.refresh();
    } catch {
      setActionError("Yetkinlik durumu güncellenemedi. Lütfen tekrar deneyin.");
    } finally {
      setPendingId(null);
    }
  }

  const title =
    mode.kind === "create"
      ? "Yeni yetkinlik"
      : mode.kind === "edit"
        ? "Yetkinliği düzenle"
        : "Yetkinlikler";

  const description =
    mode.kind === "create"
      ? "Yeni bir ortak veya alana özgü yetkinlik tanımlayın."
      : mode.kind === "edit"
        ? "Yetkinlik adını, türünü veya açıklamasını güncelleyin."
        : "Soru havuzunda kullanılan yetkinlikleri görüntüleyin, düzenleyin veya pasife alın.";

  return (
    <>
      <Button type="button" variant="outline" onClick={() => handleOpenChange(true)}>
        <Layers aria-hidden="true" className="size-4" />
        Yetkinlikler
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogPopup className="flex max-h-[85vh] max-w-2xl flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {mode.kind === "create" ? (
            <CompetencyForm
              key="create"
              competency={null}
              onSaved={(saved) => handleSaved(saved, true)}
              onCancel={() => setMode({ kind: "list" })}
            />
          ) : mode.kind === "edit" ? (
            <CompetencyForm
              key={mode.competency.id}
              competency={mode.competency}
              onSaved={(saved) => handleSaved(saved, false)}
              onCancel={() => setMode({ kind: "list" })}
            />
          ) : (
            <CompetenciesDialogBody
              competencies={items}
              loadError={loadError}
              feedback={feedback}
              actionError={actionError}
              canCreate={canCreate}
              canUpdate={canUpdate}
              pendingId={pendingId}
              onCreateClick={() => {
                setFeedback(null);
                setActionError(null);
                setMode({ kind: "create" });
              }}
              onEditClick={(competency) => {
                setFeedback(null);
                setActionError(null);
                setMode({ kind: "edit", competency });
              }}
              onToggleActive={handleToggleActive}
            />
          )}
        </DialogPopup>
      </Dialog>
    </>
  );
}

export type CompetenciesDialogBodyProps = {
  competencies: readonly CompetencyItem[];
  loadError?: string | null;
  feedback?: string | null;
  actionError?: string | null;
  canCreate: boolean;
  canUpdate: boolean;
  pendingId?: string | null;
  onCreateClick?: () => void;
  onEditClick?: (competency: CompetencyItem) => void;
  onToggleActive?: (competency: CompetencyItem) => void;
};

export function CompetenciesDialogBody({
  competencies,
  loadError = null,
  feedback = null,
  actionError = null,
  canCreate,
  canUpdate,
  pendingId = null,
  onCreateClick,
  onEditClick,
  onToggleActive,
}: CompetenciesDialogBodyProps) {
  const activeCount = competencies.filter((item) => item.isActive).length;
  const inactiveCount = competencies.length - activeCount;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--text-secondary)] tabular-nums">
          {loadError ? "Yetkinlik listesi okunamadı" : `${activeCount} aktif · ${inactiveCount} pasif`}
        </p>
        {canCreate && (
          <Button type="button" size="sm" onClick={onCreateClick}>
            <Plus aria-hidden="true" className="size-4" />
            Yeni yetkinlik
          </Button>
        )}
      </div>

      {feedback && (
        <StatusMessage variant="success" appearance="box">
          {feedback}
        </StatusMessage>
      )}
      {actionError && (
        <StatusMessage variant="error" appearance="box">
          {actionError}
        </StatusMessage>
      )}

      {loadError ? (
        <StatusMessage variant="error" appearance="box">
          {loadError}
        </StatusMessage>
      ) : competencies.length === 0 ? (
        <EmptyState
          titleAs="h3"
          icon={<Layers aria-hidden="true" className="size-8" />}
          title="Henüz yetkinlik yok"
          description="Soru eklemeden önce ortak veya alana özgü bir yetkinlik oluşturun."
        />
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
          {competencies.map((competency) => {
            const isRowPending = pendingId === competency.id;
            return (
              <li
                key={competency.id}
                className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-card)] p-3.5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {competency.name}
                    </span>
                    <Badge variant={competency.type === "common" ? "info" : "neutral"}>
                      {COMPETENCY_TYPE_LABELS[competency.type]}
                    </Badge>
                    <Badge variant={competency.isActive ? "success" : "neutral"}>
                      {competency.isActive
                        ? COMPETENCY_STATUS_LABELS.active
                        : COMPETENCY_STATUS_LABELS.inactive}
                    </Badge>
                  </div>
                  {competency.description && (
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {competency.description}
                    </p>
                  )}
                </div>

                {canUpdate && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={isRowPending}
                      onClick={() => onEditClick?.(competency)}
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                      Düzenle
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      loading={isRowPending}
                      loadingText="Güncelleniyor…"
                      onClick={() => onToggleActive?.(competency)}
                    >
                      {competency.isActive ? "Pasife al" : "Aktifleştir"}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
