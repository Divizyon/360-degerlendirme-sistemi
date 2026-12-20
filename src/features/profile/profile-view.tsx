// Profilim ekranı (plan §1.1, karar #83 S2): salt görüntü, avatar yok.
import { Info } from "lucide-react";
import type * as React from "react";

import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SectionCard } from "@/components/ui-kit/section-card";

import type { ProfilePageData } from "./load-profile";

const EMPTY = "—";

type ProfileViewProps = {
  data: ProfilePageData;
  /** Çıkış düğmesi (sayfa bileşeninden geçirilir; feature içi çapraz import yapılmaz). */
  signOutAction?: React.ReactNode;
};

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-[var(--border-default)] py-3 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-sm font-semibold text-[var(--text-secondary)]">{label}</dt>
      <dd className="text-base text-[var(--text-primary)]">{children}</dd>
    </div>
  );
}

export function ProfileView({ data, signOutAction }: ProfileViewProps) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Profilim"
        description="Hesap bilgilerin ortak Divizyon kimliğinden okunur."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          as="h2"
          title="Kimlik bilgileri"
          description="Ad, e-posta ve ekip bilgilerin salt okunurdur."
        >
          <dl className="flex flex-col">
            <FieldRow label="Ad soyad">
              <span className="font-semibold">{data.fullName ?? EMPTY}</span>
            </FieldRow>
            <FieldRow label="E-posta">
              <span className="break-all">{data.email ?? EMPTY}</span>
            </FieldRow>
            <FieldRow label="Ekip">
              <span>{data.teamName ?? "Atanmamış"}</span>
            </FieldRow>
            <FieldRow label="Hesap durumu">
              {data.isActive === true ? (
                <Badge variant="success">Aktif</Badge>
              ) : data.isActive === false ? (
                <Badge variant="neutral">Pasif</Badge>
              ) : (
                <span>{EMPTY}</span>
              )}
            </FieldRow>
          </dl>
        </SectionCard>

        <SectionCard
          as="h2"
          title="Rol ve yetkiler"
          description="360° Değerlendirme uygulamasındaki erişim kapsamın."
        >
          <dl className="flex flex-col">
            <FieldRow label="Rol">
              <Badge variant="info">{data.roleLabel}</Badge>
            </FieldRow>
            {data.role === "program_ekibi" ? (
              <FieldRow label="Akran inceleme yetkisi">
                {data.hasPeerReviewAccess === true ? (
                  <Badge variant="success">Var</Badge>
                ) : data.hasPeerReviewAccess === false ? (
                  <Badge variant="neutral">Yok</Badge>
                ) : (
                  <span>{EMPTY}</span>
                )}
              </FieldRow>
            ) : null}
          </dl>
          <p className="text-sm text-[var(--text-secondary)]">{data.roleDescription}</p>
        </SectionCard>
      </div>

      <SectionCard
        as="h2"
        title="Hesap"
        description="Bilgilerinde değişiklik gerekiyorsa program ekibiyle iletişime geç."
        action={signOutAction}
      >
        <p className="flex items-start gap-2 rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-card)] p-3.5 text-sm text-[var(--text-primary)]">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--text-secondary)]" />
          <span>Ad, e-posta ve ekip bilgileri ortak kimlikten gelir; bu ekranda düzenlenmez.</span>
        </p>
      </SectionCard>
    </div>
  );
}
