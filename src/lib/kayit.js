// ── Kayıt kimliği ve çift kayıtların birleşmesi ──────────────────────────────
// Aynı yapım listelerde iki kez durabiliyor: biri eski yerel veriden (yalnız
// başlık), öteki TMDB'den. Veri silinmez; görüntüde tek kayıt olur.

import { titleKeys } from './recommend.js'

export function favKey(item) {
  if (!item) return ''
  const tmdbId    = item._tmdbId    ?? item.tmdbId
  const mediaType = item._mediaType ?? item.mediaType
  if (tmdbId) return `tmdb:${mediaType || 'x'}:${tmdbId}`
  return `title:${item.title || ''}:${item.year || ''}`
}

// Kayıt kendi anahtarını taşır, kart taşımaz.
const tmdbKimligi = (item) => {
  const anahtar = item.key ?? favKey(item)
  return anahtar.startsWith('tmdb:') ? anahtar : null
}

// Kayıtları yapım başına gruplar ve bir yapımın grubunu bulur.
// İki tarafta da TMDB kimliği varsa kimlik konuşur: aynı yıl aynı adlı iki
// farklı film (ya da dizi ile film) birleşmez. Yoksa başlık ve yıl.
export function kayitDizini(kayitlar) {
  const gruplar = []
  const baslikla = new Map()
  const kimlikle = new Map()

  const bul = (item) => {
    const kimlik = tmdbKimligi(item)
    if (kimlik && kimlikle.has(kimlik)) return kimlikle.get(kimlik)
    for (const baslik of titleKeys(item)) {
      const grup = (baslikla.get(baslik) ?? []).find(g => !kimlik || !g.some(tmdbKimligi))
      if (grup) return grup
    }
    return null
  }

  for (const kayit of kayitlar) {
    let grup = bul(kayit)
    if (!grup) gruplar.push(grup = [])
    grup.push(kayit)
    const kimlik = tmdbKimligi(kayit)
    if (kimlik) kimlikle.set(kimlik, grup)
    for (const baslik of titleKeys(kayit)) {
      const ayniAdlilar = baslikla.get(baslik) ?? []
      if (!ayniAdlilar.includes(grup)) baslikla.set(baslik, [...ayniAdlilar, grup])
    }
  }
  return { gruplar, bul }
}

export function kayitSuzgeci(kayitlar) {
  const { bul } = kayitDizini(kayitlar)
  return (item) => bul(item) !== null
}
