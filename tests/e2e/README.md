# Uçtan uca (E2E) testler

Playwright ile tarayıcıda gerçek kullanıcı gibi çalışan testler. Plan: `docs/test.md` bölüm 4.

## İlk kurulum (bir kez)

```bash
npm install
npx playwright install chromium
```

`.env.local` dosyasına Supabase değerlerini ve test hesaplarını yaz (`.env.example` dosyasına bak):

| Değişken | Ne |
|---|---|
| `E2E_BASE_URL` | Test edilecek adres. Boşsa `http://localhost:3000`. PR önizleme linki de olur. |
| `E2E_PROGRAM_EMAIL` / `E2E_PROGRAM_PASSWORD` | Program ekibi yetkisi olan test hesabı |
| `E2E_PARTICIPANT_EMAIL` / `E2E_PARTICIPANT_PASSWORD` | Sıradan katılımcı hesabı (yoksa yetki testi atlanır) |

## Çalıştırma

```bash
npm run dev            # ayrı bir terminalde (localhost'ta test ediyorsan)
npm run test:e2e       # tüm E2E testleri
npx playwright test --ui          # testleri adım adım izleyerek çalıştır
npx playwright show-report        # son çalışmanın raporu
```

## Kurallar

- Dosya adı `*.e2e.ts` ile biter (Vitest `*.test.ts` dosyalarını çalıştırır, karışmasın).
- Her test adı hangi AC'yi denediğini yazar. Kırmızı test = karşılanmayan AC.
- Bilinen bir eksik yüzünden kırmızı kalan test, başında `BİLİNEN EKSİK` notu taşır.
- Testin oluşturduğu kayıtlar test sonunda silinir (yarıda kesilirse aşağıdaki "Artık kayıtları temizleme" bölümüne bak).
- Sabit bekleme (`waitForTimeout`) kullanılmaz.

## Testler

| Dosya | Task | Not |
|---|---|---|
| `donem-olustur.e2e.ts` | T1.1.1-01 Manuel dönem oluşturma | US 1.1.5 AC2 (varsayılan bitiş) henüz kodda yok; o test `test.fixme` ile atlanır |

## Artık kayıtları temizleme

Testler ortak dev veritabanına yazar. Oluşturdukları dönemler, dosyadaki bütün testler bitince (`afterAll`) silinir. Test yarıda kesilirse (`Ctrl + C`, çökme, bilgisayarın kapanması) bu adım çalışmaz ve dönem veritabanında **kalır**. Kalan dönem, aynı sprint ve ekiple bir sonraki çalıştırmada çakışma verir; testler o kombinasyonu atlayıp boş olanı arar, boş kombinasyon kalmazsa "Boş sprint + ekip kalmadı" hatasıyla durur.

Temizlik için Supabase → SQL Editor'da önce kontrol et, sonra sil. Sorgu yalnızca test hesabının açtığı, adı "Seed" ile başlayan ekiplere ait **taslak** dönemlere dokunur:

```sql
-- 1) Kontrol: silinecek dönemleri listele
select p.id, s.name as sprint, t.name as ekip, p.starts_at, p.created_at
from deg360.periods p
join ortak.sprints s on s.id = p.sprint_id
join ortak.squads t on t.id = p.team_id
where p.status = 'draft'
  and t.name like 'Seed%'
  and p.created_by = (select id from auth.users where email = 'E2E_PROGRAM_EMAIL değeri');

-- 2) Sil (aynı koşullar)
delete from deg360.periods p
using ortak.squads t
where t.id = p.team_id
  and p.status = 'draft'
  and t.name like 'Seed%'
  and p.created_by = (select id from auth.users where email = 'E2E_PROGRAM_EMAIL değeri');
```

Silme "foreign key" hatası verirse döneme elle soru ya da atama eklenmiş demektir; silmeden önce Tech Lead'e sor. Test hesabı elle test için de kullanılıyorsa, silmeden önce 1. sorgunun listesinde kendi elle açtığın dönemler olmadığını kontrol et.
