import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";

import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  weight: ["600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "360° Değerlendirme",
  description: "360 derece değerlendirme uygulaması",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${inter.variable} ${manrope.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="border-b border-border bg-[var(--bg-surface)]">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-6 px-4">
            <Link href="/" className="font-heading font-semibold text-foreground">
              360° Değerlendirme
            </Link>
            <Suspense fallback={null}>
              <ProgramLevelNavLink />
            </Suspense>
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8">
          {children}
        </div>
      </body>
    </html>
  );
}
