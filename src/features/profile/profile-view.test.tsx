import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ProfilePageData } from "./load-profile";
import { ProfileView } from "./profile-view";

const baseData: ProfilePageData = {
  fullName: "Ada Yılmaz",
  email: "ada@divizyon.org",
  isActive: true,
  role: "katilimci",
  roleLabel: "Katılımcı",
  roleDescription: "Atanan 360° değerlendirmeleri doldurur ve yayımlanan kendi sonuçlarını görüntüler.",
  teamName: "Squad Alfa",
  hasPeerReviewAccess: null,
};

describe("ProfileView", () => {
  it("renders read-only identity, role and team without avatar or edit inputs", () => {
    const html = renderToStaticMarkup(
      <ProfileView data={baseData} signOutAction={<button type="button">Çıkış yap</button>} />,
    );

    expect(html).toContain(">Profilim</h1>");
    expect(html).toContain("Ada Yılmaz");
    expect(html).toContain("ada@divizyon.org");
    expect(html).toContain("Squad Alfa");
    expect(html).toContain("Aktif");
    expect(html).toContain("Katılımcı");
    expect(html).toContain("Çıkış yap");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("Akran inceleme yetkisi");
  });

  it("shows peer review access row for program_ekibi", () => {
    const html = renderToStaticMarkup(
      <ProfileView
        data={{
          ...baseData,
          role: "program_ekibi",
          roleLabel: "Program ekibi",
          hasPeerReviewAccess: true,
        }}
      />,
    );

    expect(html).toContain("Akran inceleme yetkisi");
    expect(html).toContain("Var");
  });

  it("renders fallbacks when optional profile fields are missing", () => {
    const html = renderToStaticMarkup(
      <ProfileView
        data={{
          ...baseData,
          fullName: null,
          email: null,
          isActive: false,
          teamName: null,
        }}
      />,
    );

    expect(html).toContain("Atanmamış");
    expect(html).toContain("Pasif");
    expect(html).toContain("—");
  });
});
