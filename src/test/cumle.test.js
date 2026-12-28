import { cumleDuzMetni } from '../components/bant/CumleMetni.jsx'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  VARSAYILAN_CUMLE, YUVALAR, KOSUL_YUVALARI, cumleAnahtari, etkinKosullar, ilkCumle, kacisMetni,
  kalanYuvalar, kosulCikar, neOku, neYaz, secenekler, yuvaMetni,
} from '../lib/cumle.js'
import { COUNTRIES } from '../constants/countries.js'
import { ALL_PLATFORMS } from '../constants/index.js'
import { GENRE_KEYS } from '../lib/genres.js'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('yuva tabloları', () => {
  it('her ülkenin, her türün ve her platform id\'sinin karşılığı var', () => {
    expect(YUVALAR.ulke.secenekler.map(s => s.deger).sort()).toEqual(COUNTRIES.map(c => c.code).sort())
    expect(YUVALAR.tur.secenekler.map(s => s.deger)).toEqual(GENRE_KEYS)
    const platformlar = new Set(ALL_PLATFORMS.map(p => p.id))
    for (const s of YUVALAR.platform.secenekler) expect(platformlar.has(s.deger), s.deger).toBe(true)
  })

  it('koşul metinlerinin hepsi tam yan cümledir', () => {
    for (const yuva of ['platform', 'ulke', 'yil', 'tur']) {
      for (const s of YUVALAR[yuva].secenekler) expect(s.metin).toMatch(/ olsun$/)
    }
    expect(yuvaMetni('ulke', 'TR')).toBe('yerli olsun')
    expect(yuvaMetni('ulke', 'SE')).toBe("İsveç'ten olsun")
    expect(yuvaMetni('his', null)).toBe('ne hissettirirse hissettirsin')
    expect(yuvaMetni('gundem', true)).toBe('bu hafta konuşulsun')
  })

  it('dizi cümlesinde TMDB karşılığı olmayan türler sunulmaz', () => {
    const turler = (ne) => secenekler('tur', { ...VARSAYILAN_CUMLE, ne }).map(s => s.deger)
    for (const t of ['korku', 'gerilim', 'romantik', 'tarih', 'muzik']) {
      expect(turler('dizi')).not.toContain(t)
      expect(turler('film')).toContain(t)
      expect(turler('ikisi')).toContain(t)
    }
  })
})

describe('koşullar', () => {
  const cumle = { ...VARSAYILAN_CUMLE, his: 'ger', platform: 'Netflix', sirala: 'puan' }

  it('etkin ve kalan yuvalar birbirini tamamlar; ne ve sirala koşul değildir', () => {
    expect(etkinKosullar(VARSAYILAN_CUMLE)).toEqual([])
    expect(etkinKosullar(cumle)).toEqual([
      { yuva: 'his', deger: 'ger', metin: 'beni gersin' },
      { yuva: 'platform', deger: 'Netflix', metin: "Netflix'te olsun" },
    ])
    expect([...etkinKosullar(cumle).map(k => k.yuva), ...kalanYuvalar(cumle)].sort()).toEqual([...KOSUL_YUVALARI].sort())
  })

  it('koşul çıkarma ne ve sıralamayı korur, cümleyi değiştirmez', () => {
    expect(kosulCikar(cumle, 'his')).toEqual({ ...cumle, his: null })
    expect(kosulCikar({ ...cumle, ne: 'film', gundem: true }, 'hepsi')).toEqual({ ...VARSAYILAN_CUMLE, ne: 'film', sirala: 'puan' })
    expect(kosulCikar(cumle, 'ne')).toBe(cumle)
    expect(cumle.his).toBe('ger')
  })

  it('kaçış metni hangi koşulun çıkacağını ve kaç yapım geleceğini söyler', () => {
    expect(kacisMetni(cumle, { kosul: 'platform', sayi: 1270 })).toBe('"Netflix\'te olsun" koşulunu çıkar, 1.270 yapım gelsin')
    expect(kacisMetni(cumle, { kosul: 'hepsi', sayi: 769 })).toBe('Koşulların hepsini çıkar, 769 yapım gelsin')
    expect(kacisMetni(cumle, { kosul: 'platform', sayi: 40, enAz: true })).toBe('"Netflix\'te olsun" koşulunu çıkar, en az 40 yapım gelsin')
    expect(kacisMetni(cumle, null)).toBe('')
  })

  it('anahtar sıralamadan bağımsız, koşullara ve animasyona duyarlı', () => {
    expect(cumleAnahtari(cumle)).toBe(cumleAnahtari({ ...cumle, sirala: 'yeni' }))
    expect(cumleAnahtari(cumle)).not.toBe(cumleAnahtari({ ...cumle, his: null }))
    expect(cumleAnahtari(cumle)).not.toBe(cumleAnahtari(cumle, { animasyon: true }))
  })
})

describe('hatırlanan dizi/film seçimi', () => {
  it('yalnız ne hatırlanır', () => {
    neYaz('film')
    expect(ilkCumle()).toEqual({ ...VARSAYILAN_CUMLE, ne: 'film' })
  })

  it('bozuk değer ve kapalı depo varsayılana düşer', () => {
    localStorage.setItem('streamtr-ne', 'belgesel')
    expect(neOku()).toBe('dizi')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('kapalı') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('dolu') })
    const uyari = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(neOku()).toBe('dizi')
    expect(() => neYaz('film')).not.toThrow()
    expect(uyari).toHaveBeenCalled()
  })
})

describe('telefonun tek satırı', () => {
  it('seçilmemiş hissi yazmaz, seçilmiş koşulları yazar', () => {
    const cumle = { ...VARSAYILAN_CUMLE, platform: 'TV+' }
    expect(cumleDuzMetni(VARSAYILAN_CUMLE)).toBe('Bu akşam bir dizi istiyorum.')
    expect(cumleDuzMetni(cumle)).toBe("Bir dizi, Turkcell TV+'ta olsun.")
    expect(cumleDuzMetni({ ...cumle, his: 'ger' })).toBe("Bir dizi, beni gersin, Turkcell TV+'ta olsun.")
  })

  it('kısa biçim her "ne" değerinde büyük harfle başlar, koşulsuz cümle tam kalır', () => {
    const kisa = (ne, ek) => cumleDuzMetni({ ...VARSAYILAN_CUMLE, ne, ...ek })
    expect(YUVALAR.ne.secenekler.map(s => kisa(s.deger, { his: 'ger', platform: 'Netflix' }))).toEqual([
      "Bir dizi, beni gersin, Netflix'te olsun.",
      "Bir film, beni gersin, Netflix'te olsun.",
      "Dizi ya da film, beni gersin, Netflix'te olsun.",
    ])
    expect(kisa('ikisi')).toBe('Bu akşam dizi ya da film istiyorum.')
    expect(kisa('film', { gundem: true })).toBe('Bir film, bu hafta konuşulsun.')
    expect(kisa('dizi', { sirala: 'puan' })).toBe('Bu akşam bir dizi istiyorum.')
  })
})
