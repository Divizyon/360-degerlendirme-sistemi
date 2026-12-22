import { describe, expect, it, vi } from "vitest";

import {
  formatFullName,
  loadProfile,
  PROFILE_MESSAGES,
  type ProfileDeps,
} from "./load-profile";

function makeDeps(overrides: Partial<ProfileDeps> = {}): ProfileDeps {
  return {
    authorize: vi.fn(async () => ({
      ok: true as const,
      data: { userId: "u-1", role: "katilimci" as const },
    })),
    getUser: vi.fn(async () => ({
      name: "Ada",
      surname: "Yılmaz",
      email: "ada@divizyon.org",
      isActive: true,
    })),
    getTeamId: vi.fn(async () => 10),
    getTeamName: vi.fn(async () => "Squad Alfa"),
    hasPeerReviewAccess: vi.fn(async () => false),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("formatFullName", () => {
  it("joins trimmed name and surname and returns null when empty", () => {
    expect(formatFullName("Ada", "Yılmaz")).toBe("Ada Yılmaz");
    expect(formatFullName("  Ada ", null)).toBe("Ada");
    expect(formatFullName(null, "  ")).toBeNull();
    expect(formatFullName(undefined, undefined)).toBeNull();
  });
});

describe("loadProfile", () => {
  it("returns authorization error without reading profile tables", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({ ok: false as const, message: "Oturum açmanız gerekiyor." })),
    });

    const result = await loadProfile(deps);

    expect(result).toEqual({ ok: false, message: "Oturum açmanız gerekiyor." });
    expect(deps.getUser).not.toHaveBeenCalled();
    expect(deps.getTeamId).not.toHaveBeenCalled();
    expect(deps.hasPeerReviewAccess).not.toHaveBeenCalled();
  });

  it("loads identity, role and team for a participant without checking peer review access", async () => {
    const deps = makeDeps();

    const result = await loadProfile(deps);

    expect(result).toEqual({
      ok: true,
      data: {
        fullName: "Ada Yılmaz",
        email: "ada@divizyon.org",
        isActive: true,
        role: "katilimci",
        roleLabel: "Katılımcı",
        roleDescription:
          "Atanan 360° değerlendirmeleri doldurur ve yayımlanan kendi sonuçlarını görüntüler.",
        teamName: "Squad Alfa",
        hasPeerReviewAccess: null,
      },
    });
    expect(deps.hasPeerReviewAccess).not.toHaveBeenCalled();
  });

  it("checks peer review access only for program_ekibi", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({
        ok: true as const,
        data: { userId: "u-2", role: "program_ekibi" as const },
      })),
      getTeamId: vi.fn(async () => null),
      hasPeerReviewAccess: vi.fn(async () => true),
    });

    const result = await loadProfile(deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.roleLabel).toBe("Program ekibi");
      expect(result.data.teamName).toBeNull();
      expect(result.data.hasPeerReviewAccess).toBe(true);
    }
    expect(deps.getTeamName).not.toHaveBeenCalled();
  });

  it("returns an error when reading ortak.users fails", async () => {
    const deps = makeDeps({
      getUser: vi.fn(async () => {
        throw new Error("db down");
      }),
    });

    const result = await loadProfile(deps);

    expect(result).toEqual({ ok: false, message: PROFILE_MESSAGES.loadFailed });
    expect(deps.logError).toHaveBeenCalledTimes(1);
  });

  it("keeps identity visible if optional team or peer-review lookups fail", async () => {
    const deps = makeDeps({
      authorize: vi.fn(async () => ({
        ok: true as const,
        data: { userId: "u-3", role: "program_ekibi" as const },
      })),
      getTeamId: vi.fn(async () => {
        throw new Error("profiles denied");
      }),
      hasPeerReviewAccess: vi.fn(async () => {
        throw new Error("rpc failed");
      }),
    });

    const result = await loadProfile(deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.fullName).toBe("Ada Yılmaz");
      expect(result.data.teamName).toBeNull();
      expect(result.data.hasPeerReviewAccess).toBeNull();
    }
    expect(deps.logError).toHaveBeenCalledTimes(2);
  });
});
