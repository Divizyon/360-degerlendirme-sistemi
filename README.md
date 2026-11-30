# 🔄 360° Değerlendirme

> **Divizyon x Zerotoone Yazılım Geliştirme Programı** kapsamında oluşturulmuştur.

Başlangıçtan program sonuna kadar gelişimi **ortak kriterlerle** toplayan, rol bazlı bir değerlendirme sistemi. Her sprint sonunda gelişimi dört açıdan görürüz: öz, akran, proje ve yönetici değerlendirmesi.

## Gereksinimler

- Node.js 26 (sürüm `.nvmrc` dosyasında yazılı; nvm kullanıyorsan `nvm use`)
- npm

## Kurulum ve çalıştırma

```bash
npm install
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
| `npm run test` | Vitest testlerini bir kez çalıştırır |

## Katkı

Dal adı, PR süreci, CI, ortamlar ve commit mesajı kuralları için [docs/devops.md](docs/devops.md) dosyasına bak.

## Teknoloji

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, ESLint, Vitest

## Notlar

- Klasör yapısı bir ADR ile belirlenecek (`docs/adr`). Şimdilik kod `src/app` ve `src/lib` altında.
- `AGENTS.md` dosyasını Next.js (`next dev`) otomatik oluşturur.

## Lisans

MIT — ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
