import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  HAFIZA_ANAHTARLARI, adlariOku, adYaz, gosterimOku, gosterimYaz, hafizayiSil, havuzSayfasiOku, havuzSayfasiYaz,
  programOku, programYaz, zevkOku, zevkYaz,
} from '../lib/hafiza.js'

const kart = (id, ek) => ({ title: `K${id}`, genres: ['Suç'], _tmdbId: id, _mediaType: 'tv', ...ek })
const ham = (ad) => JSON.parse(localStorage.getItem(HAFIZA_ANAHTARLARI[ad]))

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('günün programı', () => {
  it('aynı gün aynı cümlede geri gelir; başka gün ya da cümlede gelmez', () => {
    programYaz(100, 'dizi', [kart(1), kart(2)])
    programYaz(100, 'film', [kart(3)])
    expect(programOku(100, 'dizi').map(k => k._tmdbId)).toEqual([1, 2])
    expect(programOku(100, 'film').map(k => k._tmdbId)).toEqual([3])
    expect(programOku(101, 'dizi')).toBeNull()
    expect(programOku(100, 'baska')).toBeNull()
  })

  it('yeni gün yazılınca eski gün silinir, kayıt sayısı sınırlıdır', () => {
    programYaz(100, 'dizi', [kart(1)])
    for (let i = 0; i < 20; i++) programYaz(101, `c${i}`, [kart(i + 1)])
    expect(ham('program').gun).toBe(101)
    expect(Object.keys(ham('program').kayitlar)).toHaveLength(12)
    expect(programOku(101, 'c19')).not.toBeNull()
  })

  it('platform bilgisi eskiyebilir, saklanandan okunmaz', () => {
    programYaz(100, 'dizi', [kart(1, { platforms: ['Netflix'] })])
    expect(programOku(100, 'dizi')[0].platforms).toEqual([])
  })

  it.each([
    ['kartsız', { gun: 100, kayitlar: { dizi: [] } }],
    ['bozuk kart', { gun: 100, kayitlar: { dizi: [kart(1), { title: 5 }] } }],
    ['yol enjeksiyonu', { gun: 100, kayitlar: { dizi: [kart('../x')] } }],
    ['dizi yerine metin', { gun: 100, kayitlar: { dizi: 'x' } }],
    ['kayitlar yok', { gun: 100 }],
    ['kök dizi', [1, 2]],
  ])('şekli tutmayan kayıt yok sayılır: %s', (_ad, deger) => {
    localStorage.setItem(HAFIZA_ANAHTARLARI.program, JSON.stringify(deger))
    expect(programOku(100, 'dizi')).toBeNull()
  })
})

describe('gösterim günlüğü', () => {
  it('son iki farklı günü tutar', () => {
    gosterimYaz(['a'], 100)
    gosterimYaz(['a'], 100)
    expect(gosterimOku()).toEqual({ a: [null, 100] })
    gosterimYaz(['a', 'b'], 103)
    expect(gosterimOku()).toEqual({ a: [100, 103], b: [null, 103] })
  })

  it('14 günden eski ve ileri tarihli kayıt budanır', () => {
    gosterimYaz(['eski'], 100)
    gosterimYaz(['sinirda'], 101)
    gosterimYaz(['ileri'], 500)
    localStorage.setItem(HAFIZA_ANAHTARLARI.gosterim, JSON.stringify({ eski: [null, 100], sinirda: [null, 101], ileri: [null, 500] }))
    gosterimYaz(['yeni'], 115)
    expect(Object.keys(gosterimOku()).sort()).toEqual(['sinirda', 'yeni'])
  })

  it('bozuk satırları atlar', () => {
    localStorage.setItem(HAFIZA_ANAHTARLARI.gosterim, JSON.stringify({ a: 5, b: [1], c: ['x', 2], d: [null, 100] }))
    expect(gosterimOku()).toEqual({ d: [null, 100] })
  })
})

describe('zevk', () => {
  it('payları ve kayıt kimliklerini saklar, açıklama gibi alanları saklamaz', () => {
    zevkYaz({ profil: { suc: 0.7, dram: 0.3 }, kayitlar: [{ title: 'A', year: '2020', tmdbId: 1, mediaType: 'tv', description: 'uzun', gizli: true }] })
    expect(zevkOku()).toEqual({
      profil: { suc: 0.7, dram: 0.3 },
      kayitlar: [{ title: 'A', year: '2020', tmdbId: 1, mediaType: 'tv', gizli: true }],
    })
  })

  it('boş ve bozuk içerik profilsiz sayılır', () => {
    expect(zevkOku()).toEqual({ profil: null, kayitlar: [] })
    localStorage.setItem(HAFIZA_ANAHTARLARI.profil, JSON.stringify({ paylar: { suc: 'çok', dram: 7 }, kayitlar: [null, 3, {}] }))
    expect(zevkOku()).toEqual({ profil: null, kayitlar: [] })
  })
})

describe('havuz sayfa sayısı ve adlar', () => {
  it('yalnız geçerli sayfa sayısı okunur, TMDB tavanına kırpılır', () => {
    havuzSayfasiYaz('a', 1001)
    expect(havuzSayfasiOku('a')).toBe(500)
    localStorage.setItem(HAFIZA_ANAHTARLARI.havuz, JSON.stringify({ a: -1, b: 2.5, c: '7' }))
    expect(['a', 'b', 'c', 'd'].map(havuzSayfasiOku)).toEqual([null, null, null, null])
  })

  it('adlar sınırlı sayıda tutulur, en eski düşer', () => {
    for (let i = 0; i < 305; i++) adYaz(`tv:${i}`, `Ad ${i}`)
    const adlar = adlariOku()
    expect(Object.keys(adlar)).toHaveLength(300)
    expect(adlar['tv:0']).toBeUndefined()
    expect(adlar['tv:304']).toBe('Ad 304')
  })
})

describe('depo kapalı ya da bozuk', () => {
  it('okuma boş değere düşer, yazma ve silme çökmez', () => {
    for (const m of ['getItem', 'setItem', 'removeItem']) {
      vi.spyOn(Storage.prototype, m).mockImplementation(() => { throw new Error('erişim yok') })
    }
    const uyari = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(programOku(1, 'a')).toBeNull()
    expect(gosterimOku()).toEqual({})
    expect(zevkOku()).toEqual({ profil: null, kayitlar: [] })
    expect(havuzSayfasiOku('a')).toBeNull()
    programYaz(1, 'a', [kart(1)])
    gosterimYaz(['a'], 1)
    hafizayiSil()
    expect(uyari).toHaveBeenCalledTimes(3)
  })

  it('JSON olmayan içerik okunur sayılmaz', () => {
    for (const a of Object.values(HAFIZA_ANAHTARLARI)) localStorage.setItem(a, '{yarım')
    expect(programOku(1, 'a')).toBeNull()
    expect(gosterimOku()).toEqual({})
    expect(adlariOku()).toEqual({})
  })
})

it('hafizayiSil yalnız keşif hafızasını siler', () => {
  Object.values(HAFIZA_ANAHTARLARI).forEach(a => localStorage.setItem(a, '{}'))
  localStorage.setItem('streamtr-favorites', '[]')
  localStorage.setItem('streamtr-theme', 'neon')
  hafizayiSil()
  expect(Object.keys(localStorage).sort()).toEqual(['streamtr-favorites', 'streamtr-theme'])
})
