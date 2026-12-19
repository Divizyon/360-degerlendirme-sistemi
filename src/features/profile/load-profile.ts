// Profilim ekranı için saf veri birleştirici (plan §1.1, karar #83 S2).
// Veritabanına doğrudan bağlanmaz; bağımlılıklar data.ts'den enjekte edilir.
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/lib/auth/roles";

export const PROFILE_MESSAGES = {
  loadFailed: "Profil bilgileri yüklenemedi. Lütfen tekrar deneyin.",
} as const;

export const PROFILE_ROLE_LABELS: Record<Role, string> = {
  katilimci: "Katılımcı",
  mentor: "Mentor",
  program_ekibi: "Program ekibi",
  direktor: "Direktör",
};

export const PROFILE_ROLE_DESCRIPTIONS: Record<Role, string> = {
  katilimci: "Atanan 360° değerlendirmeleri doldurur ve yayımlanan kendi sonuçlarını görüntüler.",
  mentor: "Değerlendirmelerini doldurur, kendi sonuçlarını ve mentorluk yaptığı ekibin özetini görür.",
  program_ekibi: "Dönemleri, soruları, aktarımları ve yayımlanan ekip sonuçlarını yönetir.",
  direktor: "Program geneli ve ekip bazlı toplu ortalamaları görüntüler.",
};

export type ProfileUserRow = {
  name: string | null;
  surname: string | null;
  email: string | null;
  isActive: boolean | null;
};

export type ProfilePageData = {
  fullName: string | null;
  email: string | null;
  isActive: boolean | null;
  role: Role;
  roleLabel: string;
  roleDescription: string;
  teamName: string | null;
  /** Yalnızca program ekibi için okunur; diğer rollerde null. */
  hasPeerReviewAccess: boolean | null;
};

export type ProfileDeps = {
  authorize: () => Promise<ActionResult<{ userId: string; role: Role }>>;
  getUser: (userId: string) => Promise<ProfileUserRow | null>;
  getTeamId: (userId: string) => Promise<number | null>;
  getTeamName: (teamId: number) => Promise<string | null>;
  hasPeerReviewAccess: () => Promise<boolean>;
  logError: (error: unknown) => void;
};

/** Ad ve soyadı tek satırda birleştirir; ikisi de boşsa null döner. */
export function formatFullName(name: string | null | undefined, surname: string | null | undefined): string | null {
  const joined = `${name ?? ""} ${surname ?? ""}`.trim();
  return joined || null;
}

export async function loadProfile(deps: ProfileDeps): Promise<ActionResult<ProfilePageData>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;

  const { userId, role } = auth.data;

  let user: ProfileUserRow | null;
  try {
    user = await deps.getUser(userId);
  } catch (error) {
    deps.logError(error);
    return { ok: false, message: PROFILE_MESSAGES.loadFailed };
  }

  const teamName = await readTeamName(deps, userId);
  const hasPeerReviewAccess = role === "program_ekibi" ? await readPeerReviewAccess(deps) : null;

  return {
    ok: true,
    data: {
      fullName: formatFullName(user?.name, user?.surname),
      email: user?.email?.trim() || null,
      isActive: user?.isActive ?? null,
      role,
      roleLabel: PROFILE_ROLE_LABELS[role],
      roleDescription: PROFILE_ROLE_DESCRIPTIONS[role],
      teamName,
      hasPeerReviewAccess,
    },
  };
}

async function readTeamName(deps: ProfileDeps, userId: string): Promise<string | null> {
  try {
    const teamId = await deps.getTeamId(userId);
    if (teamId === null) return null;
    const name = await deps.getTeamName(teamId);
    return name?.trim() || null;
  } catch (error) {
    deps.logError(error);
    return null;
  }
}

async function readPeerReviewAccess(deps: ProfileDeps): Promise<boolean | null> {
  try {
    return await deps.hasPeerReviewAccess();
  } catch (error) {
    deps.logError(error);
    return null;
  }
}
