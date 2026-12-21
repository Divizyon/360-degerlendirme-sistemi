import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { StatusMessage } from "@/components/ui/status-message";
import type { DirectorySearchParams } from "@/features/participants/directory";
import { getParticipantDirectoryData } from "@/features/participants/directory-data";
import { ParticipantDirectoryView } from "@/features/participants/directory-view";

export const metadata: Metadata = {
  title: "Katılımcılar",
};

type ParticipantsPageProps = {
  searchParams: Promise<DirectorySearchParams>;
};

export default function ParticipantsPage({ searchParams }: ParticipantsPageProps) {
  return (
    <div className="w-full">
      {/* Per-request session and database queries stream inside Suspense under cacheComponents. */}
      <Suspense
        fallback={
          <MessageCard>
            <p role="status" className="text-sm text-muted-foreground">
              Yükleniyor…
            </p>
          </MessageCard>
        }
      >
        <ParticipantsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ParticipantsContent({ searchParams }: ParticipantsPageProps) {
  const result = await getParticipantDirectoryData(await searchParams);

  if (!result.ok) {
    return (
      <MessageCard>
        <StatusMessage variant="error">{result.message}</StatusMessage>
      </MessageCard>
    );
  }

  return <ParticipantDirectoryView data={result.data} />;
}

function MessageCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent>{children}</CardContent>
    </Card>
  );
}
