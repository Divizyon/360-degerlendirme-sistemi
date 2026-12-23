import { useSyncExternalStore } from "react";

import {
  DEFAULT_SIDEBAR_MODE,
  resolveSidebarMode,
  SIDEBAR_MODE_KEY,
  SIDEBAR_PREFERENCE_EVENT,
  type SidebarMode,
} from "./sidebar-mode";

// Re-exported for the menu and the settings card.
export {
  DEFAULT_SIDEBAR_MODE,
  PINNED_SIDEBAR_WIDTH,
  RAIL_SIDEBAR_WIDTH,
  resolveSidebarMode,
  SIDEBAR_INIT_SCRIPT,
  SIDEBAR_MODE_KEY,
  SIDEBAR_MODES,
  SIDEBAR_PREFERENCE_EVENT,
  SIDEBAR_RAIL_WIDTH_VAR,
  sidebarCloseScript,
  type SidebarMode,
} from "./sidebar-mode";

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

// Efe rev48: the desktop side menu mode is a device preference kept in localStorage like the
// theme; no backend. Efe (22 Ara): "pinned" (default, also on any storage error), "hover" (23 Ara) or "button".

export function readSidebarMode(storage?: ReadStorage | null): SidebarMode {
  if (!storage) return DEFAULT_SIDEBAR_MODE;
  try {
    return resolveSidebarMode(storage.getItem(SIDEBAR_MODE_KEY));
  } catch {
    return DEFAULT_SIDEBAR_MODE;
  }
}

/** Saves the mode and tells this tab; other tabs hear the `storage` event. */
export function writeSidebarMode(
  mode: SidebarMode,
  storage?: WriteStorage | null,
  target?: Pick<EventTarget, "dispatchEvent"> | null,
): boolean {
  let saved = false;
  if (storage) {
    try {
      storage.setItem(SIDEBAR_MODE_KEY, mode);
      saved = true;
    } catch {
      // Private mode / blocked storage: the choice is not kept.
    }
  }
  target?.dispatchEvent(new Event(SIDEBAR_PREFERENCE_EVENT));
  return saved;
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

/** Current mode; the default ("pinned") on the server and before hydration. */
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
