"use client";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type PrintButtonProps = {
  label?: string;
  title?: string;
  className?: string;
};

/** Tarayıcı yazdırma penceresini açar (PDF olarak kaydet, plan §1.7 / karar #83 S9). */
export function PrintButton({
  label = "PDF",
  title = "Yazdır veya PDF olarak kaydet",
  className,
}: PrintButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      title={title}
      data-print-hidden=""
      className={cn("print:hidden", className)}
      onClick={() => window.print()}
    >
      <Download aria-hidden="true" /> {label}
    </Button>
  );
}
