import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { COMPETENCIES_PATH } from "@/features/competencies/paths";

/** Loading or error card of the competency sub-pages. */
export function CompetencyMessageCard({ message, loading = false }: { message?: string; loading?: boolean }) {
  return (
    <Card className="mx-auto w-full max-w-3xl">
      <CardContent className="flex flex-col items-start gap-2">
        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        ) : (
          <>
            <StatusMessage variant="error">{message}</StatusMessage>
            <Link href={COMPETENCIES_PATH} className={buttonVariants({ variant: "link" })}>
              Yetkinliklere dön
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}
