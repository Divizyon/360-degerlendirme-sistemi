import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkPermission = vi.fn();

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth/guard", () => ({ checkPermission: (...args: unknown[]) => checkPermission(...args) }));

const { ProgramLevelNavLink } = await import("./program-level-nav-link");

describe("ProgramLevelNavLink", () => {
  beforeEach(() => checkPermission.mockReset());

  it("is a secondary (outline) button named Program seviyesi belirleme, to the same page", async () => {
    checkPermission.mockResolvedValue(true);
    const html = renderToStaticMarkup((await ProgramLevelNavLink())!);
    expect(html).toContain('href="/program-seviyesi"');
    expect(html).toContain(">Program seviyesi belirleme<");
    expect(html).toContain("border-[var(--border-card)]");
    expect(html).not.toContain("hover:underline");
    expect(checkPermission).toHaveBeenCalledWith("iteration_levels", "update");
  });

  it("keeps the selected sprint and tab in the link when given (for the back link)", async () => {
    checkPermission.mockResolvedValue(true);
    const html = renderToStaticMarkup((await ProgramLevelNavLink({ href: "/program-seviyesi?iterasyon=97&sprint=124" }))!);
    expect(html).toContain('href="/program-seviyesi?iterasyon=97&amp;sprint=124"');
  });

  it("renders nothing without the update permission (directorate only reads)", async () => {
    checkPermission.mockResolvedValue(false);
    expect(await ProgramLevelNavLink()).toBeNull();
  });
});
