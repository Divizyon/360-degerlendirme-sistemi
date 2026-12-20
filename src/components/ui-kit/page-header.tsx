import type * as React from "react";
import { cn } from "cn";

type PageHeaderProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons or selectors on the right (prototype `.ph .act`). */
  actions?: React.ReactNode;
  /** Id for `aria-labelledby` on the page section. */
  titleId?: string;
  className?: string;
};

/** Page title row (prototype `.ph`): h1 + short description, actions on the right. */
export function PageHeader({ title, description, actions, titleId, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end gap-4", className)}>
      <div className="min-w-0">
        <h1 id={titleId}>{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-[680px] text-[var(--text-secondary)]">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="ml-auto flex flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </div>
  );
}
