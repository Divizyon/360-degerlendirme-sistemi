"use client";

// "Sil" for the period page and the sprint page (task 048): the existing
// DeletePeriodButton (confirmation dialog, draft-only action), then either
// leave the deleted period's page or refresh the current page.

import { useRouter } from "next/navigation";

import { DeletePeriodButton, type DeletePeriodButtonProps } from "./delete-period-button";

export type DeletePeriodNavigateButtonProps = Omit<DeletePeriodButtonProps, "open" | "onOpenChange" | "onDeleted"> & {
  /** `{ href }`: go there (replacing the page); `"refresh"`: reload the current page. */
  afterDelete: { href: string } | "refresh";
};

export function DeletePeriodNavigateButton({ afterDelete, ...props }: DeletePeriodNavigateButtonProps) {
  const router = useRouter();
  return (
    <DeletePeriodButton
      {...props}
      onDeleted={() => {
        if (afterDelete === "refresh") router.refresh();
        else router.replace(afterDelete.href);
      }}
    />
  );
}
