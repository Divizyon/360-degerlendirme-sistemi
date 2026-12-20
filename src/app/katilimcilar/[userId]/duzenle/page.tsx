import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { StatusMessage } from "@/components/ui/status-message";
import { EditPersonForm } from "@/features/participants/edit-person-form";
import { loadPersonDetail, loadSquads } from "@/features/participants/load-roster";
import { personHref } from "@/features/participants/paths";
import { buildPersonDetail, currentMainSquadId, mainSquads } from "@/features/participants/roster";
import { personIdSchema } from "@/features/participants/schemas";
import { requireRole } from "@/lib/auth/guard";

export const metadata: Metadata = {
  title: "Kişiyi düzenle",
};

const LOAD_ERROR = "Kişi bilgileri yüklenemedi. Lütfen sayfayı yenileyin.";

export default function EditPersonPage({ params }: PageProps<"/katilimcilar/[userId]/duzenle">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="text-sm text-muted-foreground">
          Yükleniyor…
        </p>
      }
    >
      <EditPersonContent params={params} />
    </Suspense>
  );
}

async function EditPersonContent({ params }: { params: Promise<{ userId: string }> }) {
  // Request time before the session: createClient reads the Supabase env first, which is not set at build.
  await connection();
  // The action checks session and role again when the form is sent.
  const auth = await requireRole(["program_ekibi"]);
  if (!auth.ok) return <StatusMessage variant="error">{auth.message}</StatusMessage>;

  const id = personIdSchema.safeParse((await params).userId);
  if (!id.success) notFound();

  let data;
  let squads;
  try {
    [data, squads] = await Promise.all([loadPersonDetail(auth.supabase, id.data), loadSquads(auth.supabase)]);
  } catch (error) {
    console.error("[EditPersonPage]", error);
    return (
      <div className="flex flex-col gap-3">
        <StatusMessage variant="error">{LOAD_ERROR}</StatusMessage>
        <Link href={personHref(id.data)} className="w-fit text-sm font-medium underline">
          Kişiye dön
        </Link>
      </div>
    );
  }
  if (data === null) notFound();

  const detail = buildPersonDetail(data);
  const squadId = currentMainSquadId(data.memberships);
  return (
    <EditPersonForm
      userId={data.person.id}
      isParticipant={detail.kind === "katilimci"}
      squads={mainSquads(squads)}
      initial={{
        name: data.person.name,
        surname: data.person.surname,
        email: data.person.email,
        squadId: squadId === null ? "" : String(squadId),
        squadRole: data.person.squadRole ?? "",
      }}
    />
  );
}
