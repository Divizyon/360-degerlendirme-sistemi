import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ enabled: true }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ demoLoginAction: vi.fn() }));
vi.mock("./config", () => ({ isDemoLoginEnabled: () => mocks.enabled }));

import { DemoLoginButtons } from "./demo-login-buttons";
import { DemoLoginSection } from "./demo-login-section";

beforeEach(() => {
  mocks.enabled = true;
});

describe("DemoLoginSection", () => {
  it("sends nothing to the browser when the demo sign-in is off", () => {
    mocks.enabled = false;
    expect(renderToStaticMarkup(<DemoLoginSection />)).toBe("");
  });

  it("shows only the corner button until it is opened", () => {
    const html = renderToStaticMarkup(<DemoLoginSection />);
    expect(html).toContain("fixed right-[78px] bottom-6");
    expect(html).toContain("Demo");
    expect(html).not.toContain("Program ekibi");
  });
});

describe("DemoLoginButtons", () => {
  it("lists the four demo roles", () => {
    const html = renderToStaticMarkup(<DemoLoginButtons />);
    const labels = [...html.matchAll(/<span class="flex-1">([^<]+)</g)].map((match) => match[1]);
    expect(labels).toEqual(["Program ekibi", "Direktör", "Mentor", "Katılımcı"]);
  });
});
