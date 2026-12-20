import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { loadPersonDetail } from "@/features/participants/load-roster";
import { SAVED_PARAM } from "@/features/participants/paths";
import { PersonDetailView } from "@/features/participants/person-detail-view";
import { buildPersonDetail } from "@/features/participants/roster";
import { PERSON_EDIT_MESSAGES, personIdSchema } from "@/features/participants/schemas";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Kişi bilgileri",
};

const LOAD_ERROR = "Kişi bilgileri yüklenemedi. Lütfen sayfayı yenileyin.";

export default function PersonPage({ params, searchParams }: PageProps<"/katilimcilar/[userId]">) {
  return (
    // Session, address and database are read per request, so with
    // cacheComponents the content streams in behind Suspense.
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yükleniyor…
        </p>
      }
    >
      <PersonContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PersonContent({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Request time before the session: createClient reads the Supabase env first, which is not set at build.
  await connection();
  // Role before any data (program team; the list's "Tür" needs user_roles:read).
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return <StatusMessage variant="error">{auth.message}</StatusMessage>;

  const id = personIdSchema.safeParse((await params).userId);
  if (!id.success) notFound();

  let data;
  try {
    data = await loadPersonDetail(auth.supabase, id.data);
  } catch (error) {
    console.error("[PersonPage]", error);
    return <StatusMessage variant="error">{LOAD_ERROR}</StatusMessage>;
  }
  if (data === null) notFound();

  const query = await searchParams;
  const notice = query[SAVED_PARAM] === "1" ? PERSON_EDIT_MESSAGES.saved : null;

  return (
    <PersonDetailView
      detail={buildPersonDetail(data)}
      canEdit
      canDelete={data.person.id !== auth.user.id}
      notice={notice}
    />
  );
}
