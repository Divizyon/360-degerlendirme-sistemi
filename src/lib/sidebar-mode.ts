// Efe rev48: the side menu modes and their saved key, without React, so the root layout
// (a Server Component) can import the pre-paint scripts. Hooks are in sidebar-preference.ts.
// Three modes. "pinned" ("Her zaman açık", the default since Efe 22 Ara): always open beside the
// content, desktop only. "hover" ("Fareyle aç", back since Efe 23 Ara): a closed rail that opens while
// the pointer or keyboard focus is on it. "button" ("Menü düğmesiyle aç"): only the menu button opens it.
// The older rev22 on/off switch (divizyon.sidebar.autoOpen) is no longer read.

export const SIDEBAR_MODE_KEY = "divizyon.sidebar.mode";
export const SIDEBAR_PREFERENCE_EVENT = "divizyon-sidebar-preference-change";

export const SIDEBAR_MODES = ["pinned", "hover", "button"] as const;
export type SidebarMode = (typeof SIDEBAR_MODES)[number];
export const DEFAULT_SIDEBAR_MODE: SidebarMode = "pinned";

/** Width of the desktop rail the page content sits beside; the pinned menu is as wide as the open menu. */
export const SIDEBAR_RAIL_WIDTH_VAR = "--sidebar-rail-width";
export const PINNED_SIDEBAR_WIDTH = "272px";
/** The closed rail (button and hover modes). */
export const RAIL_SIDEBAR_WIDTH = "72px";

export function isSidebarMode(value: unknown): value is SidebarMode {
  return typeof value === "string" && (SIDEBAR_MODES as readonly string[]).includes(value);
}

/** The saved mode; anything else (nothing saved, a broken value) is the default. */
export function resolveSidebarMode(modeValue: string | null): SidebarMode {
  return isSidebarMode(modeValue) ? modeValue : DEFAULT_SIDEBAR_MODE;
}

/**
 * Pre-paint script for the root layout <head>. The layout's fallback width is the pinned menu's
 * (the default), so only a device that chose the button or hover mode narrows the content before paint.
 */
export const SIDEBAR_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem("${SIDEBAR_MODE_KEY}");if(m==="button"||m==="hover")document.documentElement.style.setProperty("${SIDEBAR_RAIL_WIDTH_VAR}","${RAIL_SIDEBAR_WIDTH}")}catch(e){}})()`;

/**
 * Inline script right after the desktop menu: the server renders the default (open, pinned); a
 * device that chose the button or hover mode closes it before the first paint, so it does not flash open
 * until hydration. React then renders the same values (the menu has suppressHydrationWarning).
 */
export function sidebarCloseScript(sidebarId: string): string {
  return `(function(){try{var m=localStorage.getItem("${SIDEBAR_MODE_KEY}");if(m==="button"||m==="hover"){var a=document.getElementById("${sidebarId}");if(a){a.setAttribute("data-expanded","false");a.setAttribute("data-pinned","false");a.setAttribute("data-auto-open",m==="hover"?"true":"false")}}}catch(e){}})()`;
}
