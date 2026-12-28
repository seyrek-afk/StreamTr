// ── Latin harfi içermeyen başlık ─────────────────────────────────────────────
// Türkçe çevirisi olmayan yapımda TMDB özgün adı döndürür ("그대에게 드림").
// Yalnız bu kartlar için İngilizce ad istenir. Sonuç cihazda saklanır ki
// sonraki açılışta özgün ad bir an görünüp değişmesin.

import { adlariOku, adYaz } from './hafiza.js'
import { platformKey } from './platforms.js'
import { isValidTmdbRef } from './tmdb.js'
import { sirayla, tmdbJson } from './tmdbIstek.js'

const TMDB_BASE = 'https://api.themoviedb.org/3'

// "1917" ve "86" harfsizdir, düzeltme gerekmez.
export const okunmazBaslik = (baslik) => /\p{L}/u.test(baslik ?? '') && !/\p{Script=Latin}/u.test(baslik)

let adlar = null
const bilinenler = () => (adlar ??= new Map(Object.entries(adlariOku())))

export function adOnbelleginiTemizle() {
  adlar = null
}

const duzeltilecek = (item) =>
  okunmazBaslik(item?.title) && isValidTmdbRef(item._tmdbId, item._mediaType)

// Bilinen adları yerleştirir; değişen yoksa dizinin KENDİSİNİ döndürür.
export function adlariYerlestir(items) {
  if (!Array.isArray(items)) return items
  let degisti = false
  const sonuc = items.map(item => {
    const ad = duzeltilecek(item) ? bilinenler().get(platformKey(item)) : null
    if (!ad) return item
    degisti = true
    return { ...item, title: ad }
  })
  return degisti ? sonuc : items
}

export async function adlariGetir(items, { signal, geldi } = {}) {
  const apiKey = import.meta.env?.VITE_TMDB_KEY
  if (!apiKey) return
  const eksik = (items ?? []).filter(i => duzeltilecek(i) && !bilinenler().has(platformKey(i)))
  await sirayla(eksik, async (item) => {
    const url = `${TMDB_BASE}/${item._mediaType}/${item._tmdbId}?language=en-US&api_key=${apiKey}`
    const json = await tmdbJson(url, { signal })
    const ad = json.title || json.name
    // İngilizcesi de yoksa TMDB yine özgün adı verir; boş kayıt yeniden sormayı önler.
    const okunur = ad && !okunmazBaslik(ad) ? ad : ''
    bilinenler().set(platformKey(item), okunur)
    if (!okunur) return
    adYaz(platformKey(item), okunur)
    geldi?.()
  }, { signal, eszaman: 4 })
}
