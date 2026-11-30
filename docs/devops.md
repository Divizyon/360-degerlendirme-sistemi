# DevOps

Bu doküman 360° Değerlendirme reposunda kodun nasıl main'e girdiğini, nerede çalıştığını ve gizli değerlerin nerede durduğunu anlatır. Kararların gerekçeleri ADR'lerdedir: [ADR-0008](adr/0008-branch-ve-merge-kurallari.md) (branch ve merge), [ADR-0009](adr/0009-ci-cd-github-actions-vercel.md) (CI ve dağıtım), [ADR-0003](adr/0003-supabase-veritabani-giris-dosya.md) (Supabase).

**Sahibi:** DevOps (Taha Mehmet Barut)

## 1. Dallar

Model GitHub Flow'dur: korumalı bir `main` ve ondan açılan kısa ömürlü dallar. Her dal bir ClickUp task'ına karşılık gelir.

### Dal adı

```
<tür>/CU-<task-kimliği>-<kisa-ad>
```

| Tür | Ne için | Örnek |
|---|---|---|
| `feature/` | Yeni özellik | `feature/CU-z8r3fe7zka-supabase-client` |
| `fix/` | Hata düzeltme | `fix/CU-86b2kq-login-redirect` |
| `chore/` | Kurulum, ayar, bağımlılık, doküman | `chore/CU-z8r3fe7zk3-pr-template` |

- Task kimliği ClickUp linkinin sonundaki koddur (`app.clickup.com/t/z8r3fe7zk4` → `CU-z8r3fe7zk4`).
- Kısa ad İngilizce, küçük harf ve tire ile yazılır ([ADR-0011](adr/0011-kod-ici-adlandirma-ingilizce.md)).
- Dal `main`'den açılır, PR birleşince silinir.

### main nasıl korunuyor

`main`, GitHub'da `main-koruma` adlı ruleset ile korunur:

- Doğrudan push, force push ve dalı silmek kapalıdır. Her değişiklik PR ile gelir.
- PR'ın birleşmesi için en az **1 onay** gerekir. Son push'u yapan kişi kendi PR'ını onaylayamaz.
- PR'a yeni commit gelirse önceki onay düşer.
- PR'daki tüm yorum başlıkları çözülmüş olmalıdır.
- **`ci` kontrolü yeşil olmalıdır** ve dal `main`'in son hâliyle güncel olmalıdır.
- Birleştirme yalnızca **squash merge** ile yapılır. Bir task, main'de tek commit olur.

### Planlanan: dev dalı

Ekip, işlerin main'e doğrudan değil önce `dev` dalında birikip test edilmesine karar verdi:

```
feature/CU-xxx ─squash→ dev ─merge commit→ main
(lokal · önizleme)      (test ortamı)       (demo, Vercel)
```

1. `dev`'den `feature/CU-xxx` dalı açılır. `dev` varsayılan dal olur, yeni PR'lar oraya açılır.
2. feature → dev PR'ı: CI geçmeli, 1 onay alınmalı, **squash merge** ile birleşir.
3. dev'de biriken işler test ortamında denenir.
4. Hazır olunca dev → main **release PR**'ı açılır ve **merge commit** ile birleşir (squash değil; squash kullanılırsa dev ile main birbirinden kopar). main demoya çıkar.

- main'e yalnızca `dev`'den PR açılabilir. Bunu `sira` adlı CI kontrolü denetler.
- Her iki dal da korumalıdır: doğrudan push, force push ve silme kapalı; 1 onay ve yeşil `ci` zorunlu.

Bu yapı **henüz kurulmadı**. Kurulduğunda bu bölüm "Dallar" bölümüyle birleştirilecek ve ADR-0008'in yerini yeni bir ADR alacak. O zamana kadar yukarıdaki GitHub Flow geçerlidir.

## 2. Pull request

### Açarken

