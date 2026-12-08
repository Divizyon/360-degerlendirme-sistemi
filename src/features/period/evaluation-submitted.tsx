import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/** Shown after the rater confirms and sends the evaluation form. */
export function EvaluationSubmitted() {
  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-start gap-4 py-6">
        <p
          role="status"
          className="flex items-center gap-2 text-base font-semibold text-emerald-700"
        >
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          <span>Değerlendirmen gönderildi.</span>
        </p>
        <Link
          href="/degerlendirmelerim"
          className={cn(buttonVariants(), "h-11 rounded-sm px-5 font-semibold")}
        >
          Değerlendirme görevlerime dön
        </Link>
      </CardContent>
    </Card>
  );
}
