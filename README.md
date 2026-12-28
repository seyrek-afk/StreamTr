# VizyonRadar

Türkiye'deki platformlarda yayında olan dizi ve filmlerden her gün yeni bir program çıkaran keşif sitesi. Ne istediğini bir
cümleyle söylersin: "Bu akşam bir dizi istiyorum, beni gersin, Netflix'te olsun."

Ürün tanımı [`PRODUCT.md`](PRODUCT.md), tasarım kuralları [`DESIGN.md`](DESIGN.md) içindedir.

Depo, klasör ve paket adı ile cihazdaki kayıt anahtarları eski adı (`streamtr`) taşır; değiştirmek kullanıcıların listelerini
görünmez kılardı.

## Kurulum

```bash
npm install
npm run dev       # http://localhost:3001
npm test
npm run build
```

`.env` dosyasında `VITE_TMDB_KEY` gerekir. Giriş ve cihazlar arası listeler için `VITE_SUPABASE_URL` ve
`VITE_SUPABASE_ANON_KEY` isteğe bağlıdır; bkz. [`supabase/SETUP.md`](supabase/SETUP.md).

## Yapı

```
src/
├── App.jsx               görünümler, bant rengi, kalıcı tercihler
├── erken.js              ana paket inmeden ilk istekleri atan betik
├── components/
│   ├── bant/             cümle, tepsi, Listem cümlesi
│   ├── Kesif.jsx         günün programı, raflar, ızgara
│   ├── Listem.jsx        öneriler ve üç liste
│   ├── AramaKatmani.jsx  adla ve tarifle arama
│   └── DetailOverlay.jsx yapım ayrıntısı
├── hooks/useKesif.js     cümleden veriye
└── lib/                  cümle tablosu, sorgu, program, his kuralları, bant rengi
```

## Veri

Yapım bilgileri ve puanlar [TMDB](https://www.themoviedb.org/), platform bilgisi JustWatch kaynaklıdır.
This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.

## Bakım — Supabase keep-alive

Supabase ücretsiz planı, **7 gün** istek almayan projeyi duraklatır; giriş ve favoriler
çalışmaz olur. `.github/workflows/supabase-keepalive.yml` her gün projeye tek bir hafif
istek atarak bunu engeller.

```bash
npm run keepalive     # aynı pingi elle at (.env değerlerini kullanır)
```

Kurulum (SQL fonksiyonu + GitHub secret'ları) için: [`supabase/SETUP.md`](supabase/SETUP.md) → **8) Projenin uyumasını engelle**.
