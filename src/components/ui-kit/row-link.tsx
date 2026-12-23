// Efe (23 Ara): "oku kaldır, üstüne basınca girsin; her yere bu mantıkla yap". In every clickable
// row or card the whole row is ONE real link (stretched link: its ::after covers the row), with no
// trailing arrow / chevron or "Görüntüle" / "Detay" button. Tab/Enter, ctrl-click and the accessible
// name work as for any link. Real actions inside the row (Hatırlat, Sil, Düzenle …) sit above the
// link with ROW_ACTION. Patterns of 272a00e (Genel bakış ekipler) and e32304b (Dönemler zaman çizelgesi).
import Link from "next/link";
import type * as React from "react";
import { cn } from "cn";

/** On the row / card that the link covers: the positioning box, pointer and a hover tint. */
export const ROW_LINK_ROW = "relative cursor-pointer";

/** On a real action inside the row (button, other link): above the stretched link. */
export const ROW_ACTION = "relative z-10";

/** The stretch itself, also for a <button> that opens something in place (e.g. a drawer). */
export const ROW_STRETCH =
  "outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-[inherit] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--accent-default)]";

type RowLinkProps = Omit<React.ComponentProps<typeof Link>, "className"> & {
  className?: string;
  children?: React.ReactNode;
};

/**
 * The row's link. Put the row's visible name inside (or nothing, then give `aria-label`);
 * the row (or a parent) carries ROW_LINK_ROW.
 */
export function RowLink({ className, children, ...props }: RowLinkProps) {
  return (
    <Link {...props} data-slot="row-link" className={cn(ROW_STRETCH, className)}>
      {children}
    </Link>
  );
}
