// Efe rev48: the side menu modes and their saved key, without React, so the root layout
// (a Server Component) can import the pre-paint scripts. Hooks are in sidebar-preference.ts.
// Efe (22 Ara): two modes. "pinned" ("Her zaman açık", the default): always open beside the
// content, desktop only. "button" ("Menü düğmesiyle aç"): only the menu button opens it.
// The old "hover" mode is gone: a device that saved it (or only the older rev22 switch) gets
// the default; a device that chose "button" keeps it.

export const SIDEBAR_MODE_KEY = "divizyon.sidebar.mode";
export const SIDEBAR_PREFERENCE_EVENT = "divizyon-sidebar-preference-change";

export const SIDEBAR_MODES = ["button", "pinned"] as const;
export type SidebarMode = (typeof SIDEBAR_MODES)[number];
export const DEFAULT_SIDEBAR_MODE: SidebarMode = "pinned";

/** Width of the desktop rail the page content sits beside; the pinned menu is as wide as the open menu. */
export const SIDEBAR_RAIL_WIDTH_VAR = "--sidebar-rail-width";
export const PINNED_SIDEBAR_WIDTH = "272px";
/** The closed rail (button mode). */
export const RAIL_SIDEBAR_WIDTH = "72px";

export function isSidebarMode(value: unknown): value is SidebarMode {
  return typeof value === "string" && (SIDEBAR_MODES as readonly string[]).includes(value);
}

/** The saved mode; anything else (nothing saved, the old "hover", a broken value) is the default. */
export function resolveSidebarMode(modeValue: string | null): SidebarMode {
  return isSidebarMode(modeValue) ? modeValue : DEFAULT_SIDEBAR_MODE;
}

/**
 * Pre-paint script for the root layout <head>. The layout's fallback width is the pinned menu's
 * (the default), so only a device that chose the button mode narrows the content before paint.
 */
export const SIDEBAR_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("${SIDEBAR_MODE_KEY}")==="button")document.documentElement.style.setProperty("${SIDEBAR_RAIL_WIDTH_VAR}","${RAIL_SIDEBAR_WIDTH}")}catch(e){}})()`;

/**
 * Inline script right after the desktop menu: the server renders the default (open, pinned); a
 * device that chose the button mode closes it before the first paint, so it does not flash open
 * until hydration. React then renders the same values (the menu has suppressHydrationWarning).
 */
export function sidebarCloseScript(sidebarId: string): string {
  return `(function(){try{if(localStorage.getItem("${SIDEBAR_MODE_KEY}")==="button"){var a=document.getElementById("${sidebarId}");if(a){a.setAttribute("data-expanded","false");a.setAttribute("data-pinned","false")}}}catch(e){}})()`;
}
