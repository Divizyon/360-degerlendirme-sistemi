// Efe (23 Ara): every "back" link ("← Değerlendirme dönemleri", "← Sonuçlara dön" …) is one shared
// component that looks like a small outline button ("geri tuşu buton olsun"). It stays a real link
// (next/link), so Tab/Enter and ctrl-click work; the button hover from globals.css (lift + amber
// edge, keyed on the button classes) applies on its own. The arrow slides 2px left on hover/focus,
// not with reduced motion. No hooks: renders on the server and in client components alike.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";

type BackLinkProps = Omit<React.ComponentProps<typeof Link>, "className" | "children"> & {
  children: React.ReactNode;
  className?: string;
};

export function BackLink({ children, className, ...props }: BackLinkProps) {
  return (
    <Link
      {...props}
      data-slot="back-link"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "group/back w-fit gap-1.5", className)}
    >
      <ArrowLeft
        aria-hidden="true"
        className="size-4 transition-[translate] duration-150 motion-safe:group-hover/back:-translate-x-0.5 motion-safe:group-focus-visible/back:-translate-x-0.5"
      />
      {children}
    </Link>
  );
}
