# DevOps

Bu doküman 360° Değerlendirme reposunda kodun nasıl `dev` ve `main` dallarına girdiğini, nerede çalıştığını ve gizli değerlerin nerede durduğunu anlatır. Kararların gerekçeleri ADR'lerdedir: [ADR-0008](adr/0008-branch-ve-merge-kurallari.md) (branch ve merge), [ADR-0009](adr/0009-ci-cd-github-actions-vercel.md) (CI ve dağıtım), [ADR-0003](adr/0003-supabase-veritabani-giris-dosya.md) (Supabase).

**Sahibi:** DevOps (Taha Mehmet Barut)

## 1. Dallar

İşler önce `dev` dalında birikir ve test ortamında denenir, hazır olunca `main`'e (demo) çıkar:

```
feature/US-x.y.z ─squash→ dev ─merge commit→ main
(lokal · önizleme)        (test ortamı)       (demo, Vercel)
```

1. `dev`'den `feature/US-x.y.z-kisa-ad` dalı açılır. `dev` varsayılan daldır, yeni PR'lar oraya açılır.
2. feature → dev PR'ı: `ci` yeşil olmalı, 1 onay alınmalı, **squash merge** ile birleşir. Bir user story, `dev`'de tek commit olur.
3. `dev`'de biriken işler test ortamında denenir.
4. Hazır olunca dev → main **release PR**'ı açılır ve **merge commit** ile birleşir. `main` demoya çıkar.