- Bir PR, bir ClickUp task'ıdır.
- PR başlığı commit mesajı kuralına uyar (bkz. [Commit mesajı](#6-commit-mesajı)). Squash merge'de main'e giren commit'in mesajı PR başlığıdır.
- Açıklama [PR şablonu](../.github/pull_request_template.md) ile doldurulur. Şablon PR açılınca otomatik gelir.
- Veritabanına dokunan iş iki PR'dır: önce `divizyon-veri` reposunda migration, sonra bu repoda kod ([ADR-0004](adr/0004-repo-yapisi-ve-migrationlar.md)).

### Onaydan önce kontrol edilenler

**Otomatik (CI):** Her PR'da [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) şu sırayla çalışır. Biri kırmızı olursa PR birleşemez.

1. `npm ci`: bağımlılıklar lock dosyasından kurulur
2. `npm run lint`: ESLint
3. `npm run typecheck`: TypeScript tip kontrolü
4. `npm run build`: üretim derlemesi
5. `npm test`: Vitest testleri

Node sürümü `.nvmrc` dosyasından alınır. Aynı komutları lokalde çalıştırırsan CI'ın sonucunu önceden görürsün.

**İnsan (reviewer):**

- Değişiklik bağlı task'ın "bitti sayılır" şartını karşılıyor mu?
- Şablon dolu mu: nasıl test edildiği, AI notu, açık kalanlar yazılmış mı?
- Yapay zekânın ürettiği her dosya okunmuş ve yazan kişi tarafından açıklanabilir mi?
- Gizli değer ya da gerçek kişi verisi commit'lenmiş mi?
- Varsa önizleme linkinde değişiklik çalışıyor mu?

### Kim onaylar, kim birleştirir

- PR'ı **Tech Lead (Ahmet Özçelik)** ya da onun atadığı reviewer onaylar.
- Birleştirmeyi **Tech Lead** yapar. Tech Lead yoksa **DevOps** yapar.

## 3. Ortamlar

| Ortam | Nerede çalışır | Veritabanı | Ne zaman güncellenir |
|---|---|---|---|
| Yerel | Geliştiricinin bilgisayarı (`npm run dev`) | Supabase `dev` | Geliştirici çalıştırınca |
| Önizleme | Vercel, her PR'a ayrı link | Supabase `dev` | PR'a her push'ta |
| Demo | Vercel, production | Supabase `demo` | `main`'e her birleştirmede, otomatik |

- `dev` veritabanı dört ürün arasında ortaktır. Yerelde ve önizlemede **yalnızca test hesaplarıyla** denenir, gerçek kişi verisi girilmez.
- Demo adresi ve demoda bir sorun çıkarsa geri alma yöntemi henüz kesinleşmedi ([ADR-0009](adr/0009-ci-cd-github-actions-vercel.md)). Karar verilince buraya yazılacak.
- Vercel takımını program ekibi yönetir. Tech Lead ve DevOps Vercel'de viewer'dır.

## 4. Şifreler ve anahtarlar

- **Secret key'ler** (ör. Supabase service role key) geliştiriciye verilmez. Yalnızca **Vercel ortam değişkenlerinde** ve **GitHub Secrets**'ta durur.
- Yerelde kullanılan değerler `.env.local` dosyasına yazılır. Bu dosya `.gitignore`'dadır ve **asla commit'lenmez**.
- Tarayıcıya gidebilecek değerler (`NEXT_PUBLIC_` ile başlayanlar) gizli sayılmaz. Gizli bir değer bu önekle adlandırılmaz.
- Gizli bir değer yapay zekâ aracına verilmez ve PR açıklamasına ya da ClickUp'a yazılmaz.
- Bir secret yanlışlıkla commit'lenirse silmek yetmez, çünkü değer Git geçmişinde kalır. DevOps'a hemen haber verilir ve anahtar yenilenir.

## 5. Mobil dağıtım

360 yalnızca web uygulamasıdır. Mobil uygulama ve mağaza dağıtımı yoktur. Telefonda tarayıcıdan kullanılır.

## 6. Commit mesajı

Commit mesajları [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) biçimindedir. **Tür öneki İngilizce, açıklama Türkçe** yazılır.

```
<tür>: <kısa açıklama>
```

| Tür | Ne için |
|---|---|
| `feat` | Yeni özellik |
| `fix` | Hata düzeltme |
| `chore` | Kurulum, ayar, bağımlılık |
| `docs` | Yalnızca doküman |
| `test` | Yalnızca test |
| `refactor` | Davranışı değiştirmeyen kod düzenlemesi |
| `ci` | CI ve workflow değişikliği |

Örnekler:

```
feat: dönem açma formu
fix: giriş sonrası yanlış sayfaya yönlendirme
docs: DevOps dokümanı
```

- Açıklama küçük harfle başlar, sonunda nokta olmaz.
- Neyin değiştiğini söyler. "düzeltmeler", "güncelleme" gibi belirsiz açıklamalar kullanılmaz.
- Gerekirse bir satır boşluk bırakılıp gövdede neden yazılır.
- Squash merge'de main'e PR başlığı girer. Bu yüzden kurala en çok PR başlığında dikkat edilir. Dal içindeki ara commit'ler daha serbest olabilir.
