// ── Cihazdaki keşif hafızası (localStorage) ──────────────────────────────────
// Depo kapalı, dolu ya da içi bozuk olabilir: okuma boş değere düşer, yazma
// başarısız olursa site hafızasız çalışır. Eski içerik burada budanır.

import { isValidTmdbRef } from './tmdb.js'
import { EN_UZUN_DINLENME } from './program.js'

export const HAFIZA_ANAHTARLARI = {
  profil:   'streamtr-profil',
  program:  'streamtr-program',
  gosterim: 'streamtr-gosterim',
  havuz:    'streamtr-havuz', // src/erken.js de okur
  adlar:    'streamtr-adlar',
}

const PROGRAM_KAYIT_SINIRI = 12
const HAVUZ_KAYIT_SINIRI = 60
const AD_KAYIT_SINIRI = 300
const EN_FAZLA_SAYFA = 500 // TMDB discover tavanı

const LISTE_KAYIT_SINIRI = 500

const duzNesne = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

function oku(ad) {
  try {
    return duzNesne(JSON.parse(localStorage.getItem(HAFIZA_ANAHTARLARI[ad]) || '{}'))
  } catch {
    return {}
  }
}

function yaz(ad, deger) {
  try {
    localStorage.setItem(HAFIZA_ANAHTARLARI[ad], JSON.stringify(deger))
  } catch (e) {
    console.warn('Keşif hafızası yazılamadı:', e?.message || e)
  }
}

const sonKayitlar = (nesne, sinir) => Object.fromEntries(Object.entries(nesne).slice(-sinir))

// Anahtarı sona taşır: sınır aşılınca en eski yazılan düşer.
function sonaEkle(nesne, anahtar, deger, sinir) {
  const { [anahtar]: _, ...kalan } = nesne
  return sonKayitlar({ ...kalan, [anahtar]: deger }, sinir)
}

// ── Zevk: { paylar: { tür: pay }, kayitlar: [listelerdeki yapım] } ────────────
// Giriş yapmış kullanıcının listeleri buluttan geç gelir; ilk ekran son bilinen
// profille kurulur. Kayıtların yalnız kimliği saklanır: listedeki yapım programa
// girmesin, "bana göre değil" denen hiç görünmesin.
export function zevkOku() {
  const { paylar, kayitlar } = oku('profil')
  const gecerli = Object.entries(duzNesne(paylar)).filter(([, pay]) => Number.isFinite(pay) && pay > 0 && pay <= 1)
  return {
    profil: gecerli.length ? Object.fromEntries(gecerli) : null,
    kayitlar: Array.isArray(kayitlar) ? kayitlar.filter(k => typeof duzNesne(k).title === 'string') : [],
  }
}

export function zevkYaz({ profil, kayitlar }) {
  yaz('profil', {
    paylar: profil ?? {},
    kayitlar: kayitlar.slice(0, LISTE_KAYIT_SINIRI).map(k => ({
      title: k.title, originalTitle: k.originalTitle, year: k.year,
      tmdbId: k.tmdbId, mediaType: k.mediaType, gizli: Boolean(k.gizli),
    })),
  })
}

// ── Günün programı: { gun, kayitlar: { cümleAnahtarı: [kart] } } ──────────────
const gecerliKart = (k) =>
  Boolean(k && typeof k.title === 'string' && isValidTmdbRef(k._tmdbId, k._mediaType) && Array.isArray(k.genres))

export function programOku(gun, anahtar) {
  const { gun: kayitGunu, kayitlar } = oku('program')
  const kartlar = kayitGunu === gun ? duzNesne(kayitlar)[anahtar] : null
  if (!Array.isArray(kartlar) || kartlar.length === 0 || !kartlar.every(gecerliKart)) return null
  return kartlar.map(k => ({ ...k, platforms: [], cast: [], reviews: [] }))
}

export function programYaz(gun, anahtar, kartlar) {
  const eski = oku('program')
  const kayitlar = eski.gun === gun ? duzNesne(eski.kayitlar) : {}
  yaz('program', { gun, kayitlar: sonaEkle(kayitlar, anahtar, kartlar, PROGRAM_KAYIT_SINIRI) })
}

// ── Gösterim günlüğü: { yapım: [öncekiGün|null, sonGün] } ─────────────────────
const gunMu = (v) => Number.isInteger(v)

export function gosterimOku() {
  return Object.fromEntries(Object.entries(oku('gosterim')).filter(([, k]) =>
    Array.isArray(k) && k.length === 2 && gunMu(k[1]) && (k[0] === null || gunMu(k[0]))))
}

export function gosterimYaz(anahtarlar, gun) {
  // İleri tarihli kayıt cihaz saatinin düzeltildiğini gösterir; o da düşer.
  const gunluk = Object.fromEntries(Object.entries(gosterimOku())
    .filter(([, [, son]]) => son <= gun && gun - son <= EN_UZUN_DINLENME))
  for (const k of anahtarlar) {
    const [onceki, son] = gunluk[k] ?? [null, null]
    gunluk[k] = son === gun ? [onceki, son] : [son, gun]
  }
  yaz('gosterim', gunluk)
}

// ── Havuz sayfa sayıları: { kaynakAnahtarı: sayfa } ───────────────────────────
export function havuzSayfasiOku(anahtar) {
  const sayfa = oku('havuz')[anahtar]
  return Number.isInteger(sayfa) && sayfa > 0 && sayfa <= EN_FAZLA_SAYFA ? sayfa : null
}

export function havuzSayfasiYaz(anahtar, sayfa) {
  yaz('havuz', sonaEkle(oku('havuz'), anahtar, Math.min(sayfa, EN_FAZLA_SAYFA), HAVUZ_KAYIT_SINIRI))
}

// ── Düzeltilmiş adlar: { "tv:123": "English Title" } ──────────────────────────
export function adlariOku() {
  return Object.fromEntries(Object.entries(oku('adlar')).filter(([, ad]) => typeof ad === 'string' && ad))
}

export function adYaz(anahtar, ad) {
  yaz('adlar', sonaEkle(oku('adlar'), anahtar, ad, AD_KAYIT_SINIRI))
}

export function hafizayiSil() {
  try {
    Object.values(HAFIZA_ANAHTARLARI).forEach(a => localStorage.removeItem(a))
  } catch (e) {
    console.warn('Keşif hafızası silinemedi:', e?.message || e)
  }
}
