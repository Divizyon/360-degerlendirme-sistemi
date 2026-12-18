// Akran kayıtlarını görme yetkisi olmayan program ekibi üyesine "yetki verebilecek kişiler" (CU-z8r3fedk9n).
// Saf kural: Supabase bağlantısı data.ts'dedir.
//
// Yetkiyi her aktif program ekibi üyesi verebilir, kimse kendine veremez (PO kararı, 13 Aralık;
// deg360.grant_peer_review ve peer_review_grants:create izni yalnız program_ekibi rolünde).
import { activeProgramTeamIds, type ProgramTeamRoleRow } from "@/features/peer-review-grants/load-peer-review-grants";

export type GrantorUserRow = { id: string; name: string | null; surname: string | null; email: string | null };

export type Grantor = { userId: string; fullName: string; email: string | null };

const collator = new Intl.Collator("tr", { sensitivity: "base" });

function fullName(user: GrantorUserRow): string {
  return [user.name, user.surname].map((part) => part?.trim()).filter(Boolean).join(" ");
}

/** Aktif program ekibi üyeleri, görüntüleyen hariç; adı ya da e-postası olmayan kişi listelenmez. */
export function buildGrantors(input: {
  roleRows: readonly ProgramTeamRoleRow[];
  users: readonly GrantorUserRow[];
  viewerId: string;
  now: Date;
}): Grantor[] {
  const ids = activeProgramTeamIds(input.roleRows, input.now);
  ids.delete(input.viewerId);
  return input.users
    .filter((user) => ids.has(user.id))
    .map((user) => ({ userId: user.id, fullName: fullName(user) || (user.email ?? ""), email: user.email }))
    .filter((grantor) => grantor.fullName !== "")
    .sort((a, b) => collator.compare(a.fullName, b.fullName));
}

/** Yetki isteği için e-posta bağlantısı; e-postası olan kimse yoksa null. */
export function grantRequestMailto(grantors: readonly Grantor[]): string | null {
  const emails = grantors.map((grantor) => grantor.email).filter((email): email is string => Boolean(email));
  if (emails.length === 0) return null;
  const subject = encodeURIComponent("Akran inceleme yetkisi isteği");
  const body = encodeURIComponent(
    "Merhaba,\n\nAkran değerlendirme kayıtlarını inceleyebilmem için Akran inceleme yetkisi sayfasından bana yetki verebilir misiniz?\n\nTeşekkürler.",
  );
  return `mailto:${emails.join(",")}?subject=${subject}&body=${body}`;
}
