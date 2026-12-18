// Dönem kapsamı sayfasının verisini hazırlar (CU-z8r3federh).
// Saf kurallar: Supabase bağlantısı data.ts'dedir.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { derivePeriodDisplayStatus, type PeriodDisplayStatus } from "@/lib/status-labels";

import type { AuthorizeScopeResult } from "./manage-scope";
import { getScopeAvailability, PERIOD_SCOPE_MESSAGES, type ScopeAvailability } from "./rules";

export type ScopeMemberRow = {
  participantId: string;
  fullName: string;
  teamName: string;
  addedAt: string;
};

export type ScopeCandidate = {
  participantId: string;
  fullName: string;
  teamName: string;
  /** Daha önce kapsamdan çıkarılmış; yeniden eklenirse eski kapsam satırı ve teknik puanı geri gelir. */
  previouslyRemoved: boolean;
};

export type PeriodScopePageData = {
  period: { id: string; title: string; displayStatus: PeriodDisplayStatus };
  availability: ScopeAvailability;
  /** Yalnızca kapsamdakiler (removed_at boş). */
  members: ScopeMemberRow[];
  /** Eklenebilecek etkin kullanıcılar; yalnızca kapsam düzenlenebilirse ve ekleme izni varsa dolu. */
  candidates: ScopeCandidate[];
  canAdd: boolean;
  canRemove: boolean;
};

export interface LoadPeriodScopeDeps {
  /** period_participants:read. */
  authorize(periodId: unknown): Promise<AuthorizeScopeResult>;
  /** Yalnızca neyin gösterileceğine karar verir; yetki kapısı değildir (yazma işleri kendi izinlerini kontrol eder). */
  canAdd(): Promise<boolean>;
  canRemove(): Promise<boolean>;
  getPeriod(periodId: string): Promise<unknown>;
  /** Çıkarılmış satırlar dahil. */
  listScopeRows(periodId: string): Promise<unknown>;
  /** Kapsamdaki kişilerin adları (rolleri ne olursa olsun). */
  listUsers(ids: string[]): Promise<unknown>;
  /**
   * `degerlendirme` uygulamasında `katilimci` rolü olan satırlar ve kişileri. Aday listesi yalnızca buradan kurulur:
   * mentor, program ekibi ve direktör aday olmaz (AGENTS.md: her kişinin tek rolü vardır).
   */
  listParticipantRoleRows(): Promise<unknown>;
  now?(): Date;
  /** Güncel ekip üyelikleri (left_on boş). */
  listCurrentMemberships(): Promise<unknown>;
  listTeams(): Promise<unknown>;
  listSprints(): Promise<unknown>;
  logError?(error: unknown): void;
}

const MISSING_NAME = "—";

const periodIdSchema = z.guid();

const periodSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  source: z.string(),
  sprint_id: z.number().nullable(),
  team_id: z.number().nullable(),
  status: z.enum(["draft", "active", "closed"]),
  result_status: z.enum(["pending", "approved", "published"]),
});

const scopeRowsSchema = z.array(
  z.object({ participant_id: z.string(), added_at: z.string(), removed_at: z.string().nullable() }),
);

const userRowsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string().nullable(),
    surname: z.string().nullable(),
    is_active: z.boolean(),
  }),
);

const participantRoleRowsSchema = z.array(
  z.object({
    userId: z.string(),
    expiresAt: z.string().nullable(),
    name: z.string().nullable(),
    surname: z.string().nullable(),
    isActive: z.boolean(),
  }),
);

const membershipRowsSchema = z.array(z.object({ user_id: z.string(), squad_id: z.number() }));
const nameRowsSchema = z.array(z.object({ id: z.number(), name: z.string() }));

const collator = new Intl.Collator("tr-TR", { sensitivity: "base" });

function fullName(row: { name: string | null; surname: string | null }): string {
  const value = [row.name, row.surname].filter((part) => part && part.trim()).join(" ").trim();
  return value || MISSING_NAME;
}

/**
 * Katılımcı rolü olan, rolü süresi dolmamış, hesabı açık ve kapsamda olmayan kişiler.
 * Ekranda aday seçmek yetki değildir: aynı kural veritabanında da uygulanmalıdır (divizyon-veri).
 */
