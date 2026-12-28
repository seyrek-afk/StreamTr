import { describe, it, expect, beforeEach } from 'vitest'
import { fillFromCache, platformAdi, platformKey, providerCache } from '../lib/platforms.js'

describe('fillFromCache', () => {
  const kart = (id, platforms = []) => ({ _tmdbId: id, _mediaType: 'tv', platforms })

  beforeEach(() => providerCache.clear())

  it('önbellekteki platformları doldurur', () => {
    const k = kart(1)
    providerCache.set(platformKey(k), ['Netflix'])
    expect(fillFromCache([k])[0].platforms).toEqual(['Netflix'])
  })

  // Yeni dizi döndürmek her render'da referans değiştirip gereksiz yeniden
  // çizime yol açar; değişiklik yoksa GİRDİNİN KENDİSİ dönmeli.
  it('değişiklik yoksa aynı dizi referansını döndürür', () => {
    const liste = [kart(1)]
    expect(fillFromCache(liste)).toBe(liste)
  })

  it('zaten platformu olan kartı ezmez', () => {
    const k = kart(1, ['Prime'])
    providerCache.set(platformKey(k), ['Netflix'])
    expect(fillFromCache([k])[0].platforms).toEqual(['Prime'])
  })

  it('tmdb kimliği olmayan kayıtta çökmez', () => {
    const liste = [{ platforms: [] }]
    expect(fillFromCache(liste)).toBe(liste)
  })

  it('boş ve dizi olmayan girdide girdiyi aynen döndürür', () => {
    expect(fillFromCache([])).toEqual([])
    expect(fillFromCache(undefined)).toBeUndefined()
  })
})

describe('platformAdi', () => {
  it('kullanıcıya görünen adı verir, tanımadığını olduğu gibi yazar', () => {
    expect(platformAdi('Amazon Prime')).toBe('Prime Video')
    expect(platformAdi('Bilinmeyen Servis')).toBe('Bilinmeyen Servis')
  })
})
