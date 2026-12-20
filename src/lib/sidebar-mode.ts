// Efe rev48: the side menu modes and their saved keys, without React, so the root layout
// (a Server Component) can import the pre-paint script. Hooks are in sidebar-preference.ts.
// "button" (default): only the menu button opens it. "hover": hover/focus open it (the old
// rev22 switch). "pinned": always open beside the content, desktop only.

export const SIDEBAR_AUTO_OPEN_KEY = "divizyon.sidebar.autoOpen";
export const SIDEBAR_MODE_KEY = "divizyon.sidebar.mode";
export const SIDEBAR_PREFERENCE_EVENT = "divizyon-sidebar-preference-change";

export const SIDEBAR_MODES = ["button", "hover", "pinned"] as const;
export type SidebarMode = (typeof SIDEBAR_MODES)[number];
export const DEFAULT_SIDEBAR_MODE: SidebarMode = "button";

/** Width of the desktop rail the page content sits beside; the pinned menu is as wide as the open menu. */
export const SIDEBAR_RAIL_WIDTH_VAR = "--sidebar-rail-width";
export const PINNED_SIDEBAR_WIDTH = "272px";

export function isSidebarMode(value: unknown): value is SidebarMode {
  return typeof value === "string" && (SIDEBAR_MODES as readonly string[]).includes(value);
}

/** The mode from the saved values: the new key wins; else the old switch ("true" = hover); else the default. */
export function resolveSidebarMode(modeValue: string | null, legacyAutoOpenValue: string | null): SidebarMode {
  if (isSidebarMode(modeValue)) return modeValue;
  if (legacyAutoOpenValue === "true") return "hover";
  return DEFAULT_SIDEBAR_MODE;
}

/**
 * Tiny pre-paint script for the root layout: with the pinned mode the content starts
 * beside the open menu, so it does not jump right after hydration.
 */
export const SIDEBAR_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem("${SIDEBAR_MODE_KEY}");if(m==="pinned")document.documentElement.style.setProperty("${SIDEBAR_RAIL_WIDTH_VAR}","${PINNED_SIDEBAR_WIDTH}")}catch(e){}})()`;
