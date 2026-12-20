// Body of the strong delete confirmation (task 048 EK 1, local prototype): a
// warning box with the real counts, then a field where the period's name must
// be typed before "Kalıcı olarak sil" is enabled. No hooks: the dialog
// (DeletePeriodButton) owns the typed text.
import { TriangleAlert } from "lucide-react";

import { Input } from "@/components/ui/input";

import { deletionWarningText, type DeletionImpact } from "./delete-period-impact";

export type StrongDeleteConfirm = {
  /** The name to type: the period page heading or the card title (e.g. "Divizyon Günlüğü"). */
  name: string;
  impact: DeletionImpact;
};

export function StrongDeleteConfirmation({
  confirm,
  typed,
  onTypedChange,
  inputId,
  disabled = false,
}: {
  confirm: StrongDeleteConfirm;
  typed: string;
  onTypedChange: (value: string) => void;
  inputId: string;
  disabled?: boolean;
}) {
  const warningId = `${inputId}-warning`;
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div
        id={warningId}
        role="alert"
        className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[var(--status-error-fg)] bg-[color-mix(in_srgb,var(--status-error-fg)_8%,var(--bg-surface))] p-3 text-sm text-[var(--text-primary)]"
      >
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--status-error-fg)]" />
        <p>{deletionWarningText(confirm.impact)}</p>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm text-[var(--text-primary)]">
          Onaylamak için dönem adını yazın: <strong className="font-semibold">{confirm.name}</strong>
        </label>
        <Input
          id={inputId}
          value={typed}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          aria-describedby={warningId}
          onChange={(event) => onTypedChange(event.target.value)}
        />
      </div>
    </div>
  );
}