Release PR'ı 5 PR birikince otomatik açılır ([Otomatik yayın PR'ı](#otomatik-yayın-prı)). Elle açılacaksa [yayın şablonuyla](../.github/PULL_REQUEST_TEMPLATE/yayin.md) açılır: [bu bağlantı](https://github.com/Divizyon/360-degerlendirme-sistemi/compare/main...dev?template=yayin.md) şablonu kendiliğinden getirir (adresin sonundaki `?template=yayin.md`). Şablon, yayına giren PR'ları ve demoya çıkmadan önceki kontrolleri ister; en önemlisi, gereken migration'ların ortak Supabase'e uygulanmış olmasıdır.

dev → main'de squash kullanılmaz. Squash, `dev`'deki commit'leri `main`'de yeni bir commit'e çevirir; iki dalın geçmişi ayrışır ve sonraki release PR'larında çakışma çıkar.

### Otomatik yayın PR'ı

[`.github/workflows/yayin-pr.yml`](../.github/workflows/yayin-pr.yml) `dev`'e her birleştirmede çalışır:

1. Son yayından bu yana `dev`'e giren PR'ları sayar. 5'ten azsa bekler.
2. 5 olunca dev → main PR'ını açar, giren PR'ları listeler ve otomatik birleştirmeyi (auto-merge) kurar.
3. Tech Lead PR'daki kontrolleri (migration, elle deneme, ortam değişkeni) tamamlar ve **onaylar**. Onay, yayın kararıdır.
4. `ci` ve `sira` yeşilse PR merge commit ile kendiliğinden birleşir ve demoya çıkar.

- PR açıkken `dev`'e giren yeni PR'lar aynı yayına eklenir, liste güncellenir ve verilmiş onay düşer.
- **Yayını istemiyorsan** PR'ı kapat. Sayaç o andan itibaren yeniden başlar; 5 yeni PR girince yeni yayın PR'ı açılır ve bekleyen bütün işleri içerir.
- **Yayını bekletmek için** onaylama ya da PR'da **Disable auto-merge**'e bas.
- **5'i beklemeden yayın için** Actions → `yayin-pr` → **Run workflow**.
- Sayı, workflow dosyasındaki `THRESHOLD` değeridir.
- PR'ı açan hesap kendi PR'ını onaylayamaz. Bu yüzden `RELEASE_TOKEN` Tech Lead'in değil, DevOps'un hesabından alınır: yalnızca bu repoya yetkili fine-grained token, **Contents** ve **Pull requests** için *Read and write*. Süresi dolunca iş kırmızı yanar ve token yenilenir.

**Bir user story = bir dal = bir PR.** Story'nin altındaki task'ların hepsi aynı dalda yapılır ve her task ayrı bir commit olur. Squash merge'de bu commit'ler `dev`'de tek commit'e dönüşür.

### Dal adı

```
<tür>/US-<story-numarası>-<kisa-ad>      # user story işi
<tür>/CU-<task-kimliği>-<kisa-ad>        # story'ye bağlı olmayan iş
```

| Tür | Ne için | Örnek |
|---|---|---|
| `feature/` | Yeni özellik | `feature/US-1.2.6-bulk-question-import` |
| `fix/` | Hata düzeltme | `fix/US-1.1.2-login-redirect` |
| `chore/` | Kurulum, ayar, bağımlılık, doküman | `chore/CU-z8r3fe7zk3-pr-template` |

- Story numarası, user story'nin backlog'daki numarasıdır (`US 1.2.6` → `US-1.2.6`). User story'lerin ClickUp'ta ayrı kartı olmadığı için dal adında story'nin numarası kullanılır.
- Bir user story'ye bağlı olmayan işte (kurulum, ayar, doküman) task kimliği kullanılır. Kimlik, task'ın ClickUp linkinin sonundaki koddur (`app.clickup.com/t/z8r3fe7zk4` → `CU-z8r3fe7zk4`).
- Ne story'ye ne de bir task'a bağlı küçük düzeltmeler (inceleme sırasında fark edilen hata, eksik tamamlama) kalıcı **Repo bakımı ve küçük düzeltmeler** task'ına bağlanır: `CU-z8r3febjb0`. Örnek: `fix/CU-z8r3febjb0-login-typo`. Bu task kapanmaz; yeni özellik ya da story kapsamındaki iş buraya bağlanmaz.
- ClickUp, dalı ve commit'i içindeki `CU-<kimlik>` ile task'a bağlar. Story dalında bu bağlantı commit'lerle kurulur: her task commit'inin gövdesine o task'ın kimliği yazılır (bkz. [Commit mesajı](#6-commit-mesajı)).
- Kısa ad İngilizce, küçük harf ve tire ile yazılır ([ADR-0011](adr/0011-kod-ici-adlandirma-ingilizce.md)).
- Dal `dev`'den açılır, PR birleşince silinir.
- Birleşmeden kapatılan PR'ın dalı, PR 7 günden uzun süre kapalı kalınca her pazartesi otomatik silinir ([`.github/workflows/dal-temizligi.yml`](../.github/workflows/dal-temizligi.yml)). Dalı korumak için PR'a `dali-koru` etiketi eklenir. Silinen dal, kapalı PR sayfasındaki **Restore branch** ile geri gelir. Hiç PR açılmamış dallara dokunulmaz.
- Dal adının öneki GitHub'da `dal-adi` ruleset'iyle denetlenir: yalnızca `feature/`, `fix/` ya da `chore/` + `US-…` ya da `CU-…` ile başlayan adlarla (ve `dev`, `main`, `dependabot/`) dal açılabilir. Başka adla açılan dalın push'u `GH013 … creations being restricted` hatasıyla reddedilir; doğru adla yeni dal aç. Ruleset kısa adın biçimine bakmaz, onu PR açılınca `adlandirma` kontrolü denetler. Kimse muaf değildir; Tech Lead'in küçük düzeltmeleri de bakım task'ıyla açılır (`fix/CU-z8r3febjb0-…`).

### Dallar nasıl korunuyor

İki dal da GitHub'da bir ruleset ile korunur. İkisinde de doğrudan push, force push ve dalı silmek kapalıdır; her değişiklik PR ile gelir.

| Kural | `dev` (`dev-koruma`) | `main` (`main-koruma`) |
|---|---|---|
| PR nereden gelir | feature / fix / chore dalları | yalnızca `dev` (`sira` kontrolü) |
| Birleştirme yöntemi | yalnızca **squash merge** | yalnızca **merge commit** |
| En az 1 onay | ✓ | ✓ |
| Son push'u yapan kendi PR'ını onaylayamaz | ✓ | — |
| Yeni commit gelirse önceki onay düşer | ✓ | ✓ |
| Tüm yorum başlıkları çözülmüş olmalı | ✓ | ✓ |
| Zorunlu kontroller | `ci` ve `adlandirma` | `ci` ve `sira` |
| Dal, hedef dalın son hâliyle güncel olmalı | ✓ | — |

- `sira`: [`.github/workflows/sira.yml`](../.github/workflows/sira.yml). `main`'e bu reponun `dev` dalı dışından açılan PR'ı kırmızı yakar. Örnek: `feature/US-x.y.z` → `main` PR'ı birleşemez, önce `dev`'e açılmalıdır.
- `adlandirma`: [`.github/workflows/adlandirma.yml`](../.github/workflows/adlandirma.yml). `dev`'e açılan PR'ın dal adını ([Dal adı](#dal-adı)) ve başlığını ([Commit mesajı](#6-commit-mesajı)) denetler. Story dalında başlıkta story numarası (`US 1.2.6`) geçmelidir. PR'daki her commit'in mesajında ClickUp task kimliği (`CU-…`) geçmelidir; birleştirme commit'leri (`git pull origin dev`) denetlenmez. Kimliği eksik commit `git commit --amend` (son commit) ya da `git rebase -i` ile düzeltilip `git push --force-with-lease` ile gönderilir. Başlık düzeltilince kontrol kendiliğinden yeniden çalışır; dal adı yanlışsa doğru adla yeni dal açılıp PR yeniden açılır. Dependabot'un açtığı `dependabot/` dalları denetlenmez. Kontrol kodu: [`.github/scripts/check-pr-naming.sh`](../.github/scripts/check-pr-naming.sh).
- Ruleset'lerde `ci`, `sira` ve `adlandirma` bu adlarla zorunlu kontrol olarak seçilidir. Workflow'daki job adı değişirse ruleset de güncellenir.

## 2. Pull request

### Açarken

- Bir PR, bir user story'dir. Açıklamanın "Task" bölümüne story'nin numarası ve adı, altındaki task'ların linkleri yazılır.
- PR başlığı commit mesajı kuralına uyar (bkz. [Commit mesajı](#6-commit-mesajı)) ve story numarasını içerir: `feat: US 1.2.6 toplu soru yükleme`. Squash merge'de `dev`'e giren commit'in mesajı PR başlığıdır.
- PR `dev`'e açılır. `main`'e yalnızca dev → main release PR'ı açılır.
- Açıklama [PR şablonu](../.github/pull_request_template.md) ile doldurulur. Şablon PR açılınca otomatik gelir.
- Veritabanına dokunan iş iki PR'dır: önce `divizyon-veri` reposunda migration, sonra bu repoda kod ([ADR-0004](adr/0004-repo-yapisi-ve-migrationlar.md)).

### Onaydan önce kontrol edilenler

**Otomatik (CI):** Her PR'da [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) şu sırayla çalışır. Biri kırmızı olursa PR birleşemez.

1. `npm ci`: bağımlılıklar lock dosyasından kurulur
2. `npm run lint`: ESLint
3. `npm run typecheck`: TypeScript tip kontrolü
4. `npm run build`: üretim derlemesi
5. Gizli anahtar taraması: tarayıcıya giden pakette (`.next/static`) Supabase gizli anahtarı ya da onu okuyan kod varsa kırmızı yanar ([`.github/scripts/check-client-secrets.mjs`](../.github/scripts/check-client-secrets.mjs)). Lokalde: `npm run build && node .github/scripts/check-client-secrets.mjs`
6. `npm test`: Vitest testleri

Aynı kontroller PR `dev`'e ya da `main`'e birleştikten sonra birleşik kodda bir kez daha çalışır. Tek başına yeşil olan iki PR birlikte bir şeyi bozduysa bu çalışma kırmızı yanar (Actions sekmesi, `dev` dalı). Bu durumda Tech Lead'e haber verilir ve düzeltme PR'ı açılır.

Node sürümü `.nvmrc` dosyasından alınır. Aynı komutları lokalde çalıştırırsan CI'ın sonucunu önceden görürsün.

**Güvenlik kontrolleri:** `ci`'dan ayrı iki kontrol daha çalışır. Şimdilik ruleset'te zorunlu değildir; kırmızıysa birleştirmeden önce bakılır.

- `codeql`: [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml). Koddaki güvenlik açıklarını arar; bulguyu PR'daki ilgili satıra not olarak düşer. Bulgular Security → Code scanning sekmesinde de listelenir. Her pazartesi eski kodu da yeniden tarar.
- `bagimlilik-incelemesi`: [`.github/workflows/bagimlilik-incelemesi.yml`](../.github/workflows/bagimlilik-incelemesi.yml). PR, bilinen yüksek ya da kritik açığı olan bir paket sürümü ekliyorsa kırmızı yanar. Paketi açığı kapatılmış sürümle değiştir; yoksa Tech Lead'e sor.

**İnsan (reviewer):**

- Değişiklik user story'nin ve altındaki her task'ın "bitti sayılır" şartını karşılıyor mu?
- Şablon dolu mu: nasıl test edildiği, AI notu, açık kalanlar yazılmış mı?
- Yapay zekânın ürettiği her dosya okunmuş ve yazan kişi tarafından açıklanabilir mi?
- Gizli değer ya da gerçek kişi verisi commit'lenmiş mi?
- Varsa önizleme linkinde değişiklik çalışıyor mu?

### Kim onaylar, kim birleştirir

- PR'ı **Tech Lead (Ahmet Özçelik)** ya da onun atadığı reviewer onaylar.
- İnceleyici elle seçilmez: [`.github/CODEOWNERS`](../.github/CODEOWNERS) her PR'a Tech Lead'i otomatik ekler. `.github/` ya da bu doküman değişirse altyapıyı kuran kişi de eklenir.
- Birleştirmeyi **Tech Lead** yapar. Tech Lead yoksa **DevOps** yapar. Yayın PR'ı istisnadır: Tech Lead onaylayınca kendiliğinden birleşir ([Otomatik yayın PR'ı](#otomatik-yayın-prı)).

## 3. Ortamlar

| Ortam | Nerede çalışır | Veritabanı | Ne zaman güncellenir |
|---|---|---|---|
| Yerel | Geliştiricinin bilgisayarı (`npm run dev`) | Supabase `dev` | Geliştirici çalıştırınca |
| Test | Vercel, `dev` dalı | Supabase `dev` | `dev`'e her birleştirmede, otomatik (PR'lar ayrı önizleme açmaz, bkz. [ADR-0009](adr/0009-ci-cd-github-actions-vercel.md)) |
| Demo | Vercel, production | Ortak Supabase (`deg360` şeması) | `main`'e her birleştirmede, otomatik |

- **Test ve demo aynı veritabanını kullanır.** İkisi aynı veriyi görür; demoda yapılan değişiklik test ortamına da yansır.
- `dev` veritabanı dört ürün arasında ortaktır. Yerelde ve önizlemede **yalnızca test hesaplarıyla** denenir, gerçek kişi verisi girilmez.
- Demo adresi: https://360degerlendirme.divizyon.dev
- Vercel takımını program ekibi yönetir. Tech Lead ve DevOps Vercel'de viewer'dır.

### Geri alma: demoda hatalı yayın

Demoda bir şey bozulduysa iki adım yapılır: **önce demoyu hızla eski hâline döndür, sonra hatayı kodda kalıcı olarak geri al.** Gerekçe: [ADR-0009](adr/0009-ci-cd-github-actions-vercel.md).

**Adım 1 · Hızlı yol: Vercel'de Instant Rollback (program ekibi yapar)**

1. Vercel'de **360-degerlendirme-sistemi** projesini aç. **Production Deployment** kutusunda **Instant Rollback**'e bas (ya da **Deployments** sekmesinde bir yayının sağındaki **⋮** menüsünden).
2. Dönülecek yayını seç, **Continue** → **Confirm Rollback**.
3. Demo adresini aç, eski sürümün geldiğini kontrol et.

Dikkat:
- Yalnızca daha önce demoya (Production) çıkmış bir yayına dönülebilir. Hobby planda yalnızca **bir önceki** yayına dönülebilir.
- Rollback'ten sonra Vercel `main`'e gelen yeni yayını demoya **otomatik koymaz**. Düzeltme `main`'e gelince **Production Deployment** kutusunda **Manage**'e bas, yeni yayını seç, **Confirm** de. Bu otomatik çıkışı da yeniden açar; yapılmazsa demo eski sürümde kalır.
- Test ortamında (`dev`) rollback gerekmez: düzeltme `dev`'e birleşince test ortamı kendiliğinden güncellenir.

**Adım 2 · Kalıcı yol: `git revert` ile PR**

Hatalı değişikliği geri alan yeni bir commit açılır; geçmiş silinmez, force push gerekmez.

```bash
git switch dev
git pull origin dev
git switch -c fix/US-x.y.z-revert-kisa-ad
git revert <hatali-commit-sha>
git push -u origin fix/US-x.y.z-revert-kisa-ad
```

1. PR'ı `dev`'e aç. Başlık: `fix: <konu> geri alındı`. Açıklamaya neyin neden geri alındığını yaz.
2. `ci` yeşil olunca Tech Lead birleştirir.
3. Demoyu düzeltmek için `dev` → `main` release PR'ı açılır. 1. adımda rollback yapıldıysa birleşince yeni yayın **Manage** ile demoya bağlanır (yukarıdaki not).

Hata küçükse ve demo o sırada gösterilmiyorsa Tech Lead 1. adımı atlayıp doğrudan düzeltmeyi release etmeye karar verebilir.

**Veritabanı**

- Kod geri alınınca veritabanı geri alınmaz. Bu yüzden veritabanı değişikliği bir önceki sürümün koduyla da çalışacak şekilde yapılır (ör. kolon önce eklenir, eskisi sonraki bir sürümde kaldırılır).
- Migration'lar `divizyon-veri`'dedir. Eski migration silinmez, değiştirilmez; geri alma yeni bir migration ile, `divizyon-veri`'de PR olarak yapılır.

## 4. Şifreler ve anahtarlar

- **Secret key'ler** (ör. Supabase service role key) geliştiriciye verilmez. Yalnızca **Vercel ortam değişkenlerinde** ve **GitHub Secrets**'ta durur.
- Yerelde kullanılan değerler `.env.local` dosyasına yazılır. Bu dosya `.gitignore`'dadır ve **asla commit'lenmez**.
- Tarayıcıya gidebilecek değerler (`NEXT_PUBLIC_` ile başlayanlar) gizli sayılmaz. Gizli bir değer bu önekle adlandırılmaz.
- Gizli bir değer yapay zekâ aracına verilmez ve PR açıklamasına ya da ClickUp'a yazılmaz.
- Bir secret yanlışlıkla commit'lenirse silmek yetmez, çünkü değer Git geçmişinde kalır. Tech Lead'e hemen haber verilir ve anahtar yenilenir. Adım adım ne yapılacağı: [`SECURITY.md`](../SECURITY.md).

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
- Story dalındaki her task commit'inin gövdesine o task'ın ClickUp kimliği yazılır. ClickUp commit'i bu kimlikle task'a bağlar:

  ```
  feat: soru şablonu ve doğrulama

  CU-z8r3fe9hyq
  ```
- Squash merge'de `dev`'e PR başlığı girer. Bu yüzden kurala en çok PR başlığında dikkat edilir. Dal içindeki ara commit'ler daha serbest olabilir.
