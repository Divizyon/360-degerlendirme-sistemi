# ADR-0008: dev dalı akışı, korumalı main ve dev, squash ve merge commit

**Tarih:** 2026-11-26 · **Güncelleme:** 2026-12-05 (bir PR = bir task yerine bir PR = bir user story; dal adında ClickUp kimliği yerine story numarası) · 2026-12-18 (5 PR birikince yayın zamanını bildiren issue otomatik açılır)
**Karar veren:** DevOps (Taha Mehmet Barut) + Tech Lead; GitHub Flow dört squad için ortak standarttı; 360 ekibi dev akışına geçti.
**Kaynak:** 360° Tech Stack ve Mimari → Repo ve Branch Kuralları · [docs/devops.md](../devops.md) → Dallar

## Durum
Kabul edildi (PR reviewer'ları karar bekliyor)

## Bağlam
`main` her zaman çalışmalı ve demoya otomatik çıkıyor. İşlerin demoya çıkmadan önce bir arada denenebileceği bir ara dal gerekiyor. Yapay zekânın değiştirdiği her dosya PR'da okunmalı. Her değişikliğin ClickUp'taki bir user story'ye (story'ye bağlı olmayan işte bir task'a) bağlanması gerekiyor.

## Karar
Branch modeli `dev` dalı üzerinden ilerler:

```
feature/US-x.y.z ─squash→ dev ─merge commit→ main
(lokal · önizleme)        (test ortamı)       (demo, Vercel)
```

- `dev` varsayılan daldır. Kısa ömürlü dallar `dev`'den açılır. Dal adı `<tür>/US-<story-numarası>-<kisa-ad>` biçimindedir (ör. `feature/US-1.2.6-bulk-question-import`); story'ye bağlı olmayan işte ClickUp task kimliği kullanılır (`chore/CU-<task-kimliği>-<kisa-ad>`). Türler `feature/`, `fix/`, `chore/`'dur.
- Bir user story, bir dal, bir PR. Story'nin altındaki task'lar aynı dalda ayrı commit'ler olarak yapılır; her commit'in gövdesinde o task'ın ClickUp kimliği (`CU-<kimlik>`) yazar.
- PR `dev`'e açılır. Birleşmesi için `ci` kontrolü yeşil olmalı ve en az 1 onay alınmalıdır. **Squash merge** ile birleşir; bir user story `dev`'de tek commit olur.
- `dev`'de biriken işler test ortamında denenir. Hazır olunca `dev` → `main` **release PR**'ı açılır ve **merge commit** ile birleşir. Squash kullanılmaz, çünkü squash `dev` ile `main`'in geçmişini birbirinden koparır.
- `main`'e yalnızca `dev`'den PR açılabilir. Bunu `sira` adlı CI kontrolü denetler.
- `main` ve `dev` korumalıdır: doğrudan push, force push ve silme kapalıdır. Kırmızı CI'lı PR birleşmez.
- PR'ı Tech Lead ya da atadığı reviewer onaylar. Birleştirmeyi Tech Lead yapar, Tech Lead yoksa DevOps yapar. `dev`'de 5 PR birikince yayın zamanını bildiren bir issue otomatik açılır; yayın PR'ını DevOps açar, onay ve birleştirme aynı kalır. PR'ın kendisi otomatik açılmaz, çünkü organizasyon ayarı GitHub Actions'ın PR açmasına izin vermiyor.
- Commit mesajı standardı (İngilizce tür öneki, Türkçe açıklama) ve ruleset ayrıntıları [docs/devops.md](../devops.md) içinde tanımlıdır.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Doğrudan `main`'e PR (GitHub Flow):** İlk kurulumda bu model kullanıldı. Bırakıldı, çünkü her birleştirme doğrudan demoya çıkıyor ve işleri demodan önce bir arada deneyecek bir ara ortam yok.
- **`develop`, `release/` ve `hotfix/` dalları olan tam Git Flow:** Kısa sprintler için gereksiz karmaşık. Tek bir `dev` ara dalı ihtiyacı karşılıyor; ayrı release ve hotfix dalları ek dal ve ek birleştirme demek.
- **Doğrudan `main`'e ya da `dev`'e push:** İnceleme ve otomatik kontrol atlanır, test ortamı ya da demo bozulabilir.
- **feature → dev için normal merge:** `dev` geçmişi dağınık olur. Squash ile bir user story = tek commit.
- **dev → main için squash merge:** `dev` ve `main` ayrı geçmişlere sahip olur, sonraki release PR'larında çakışma çıkar.

## Sonuçlar
- **Neyi kolaylaştırıyor:** `main` temiz ve çalışır, demoya yalnızca test ortamında denenmiş işler çıkar. `dev`'deki her commit bir user story'ye karşılık gelir, geri almak kolay.
- **Neden task değil user story:** Bir story'nin task'ları tek başına çalışan bir parça oluşturmuyor (ör. API ve ekran ayrı task). Story'yi tek PR'da toplamak inceleyenin işi bütün olarak görmesini ve `dev`'e yarım özellik girmemesini sağlar.
- **Neden dal adında story numarası:** User story'lerin ClickUp'ta ayrı kartı yok, task'lar story'ye bağlı değil; story'nin ClickUp kimliği olmadığı için dal adına konamıyor. Story numarası dal adına bakınca işin hangi story olduğunu gösteriyor. ClickUp bağlantısı commit'lerdeki task kimlikleriyle kuruluyor.
- **Neyi zorlaştırıyor:** İki korumalı dal ve ek bir release PR adımı var. Merge yetkisi tek kişide olduğu için PR'lar Tech Lead'i bekler.

## Sahibi
Tech Lead (Ahmet Özçelik) + DevOps (Taha Mehmet Barut). Ekip kuralları [docs/devops.md](../devops.md)'ye de yazılır.
