import { describe, expect, it, vi } from "vitest";

import {
  DEFAULT_SIDEBAR_MODE,
  readSidebarMode,
  resolveSidebarMode,
  SIDEBAR_INIT_SCRIPT,
  SIDEBAR_MODE_KEY,
  SIDEBAR_MODES,
  SIDEBAR_PREFERENCE_EVENT,
  sidebarCloseScript,
  writeSidebarMode,
} from "./sidebar-preference";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("sidebar mode (Efe rev48; 22-23 Ara: three modes, pinned by default)", () => {
  it("has the pinned, hover and button modes; pinned is the default", () => {
    expect(SIDEBAR_MODES).toEqual(["pinned", "hover", "button"]);
    expect(DEFAULT_SIDEBAR_MODE).toBe("pinned");
  });

  it("keeps a saved choice; anything else falls to the default", () => {
    expect(resolveSidebarMode("button")).toBe("button");
    expect(resolveSidebarMode("pinned")).toBe("pinned");
    expect(resolveSidebarMode("hover")).toBe("hover");
    expect(resolveSidebarMode("sabit")).toBe("pinned");
    expect(resolveSidebarMode(null)).toBe("pinned");
  });

  it("reads a saved hover choice; the older rev22 switch alone and broken storage are pinned", () => {
    expect(readSidebarMode(memoryStorage({ [SIDEBAR_MODE_KEY]: "hover", "divizyon.sidebar.autoOpen": "true" }))).toBe("hover");
    expect(readSidebarMode(memoryStorage({ "divizyon.sidebar.autoOpen": "true" }))).toBe("pinned");
    expect(readSidebarMode(memoryStorage({ [SIDEBAR_MODE_KEY]: "button" }))).toBe("button");
    expect(readSidebarMode(memoryStorage())).toBe("pinned");
    expect(readSidebarMode(null)).toBe("pinned");
    expect(
      readSidebarMode({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe("pinned");
  });

  it("saves the mode and announces it in this tab; a failed save does not throw", () => {
    const storage = memoryStorage();
    const target = { dispatchEvent: vi.fn(() => true) };
    expect(writeSidebarMode("button", storage, target)).toBe(true);
    expect(storage.getItem(SIDEBAR_MODE_KEY)).toBe("button");
    expect(readSidebarMode(storage)).toBe("button");
    expect(target.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: SIDEBAR_PREFERENCE_EVENT }));
    writeSidebarMode("pinned", storage, target);
    expect(readSidebarMode(storage)).toBe("pinned");

    const broken = {
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(writeSidebarMode("button", broken, null)).toBe(false);
  });

  it("the pre-paint scripts narrow the content and close the menu only for the button and hover modes", () => {
    expect(SIDEBAR_INIT_SCRIPT).toContain(SIDEBAR_MODE_KEY);
    expect(SIDEBAR_INIT_SCRIPT).toContain('m==="button"||m==="hover"');
    expect(SIDEBAR_INIT_SCRIPT).toContain('"--sidebar-rail-width","72px"');
    const close = sidebarCloseScript("desktop-sidebar");
    expect(close).toContain('getElementById("desktop-sidebar")');
    expect(close).toContain('m==="button"||m==="hover"');
    expect(close).toContain('setAttribute("data-expanded","false")');
    expect(close).toContain('setAttribute("data-pinned","false")');
  });

  it("the scripts run: button and hover narrow and close; nothing saved or pinned changes nothing", () => {
    for (const [saved, closed] of [["button", true], ["hover", true], ["pinned", false], [null, false]] as const) {
      const attrs: Record<string, string> = { "data-expanded": "true", "data-pinned": "true" };
      const props: Record<string, string> = {};
      const localStorage = memoryStorage(saved ? { [SIDEBAR_MODE_KEY]: saved } : {});
      const document = {
        documentElement: { style: { setProperty: (k: string, v: string) => void (props[k] = v) } },
        getElementById: () => ({ setAttribute: (k: string, v: string) => void (attrs[k] = v) }),
      };
      new Function("localStorage", "document", SIDEBAR_INIT_SCRIPT)(localStorage, document);
      new Function("localStorage", "document", sidebarCloseScript("desktop-sidebar"))(localStorage, document);
      expect(attrs["data-expanded"]).toBe(closed ? "false" : "true");
      expect(attrs["data-auto-open"]).toBe(closed ? String(saved === "hover") : undefined);
      expect(props["--sidebar-rail-width"]).toBe(closed ? "72px" : undefined);
    }
  });
});
