import Link from "next/link";
import { cn } from "cn";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";

/** Shown after the rater confirms and sends the evaluation form. */
export function EvaluationSubmitted() {
  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-start gap-4 py-6">
        <StatusMessage variant="success" className="text-base font-semibold">
          Değerlendirmen gönderildi.
        </StatusMessage>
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
