"use client";

import { useEffect } from "react";

/** Prints the page in the light theme without the page colour, then restores the chosen theme. */
export function LightPrint() {
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains("dark");
      root.classList.remove("dark");
      // The print rules in globals.css set the page colour with !important.
      document.body.style.setProperty("background", "transparent", "important");
    };
    const after = () => {
      if (wasDark) root.classList.add("dark");
      wasDark = false;
      document.body.style.removeProperty("background");
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      after();
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  return null;
}
