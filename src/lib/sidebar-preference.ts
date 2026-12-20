import { useSyncExternalStore } from "react";

import {
  DEFAULT_SIDEBAR_MODE,
  resolveSidebarMode,
  SIDEBAR_AUTO_OPEN_KEY,
  SIDEBAR_MODE_KEY,
  SIDEBAR_PREFERENCE_EVENT,
  type SidebarMode,
} from "./sidebar-mode";

// Re-exported for the menu and the settings card.
export {
  DEFAULT_SIDEBAR_MODE,
  PINNED_SIDEBAR_WIDTH,
  resolveSidebarMode,
  SIDEBAR_AUTO_OPEN_KEY,
  SIDEBAR_INIT_SCRIPT,
  SIDEBAR_MODE_KEY,
  SIDEBAR_MODES,
  SIDEBAR_PREFERENCE_EVENT,
  SIDEBAR_RAIL_WIDTH_VAR,
  type SidebarMode,
} from "./sidebar-mode";

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

// Efe rev22: whether the desktop side menu opens on hover/focus. Device preference kept in
// localStorage like the theme; no backend. Default (and any storage error) = off: the menu
// opens only with its button.
// Efe rev48: one setting with three modes: "button" (default), "hover" and "pinned" (always
// open, desktop only). Kept under SIDEBAR_MODE_KEY; an older device that only has
// SIDEBAR_AUTO_OPEN_KEY = "true" reads as "hover".

export function readSidebarMode(storage?: ReadStorage | null): SidebarMode {
  if (!storage) return DEFAULT_SIDEBAR_MODE;
  try {
    return resolveSidebarMode(storage.getItem(SIDEBAR_MODE_KEY), storage.getItem(SIDEBAR_AUTO_OPEN_KEY));
  } catch {
    return DEFAULT_SIDEBAR_MODE;
  }
}

/**
 * Saves the mode (and keeps the old switch in step for older code) and tells this tab;
 * other tabs hear the `storage` event.
 */
export function writeSidebarMode(
  mode: SidebarMode,
  storage?: WriteStorage | null,
  target?: Pick<EventTarget, "dispatchEvent"> | null,
): boolean {
  let saved = false;
  if (storage) {
    try {
      storage.setItem(SIDEBAR_MODE_KEY, mode);
      storage.setItem(SIDEBAR_AUTO_OPEN_KEY, mode === "hover" ? "true" : "false");
      saved = true;
    } catch {
      // Private mode / blocked storage: the choice is not kept.
    }
  }
  target?.dispatchEvent(new Event(SIDEBAR_PREFERENCE_EVENT));
  return saved;
}

export function readSidebarAutoOpen(storage?: ReadStorage | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(SIDEBAR_AUTO_OPEN_KEY) === "true";
  } catch {
    return false;
  }
}

/** The old on/off switch: on = "hover", off = "button" (writeSidebarMode keeps both keys in step). */
export function writeSidebarAutoOpen(
  value: boolean,
  storage?: WriteStorage | null,
  target?: Pick<EventTarget, "dispatchEvent"> | null,
): boolean {
  return writeSidebarMode(value ? "hover" : "button", storage, target);
}

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SIDEBAR_PREFERENCE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SIDEBAR_PREFERENCE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Current preference; false on the server and before hydration. */
export function useSidebarAutoOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => readSidebarAutoOpen(browserStorage()),
    () => false,
  );
}

/** Browser-side setter used by the settings switch. */
export function setSidebarAutoOpen(value: boolean): boolean {
  return writeSidebarAutoOpen(value, browserStorage(), typeof window === "undefined" ? null : window);
}

/** Current mode; the default ("button") on the server and before hydration. */
export function useSidebarMode(): SidebarMode {
  return useSyncExternalStore(
    subscribe,
    () => readSidebarMode(browserStorage()),
    () => DEFAULT_SIDEBAR_MODE,
  );
}

/** Browser-side setter used by "Menü ayarları". */
export function setSidebarMode(mode: SidebarMode): boolean {
  return writeSidebarMode(mode, browserStorage(), typeof window === "undefined" ? null : window);
}
