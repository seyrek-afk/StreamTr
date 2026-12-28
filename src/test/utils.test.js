import { describe, it, expect } from 'vitest'
import { buildTrendReason, fmtCount, puanMetni } from '../lib/cards.js'

describe('fmtCount', () => {
  it.each([[0, '—'], [null, '—'], [undefined, '—'], [1, '1'], [999, '999'], [-5, '-5']])('%s → %s', (n, metin) => {
    expect(fmtCount(n)).toBe(metin)
  })
  it.each([[1000, '1.0k'], [1500, '1.5k'], [999_999, '1000.0k'], [1_000_000, '1.0M'], [2_500_000, '2.5M']])('%s → %s', (n, metin) => {
    expect(fmtCount(n)).toBe(metin)
  })
})

describe('puanMetni', () => {
  it('Türkçe ondalıkla ve tek haneyle yazar; puansız yapımda boştur', () => {
    expect(puanMetni(8.5)).toBe('8,5')
    expect(puanMetni(8)).toBe('8,0')
    expect(puanMetni('7.94')).toBe('7,9')
    for (const yok of [null, undefined, 0, '—']) expect(puanMetni(yok)).toBe('')
  })
})

describe('buildTrendReason', () => {
  const once = (gun) => new Date(Date.now() - gun * 86_400_000).toISOString().slice(0, 10)
  const neden = (item, sira = 50) => buildTrendReason({ vote_count: 100, popularity: 50, ...item }, sira, true)

  it.each([[1, 'Bu hafta yayınlandı'], [10, 'Bu ay çıktı'], [45, 'Son 3 ayın gözde yapımı']])('%s gün önce çıkan: %s', (gun, metin) => {
    expect(neden({ release_date: once(gun) })).toBe(metin)
  })
  it.each([[3, 'TMDB haftalık trendin zirvesi'], [10, 'Bu haftanın top 10 yapımı'], [25, 'Bu hafta yoğun ilgi gören yapım']])('%s. sıra: %s', (sira, metin) => {
    expect(neden({}, sira)).toBe(metin)
  })
  it('hiçbir gerekçe yoksa sırayı söyler', () => {
    expect(neden({}, 26)).toBe('TMDB haftalık trendinde 26. sırada')
  })
  it('dizide first_air_date okunur', () => {
    expect(buildTrendReason({ first_air_date: once(1) }, 50, false)).toBe('Bu hafta yayınlandı')
  })
  it('en çok üç gerekçe, virgülle; verisi olmayan "sosyal medya" iddiası yok', () => {
    const metin = neden({ release_date: once(1), vote_count: 10_000, popularity: 1500 }, 1)
    expect(metin).toBe('Bu hafta yayınlandı, TMDB haftalık trendin zirvesi, 10.0k oy topladı')
    expect(neden({ popularity: 1500 })).toBe("TMDB'de en çok bakılanlardan")
  })
})
