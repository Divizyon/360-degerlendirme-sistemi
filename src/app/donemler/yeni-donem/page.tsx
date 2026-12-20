import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import { getNewIterationAccess } from "@/features/iteration/data";
import { IterationForm } from "@/features/iteration/iteration-form";
import { ITERATION_LIST_PATH } from "@/features/iteration/paths";

export const metadata: Metadata = {
  title: "Yeni dönem",
};

export default function NewIterationPage() {
  return (
    <div className="w-full">
      {/* Session and permission are read per request, so with cacheComponents
          the content streams in behind Suspense. */}
      <Suspense
        fallback={
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        }
      >
        <NewIterationContent />
      </Suspense>
    </div>
  );
}

async function NewIterationContent() {
  const access = await getNewIterationAccess();
  if (!access.ok) {
    return (
      <Card className="mx-auto w-full max-w-3xl">
        <CardContent className="flex flex-col gap-3">
          <StatusMessage variant="error">{access.message}</StatusMessage>
          <Link href={ITERATION_LIST_PATH} className="w-fit text-sm font-medium underline">
            Dönemlere dön
          </Link>
        </CardContent>
      </Card>
    );
  }
  // The action checks session and permission again when the form is sent (and RLS after it).
  return <IterationForm />;
}
