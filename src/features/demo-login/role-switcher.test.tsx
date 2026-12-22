import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enabled: true,
  role: { status: "ok", role: "program_ekibi" } as { status: string; role?: string },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ demoLoginAction: vi.fn() }));
vi.mock("./config", () => ({ isDemoLoginEnabled: () => mocks.enabled }));
vi.mock("@/lib/auth/guard", () => ({ getCurrentRole: async () => mocks.role }));

import { AUTH_MESSAGES } from "@/lib/auth/roles";

import { RoleSwitcher } from "./role-switcher";
import { RoleSwitcherButtons } from "./role-switcher-buttons";
import {
  ROLE_SWITCHER_OPTIONS,
  ROLE_SWITCHER_TARGETS,
  runRoleSwitch,
  selectedSwitcherRole,
} from "./role-switcher-options";
import { demoLoginRoleSchema } from "./schemas";

beforeEach(() => {
  mocks.enabled = true;
  mocks.role = { status: "ok", role: "program_ekibi" };
});

describe("role switcher options (034)", () => {
  it("maps the three segments to demo roles and their pages", () => {
    expect(ROLE_SWITCHER_OPTIONS.map((option) => [option.label, option.role])).toEqual([
      ["Program ekibi", "program_ekibi"],
      ["Katılımcı", "katilimci"],
      ["Değerlendiren", "mentor"],
    ]);
    expect(ROLE_SWITCHER_TARGETS).toEqual({
      program_ekibi: "/genel-bakis",
      katilimci: "/degerlendirmelerim",
      mentor: "/degerlendirmelerim",
    });
    // Every segment is a role the existing demo action accepts.
    for (const option of ROLE_SWITCHER_OPTIONS) {
      expect(demoLoginRoleSchema.safeParse(option.role).success).toBe(true);
    }
  });

  it("selects the segment of the session's role, none for other roles", () => {
    expect(selectedSwitcherRole("mentor")).toBe("mentor");
    expect(selectedSwitcherRole("direktor")).toBeNull();
    expect(selectedSwitcherRole(null)).toBeNull();
  });
});

describe("runRoleSwitch (034)", () => {
  it("signs in with the segment's role through the demo action, then opens its page", async () => {
    const login = vi.fn(async () => ({ ok: true as const, data: { role: "mentor" as const } }));
    const navigate = vi.fn();
    expect(await runRoleSwitch("mentor", { login, navigate })).toBeNull();
    expect(login).toHaveBeenCalledWith("mentor");
    expect(navigate).toHaveBeenCalledWith("/degerlendirmelerim");
  });

  it("returns the action's message, or the generic one on a thrown error, and stays", async () => {
    const navigate = vi.fn();
    expect(
      await runRoleSwitch("katilimci", { login: async () => ({ ok: false, message: "Kapalı" }), navigate }),
    ).toBe("Kapalı");
    expect(
      await runRoleSwitch("katilimci", {
        login: async () => {
          throw new Error("network");
        },
        navigate,
      }),
    ).toBe(AUTH_MESSAGES.signInFailed);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("RoleSwitcher (034)", () => {
  it("renders three ≥44px segments with the session's role pressed", async () => {
    mocks.role = { status: "ok", role: "katilimci" };
    const html = renderToStaticMarkup(await RoleSwitcher());

    expect(html).toContain('role="group"');
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html.match(/min-h-11/g)).toHaveLength(3);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Katılımcı<\/button>/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Program ekibi<\/button>/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Değerlendiren<\/button>/);
    expect(html).not.toMatch(/#[0-9a-f]{6}/i);
  });

  it("renders nothing while demo sign-in is off", async () => {
    mocks.enabled = false;
    expect(await RoleSwitcher()).toBeNull();
  });

  it("presses no segment for a role without one", () => {
    const html = renderToStaticMarkup(<RoleSwitcherButtons currentRole={null} />);
    expect(html).not.toContain('aria-pressed="true"');
  });
});

describe("RoleSwitcher after a switch (mentor ↔ katılımcı lock)", () => {
  it("is keyed by the session's role, so a new role remounts the buttons unlocked", async () => {
    mocks.role = { status: "ok", role: "mentor" };
    const asMentor = await RoleSwitcher();
    mocks.role = { status: "ok", role: "katilimci" };
    const asParticipant = await RoleSwitcher();
    expect(asMentor?.key).toBeTruthy();
    expect(asParticipant?.key).toBeTruthy();
    // Same page for both roles, different key: React builds a new instance, so
    // the pending lock of the old one is gone.
    expect(asMentor?.key).not.toBe(asParticipant?.key);
    mocks.role = { status: "unauthenticated" };
    expect((await RoleSwitcher())?.key).toBe("none");
  });
});
