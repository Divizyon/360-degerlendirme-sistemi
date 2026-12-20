import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { PageHeader } from "@/components/ui-kit/page-header";
import { loadRoster } from "@/features/participants/load-roster";
import { PARTICIPANTS_TITLE, ParticipantsView } from "@/features/participants/participants-view";
import { DELETED_PARAM } from "@/features/participants/paths";
import { parseRosterFilters, type SearchParams } from "@/features/participants/roster";
import { PERSON_EDIT_MESSAGES } from "@/features/participants/schemas";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: PARTICIPANTS_TITLE,
};

const LOAD_ERROR = "Katılımcılar yüklenemedi. Lütfen sayfayı yenileyin.";

export default function ParticipantsPage({ searchParams }: PageProps<"/katilimcilar">) {
  return (
    // Session, address bar and database are read per request, so with
    // cacheComponents the content streams in behind Suspense.
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <PageHeader title={PARTICIPANTS_TITLE} />
          <p role="status" className="text-sm text-muted-foreground">
            Yükleniyor…
          </p>
        </div>
      }
    >
      <ParticipantsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ParticipantsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Request time before the session: createClient reads the Supabase env first, which is not set at build.
  await connection();
  // Hiding the menu item is not access control; the page checks the role before any data.
  // Program team only: other people's 360 roles (the "Tür" column) are readable
  // under RLS only with 'user_roles:read', which directors do not have.
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return <ErrorBlock message={auth.message} />;

  const params = await searchParams;
  const filters = parseRosterFilters(params);
  const notice = params[DELETED_PARAM] === "1" ? PERSON_EDIT_MESSAGES.deleted : null;

  let data;
  try {
    data = await loadRoster(auth.supabase);
  } catch (error) {
    console.error("[ParticipantsPage]", error);
    return <ErrorBlock message={LOAD_ERROR} />;
  }

  return <ParticipantsView data={data} filters={filters} canAdd notice={notice} />;
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={PARTICIPANTS_TITLE} />
      <StatusMessage variant="error">{message}</StatusMessage>
    </div>
  );
}
