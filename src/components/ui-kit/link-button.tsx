// Efe (23 Ara): "butonları düzenle". A link that takes you to another page or view looks like a button, not
// like underlined text: small outline button, 44px touch area. Links inside a sentence stay text; the way
// back is BackLink, and a whole clickable row is RowLink. Rule: docs/design/design-rules.md §5 (Buton).
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";

/** A small button keeps its height but can be tapped on 44px (design-rules §5). */
export const HIT_AREA = "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2";

type LinkButtonProps = Omit<React.ComponentProps<typeof Link>, "className"> & {
  className?: string;
  /** Arrow after the text: goes on to another page. */
  arrow?: boolean;
};

export function LinkButton({ arrow = false, className, children, ...props }: LinkButtonProps) {
  return (
    <Link {...props} data-slot="link-button" className={cn(buttonVariants({ variant: "outline", size: "sm" }), HIT_AREA, "w-fit", className)}>
      {children}
      {arrow && <ArrowRight aria-hidden="true" />}
    </Link>
  );
}