function toCandidates(
  rows: z.infer<typeof participantRoleRowsSchema>,
  context: {
    inScopeIds: ReadonlySet<string>;
    removedIds: ReadonlySet<string>;
    now: Date;
    teamOf: (userId: string) => string;
  },
): ScopeCandidate[] {
  const byUser = new Map<string, ScopeCandidate>();
  for (const row of rows) {
    if (!row.isActive || context.inScopeIds.has(row.userId)) continue;
    if (row.expiresAt !== null && new Date(row.expiresAt) <= context.now) continue;
    byUser.set(row.userId, {
      participantId: row.userId,
      fullName: fullName(row),
      teamName: context.teamOf(row.userId),
      previouslyRemoved: context.removedIds.has(row.userId),
    });
  }
  return [...byUser.values()].sort((a, b) => collator.compare(a.fullName, b.fullName));
}

export async function loadPeriodScope(
  periodId: unknown,
  deps: LoadPeriodScopeDeps,
): Promise<ActionResult<PeriodScopePageData>> {
  try {
    const auth = await deps.authorize(periodId);
    if (!auth.ok) return auth;

    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: PERIOD_SCOPE_MESSAGES.periodNotFound };

    const periodRow = await deps.getPeriod(id.data);
    if (periodRow === null) return { ok: false, message: PERIOD_SCOPE_MESSAGES.periodNotFound };
    const period = periodSchema.parse(periodRow);

    const availability = getScopeAvailability({
      source: period.source,
      teamId: period.team_id,
      status: period.status,
    });
    const displayStatus = derivePeriodDisplayStatus(period.status, period.result_status);

    const [canAdd, canRemove, teamsRaw, sprintsRaw] = await Promise.all([
      deps.canAdd(),
      deps.canRemove(),
      deps.listTeams(),
      deps.listSprints(),
    ]);
    const teamById = new Map(nameRowsSchema.parse(teamsRaw).map((team) => [team.id, team.name]));
    const sprintName = period.sprint_id !== null ? nameRowsSchema.parse(sprintsRaw).find((s) => s.id === period.sprint_id)?.name : undefined;
    const teamName = period.team_id !== null ? teamById.get(period.team_id) : undefined;
    const title =
      period.title?.trim() ||
      [sprintName, teamName].filter(Boolean).join(" – ") ||
      "Değerlendirme dönemi";

    const base = { id: period.id, title, displayStatus };

    // Kapsamı olmayan dönem türünde liste de aday da yoktur.
    if (availability.kind === "unsupported") {
      return {
        ok: true,
        data: { period: base, availability, members: [], candidates: [], canAdd, canRemove },
      };
    }

    const scopeRows = scopeRowsSchema.parse(await deps.listScopeRows(period.id));
    const inScope = scopeRows.filter((row) => row.removed_at === null);
    const removedIds = new Set(scopeRows.filter((row) => row.removed_at !== null).map((row) => row.participant_id));
    const inScopeIds = new Set(inScope.map((row) => row.participant_id));

    // Aday listesi yalnızca eklenebiliyorsa okunur: gerekmedikçe katılımcıların adı sayfaya taşınmaz.
    const needCandidates = availability.kind === "editable" && canAdd;
    const users = userRowsSchema.parse(await deps.listUsers([...inScopeIds]));
    const userById = new Map(users.map((user) => [user.id, user]));

    const teamsByUser = new Map<string, string[]>();
    for (const membership of membershipRowsSchema.parse(await deps.listCurrentMemberships())) {
      const name = teamById.get(membership.squad_id);
      if (!name) continue;
      const list = teamsByUser.get(membership.user_id) ?? [];
      if (!list.includes(name)) list.push(name);
      teamsByUser.set(membership.user_id, list);
    }
    const teamOf = (userId: string) => teamsByUser.get(userId)?.join(", ") ?? MISSING_NAME;
    const nameOf = (userId: string) => {
      const user = userById.get(userId);
      return user ? fullName(user) : MISSING_NAME;
    };

    const members = inScope
      .map((row): ScopeMemberRow => ({
        participantId: row.participant_id,
        fullName: nameOf(row.participant_id),
        teamName: teamOf(row.participant_id),
        addedAt: row.added_at,
      }))
      .sort((a, b) => collator.compare(a.fullName, b.fullName));

    const candidates = needCandidates
      ? toCandidates(
          participantRoleRowsSchema.parse(await deps.listParticipantRoleRows()),
          { inScopeIds, removedIds, now: deps.now?.() ?? new Date(), teamOf },
        )
      : [];

    return { ok: true, data: { period: base, availability, members, candidates, canAdd, canRemove } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: PERIOD_SCOPE_MESSAGES.loadFailed };
  }
}
