import { useSyncExternalStore } from "react";

// Efe rev22: whether the desktop side menu opens on hover/focus. Device preference kept in
// localStorage like the theme; no backend. Default (and any storage error) = off: the menu
// opens only with its button.

export const SIDEBAR_AUTO_OPEN_KEY = "divizyon.sidebar.autoOpen";
export const SIDEBAR_PREFERENCE_EVENT = "divizyon-sidebar-preference-change";

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

export function readSidebarAutoOpen(storage?: ReadStorage | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(SIDEBAR_AUTO_OPEN_KEY) === "true";
  } catch {
    return false;
  }
}

/** Saves the choice and tells this tab (custom event); other tabs hear the `storage` event. */
export function writeSidebarAutoOpen(
  value: boolean,
  storage?: WriteStorage | null,
  target?: Pick<EventTarget, "dispatchEvent"> | null,
): boolean {
  let saved = false;
  if (storage) {
    try {
      storage.setItem(SIDEBAR_AUTO_OPEN_KEY, value ? "true" : "false");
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
