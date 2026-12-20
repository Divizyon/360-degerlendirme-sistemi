import { describe, expect, it, vi } from "vitest";

import {
  DEFAULT_SIDEBAR_MODE,
  readSidebarAutoOpen,
  readSidebarMode,
  resolveSidebarMode,
  SIDEBAR_AUTO_OPEN_KEY,
  SIDEBAR_INIT_SCRIPT,
  SIDEBAR_MODE_KEY,
  SIDEBAR_PREFERENCE_EVENT,
  writeSidebarAutoOpen,
  writeSidebarMode,
} from "./sidebar-preference";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("sidebar auto-open preference (Efe rev22)", () => {
  it("is off by default and when storage is missing or broken", () => {
    expect(readSidebarAutoOpen(memoryStorage())).toBe(false);
    expect(readSidebarAutoOpen(null)).toBe(false);
    expect(
      readSidebarAutoOpen({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe(false);
    expect(readSidebarAutoOpen(memoryStorage({ [SIDEBAR_AUTO_OPEN_KEY]: "yes" }))).toBe(false);
  });

  it("saves the choice under divizyon.sidebar.autoOpen and announces it in this tab", () => {
    const storage = memoryStorage();
    const target = { dispatchEvent: vi.fn(() => true) };

    expect(writeSidebarAutoOpen(true, storage, target)).toBe(true);
    expect(storage.getItem(SIDEBAR_AUTO_OPEN_KEY)).toBe("true");
    expect(readSidebarAutoOpen(storage)).toBe(true);
    expect(target.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: SIDEBAR_PREFERENCE_EVENT }));

    writeSidebarAutoOpen(false, storage, target);
    expect(readSidebarAutoOpen(storage)).toBe(false);
  });

  it("reports a failed save without throwing", () => {
    const broken = {
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(writeSidebarAutoOpen(true, broken, null)).toBe(false);
  });
});

describe("sidebar mode (Efe rev48)", () => {
  it("resolves the new key first, then the old switch, else the button mode", () => {
    expect(resolveSidebarMode("pinned", "true")).toBe("pinned");
    expect(resolveSidebarMode("button", "true")).toBe("button");
    expect(resolveSidebarMode(null, "true")).toBe("hover");
    expect(resolveSidebarMode(null, "false")).toBe("button");
    expect(resolveSidebarMode("sabit", null)).toBe("button");
    expect(resolveSidebarMode(null, null)).toBe(DEFAULT_SIDEBAR_MODE);
  });

  it("reads an older device that only saved the switch as hover, and broken storage as button", () => {
    expect(readSidebarMode(memoryStorage({ [SIDEBAR_AUTO_OPEN_KEY]: "true" }))).toBe("hover");
    expect(readSidebarMode(memoryStorage())).toBe("button");
    expect(readSidebarMode(null)).toBe("button");
    expect(
      readSidebarMode({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe("button");
  });

  it("saves the mode, keeps the old switch in step and announces it", () => {
    const storage = memoryStorage();
    const target = { dispatchEvent: vi.fn(() => true) };

    expect(writeSidebarMode("pinned", storage, target)).toBe(true);
    expect(storage.getItem(SIDEBAR_MODE_KEY)).toBe("pinned");
    expect(storage.getItem(SIDEBAR_AUTO_OPEN_KEY)).toBe("false");
    expect(readSidebarMode(storage)).toBe("pinned");
    expect(target.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: SIDEBAR_PREFERENCE_EVENT }));

    writeSidebarMode("hover", storage, target);
    expect(readSidebarAutoOpen(storage)).toBe(true);
    // The old switch writes the mode too, so the two never disagree.
    writeSidebarAutoOpen(false, storage, target);
    expect(readSidebarMode(storage)).toBe("button");
  });

  it("the pre-paint script widens the content only for the pinned mode", () => {
    expect(SIDEBAR_INIT_SCRIPT).toContain(SIDEBAR_MODE_KEY);
    expect(SIDEBAR_INIT_SCRIPT).toContain('m==="pinned"');
    expect(SIDEBAR_INIT_SCRIPT).toContain('"--sidebar-rail-width","312px"');
  });
});
