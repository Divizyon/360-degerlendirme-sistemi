# 🔄 360° Değerlendirme

> **Divizyon x Zerotoone Yazılım Geliştirme Programı** kapsamında oluşturulmuştur.

Divizyon gelişim programındaki katılımcıların gelişimini **ortak kriterlerle** toplayan, rol bazlı bir web uygulaması. Her sprint sonunda değerlendirme altı ilişkiden gelir: öz, akran, mentor → üye, üye → mentor, program ekibi → üye ve üye → program ekibi. Akran ve üyelerin mentor ile program ekibi hakkındaki değerlendirmeleri anonimdir.

## Gereksinimler

- Node.js 26 (sürüm `.nvmrc` dosyasında yazılı; nvm kullanıyorsan `nvm use`)
- npm

## Kurulum ve çalıştırma

```bash
npm install
cp .env.example .env.local   # değerleri DevOps'tan al; bu dosya commit'lenmez
npm run dev
```

Ardından tarayıcıda http://localhost:3000 adresini aç.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusunu başlatır |
| `npm run build` | Üretim derlemesi oluşturur |
| `npm run start` | Derlenmiş uygulamayı çalıştırır (önce `build` gerekir) |
| `npm run lint` | ESLint ile kodu denetler |
| `npm run typecheck` | Next tiplerini üretir ve TypeScript tip kontrolü yapar (`next typegen && tsc --noEmit`) |
| `npm test` | Vitest testlerini bir kez çalıştırır |
| `npm run test:e2e` | Playwright uçtan uca testleri (kurulum: [tests/e2e/README.md](tests/e2e/README.md)) |
| `npm run db:types` | `src/types/database.ts` dosyasını Supabase CLI ile yeniden üretir |

## Katkı

Adım adım akış ve CI kırmızıysa ne yapılacağı: [CONTRIBUTING.md](CONTRIBUTING.md). Dal, PR, ortam ve commit kurallarının ayrıntısı: [docs/devops.md](docs/devops.md). Güvenlik açığı ya da sızan anahtar: [SECURITY.md](SECURITY.md).

## Teknoloji

Next.js 16 (App Router), TypeScript, Supabase (PostgreSQL, Auth, Storage), Tailwind CSS 4 + shadcn/ui, React Hook Form + Zod, Vitest, Playwright. Kararların gerekçesi: [docs/adr](docs/adr).

## Notlar

- Klasör yapısı ve veri erişimi kuralları [ADR-0013](docs/adr/0013-klasor-yapisi-veri-erisimi-hata-yukleme.md)'tedir; özeti [AGENTS.md](AGENTS.md) → Klasör yapısı.
- [AGENTS.md](AGENTS.md) proje kurallarıdır; kod yazan yapay zekâ araçları da bunu okur. En üstteki Next.js bloğunu `next dev` ekler, gerisi elle yazılır.

## Lisans

MIT — ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
