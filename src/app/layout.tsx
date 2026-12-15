import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import { Suspense } from "react";

import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { AppShell } from "@/features/login/top-nav";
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
        <Suspense fallback={<div className="min-h-full bg-[var(--bg-page)]" />}>
          <AppShell loadAssignedEvaluations={getAssignedEvaluations}>
            {children}
          </AppShell>
        </Suspense>
      </body>
    </html>
  );
}
