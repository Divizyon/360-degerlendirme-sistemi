// Small display pieces shared by the period form (period-form.tsx) and the
// create wizard (period-create-wizard.tsx). No state and no hooks, so they work
// in either Client Component.

import Link from "next/link";
import type { FieldError } from "react-hook-form";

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
      {feedback.message}
      <FeedbackLinks links={feedback.links} />
    </StatusMessage>
  );
}

function FeedbackLinks({ links }: { links?: readonly FeedbackLink[] }) {
  if (!links || links.length === 0) return null;
  return links.map((link, index) => (
    <span key={link.href}>
      {index === 0 ? " " : " · "}
      <Link
        href={link.href}
        className="font-medium text-foreground underline underline-offset-4"
      >
        {link.label}
      </Link>
    </span>
  ));
}
