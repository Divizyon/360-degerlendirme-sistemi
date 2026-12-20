import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { AddParticipantForm } from "@/features/participants/add-participant-form";
import { loadSquads } from "@/features/participants/load-roster";
import { PARTICIPANTS_PATH, todayInIstanbul } from "@/features/participants/paths";
import { mainSquads } from "@/features/participants/roster";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Kişi ekle",
};

const LOAD_ERROR = "Squad'lar yüklenemedi. Lütfen sayfayı yenileyin.";

export default function NewParticipantPage() {
  return (
    // Session and database are read per request, so with cacheComponents the
    // content streams in behind Suspense.
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yükleniyor…
        </p>
      }
    >
      <NewParticipantContent />
    </Suspense>
  );
}

async function NewParticipantContent() {
  // Request time before the session: createClient reads the Supabase env first, which is not set at build.
  await connection();
  // The action checks session and role again when the form is sent.
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return <ErrorBlock message={auth.message} />;

  let squads;
  try {
    squads = mainSquads(await loadSquads(auth.supabase));
  } catch (error) {
    console.error("[NewParticipantPage]", error);
    return <ErrorBlock message={LOAD_ERROR} />;
  }
  // Read after the request data above, so it is request time, not build time.
  return <AddParticipantForm squads={squads} today={todayInIstanbul(new Date())} />;
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-3">
      <StatusMessage variant="error">{message}</StatusMessage>
      <Link href={PARTICIPANTS_PATH} className="w-fit text-sm font-medium underline">
        Katılımcılara dön
      </Link>
    </div>
  );
}
