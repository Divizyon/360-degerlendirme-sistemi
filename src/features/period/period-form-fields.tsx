// Small display pieces shared by the period form (period-form.tsx) and the
// create wizard (period-create-wizard.tsx). No state and no hooks, so they work
// in either Client Component.

import type { FieldError } from "react-hook-form";

import { LinkButton } from "@/components/ui-kit/link-button";
import { StatusMessage } from "@/components/ui/status-message";

import type { FeedbackLink, FormFeedback, PeriodFormField } from "./period-form-result";

type FieldProps = {
  id: PeriodFormField;
  label: string;
  error?: FieldError;
  children: React.ReactNode;
};

/** Label, control and the field's error (id `<field>-error`, for aria-describedby). */
export function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <StatusMessage variant="error" id={`${id}-error`}>
          {error.message}
        </StatusMessage>
      )}
    </div>
  );
}

/** Success or error message after saving, with its links. */
export function FormFeedbackMessage({ feedback }: { feedback: FormFeedback | null }) {
  if (!feedback) return null;
  return (
    <StatusMessage variant={feedback.type === "success" ? "success" : "error"}>
      <span className="flex flex-col items-start gap-2">
        <span>{feedback.message}</span>
        <FeedbackLinks links={feedback.links} />
      </span>
    </StatusMessage>
  );
}

function FeedbackLinks({ links }: { links?: readonly FeedbackLink[] }) {
  if (!links || links.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-2">
      {links.map((link) => (
        <LinkButton key={link.href} href={link.href}>
          {link.label}
        </LinkButton>
      ))}
    </span>
  );
}
