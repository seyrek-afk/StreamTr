import { describe, it, expect } from 'vitest'
import { kaynaklar, kaynakUrl, yerelUyar } from '../lib/sorgu.js'
import { HIS_KURALLARI, hisUyar, turDallari } from '../lib/his.js'
import { VARSAYILAN_CUMLE } from '../lib/cumle.js'

const SIMDI = new Date(2026, 11, 27, 12)
const kur = (ek, secenek = {}) => kaynaklar({ ...VARSAYILAN_CUMLE, ...ek }, { simdi: SIMDI, ...secenek })
const p = (kaynak) => Object.fromEntries(new URL(kaynakUrl(kaynak, 1, 'k')).searchParams)

describe('taban sorgusu', () => {
  it('dizi: abonelikle izlenen, oy ve puan tabanı, animasyon ve çocuk hariç', () => {
    const [k, ...baska] = kur({})
    expect(baska).toEqual([])
    expect(p(k)).toEqual({
      language: 'tr-TR', page: '1', api_key: 'k', watch_region: 'TR', with_watch_monetization_types: 'flatrate',
      without_genres: '16,10762', 'vote_count.gte': '150', 'vote_average.gte': '7.4', sort_by: 'vote_count.desc',
    })
  })

  it('film tabanı ve animasyon tercihi', () => {
    expect(p(kur({ ne: 'film' })[0])).toMatchObject({ 'vote_count.gte': '400', 'vote_average.gte': '7', without_genres: '16' })
    expect(p(kur({ ne: 'film' }, { animasyon: true })[0])).not.toHaveProperty('without_genres')
    expect(p(kur({}, { animasyon: true })[0]).without_genres).toBe('10762')
  })

  it('"türü animasyon olsun" gizleme tercihini ezer', () => {
    expect(p(kur({ ne: 'film', tur: 'animasyon' })[0])).toMatchObject({ with_genres: '16' })
    expect(p(kur({ ne: 'film', tur: 'animasyon' })[0])).not.toHaveProperty('without_genres')
  })

  it('dizi ya da film iki kaynaktır ve tek başına cümleyle aynı havuzu paylaşır', () => {
    const ikisi = kur({ ne: 'ikisi' })
    expect(ikisi.map(k => k.medya)).toEqual(['tv', 'movie'])
    expect(ikisi[0].anahtar).toBe(kur({})[0].anahtar)
    expect(ikisi[1].anahtar).toBe(kur({ ne: 'film' })[0].anahtar)
  })

  it('sıralama sunucuda yapılır; tarih alanı medyaya göre', () => {
    expect(p(kur({ sirala: 'puan' })[0]).sort_by).toBe('vote_average.desc')
    expect(p(kur({ sirala: 'yeni' })[0]).sort_by).toBe('first_air_date.desc')
    expect(p(kur({ ne: 'film', sirala: 'yeni' })[0]).sort_by).toBe('primary_release_date.desc')
  })
})

describe('ülke ve platform', () => {
  it('ülke seçiliyken ülke eşikleri; abonelik şartı yalnız platformla gelir', () => {
    const tr = p(kur({ ulke: 'TR' })[0])
    expect(tr).toMatchObject({ with_origin_country: 'TR', 'vote_count.gte': '20', sort_by: 'vote_average.desc' })
    expect(tr).not.toHaveProperty('vote_average.gte')
    expect(tr).not.toHaveProperty('with_watch_monetization_types')
    expect(p(kur({ ulke: 'TR', platform: 'Netflix' })[0])).toMatchObject({
      with_watch_providers: '8', watch_region: 'TR', with_watch_monetization_types: 'flatrate',
    })
  })

  it('Apple TV+ ağ ve stüdyo kimliğiyle sorulur (sağlayıcı 2 kiralama mağazasıdır)', () => {
    expect(p(kur({ platform: 'Apple TV+' })[0])).toMatchObject({ with_networks: '2552' })
    expect(p(kur({ platform: 'Apple TV+', ne: 'film' })[0])).toMatchObject({ with_companies: '194232' })
    expect(p(kur({ platform: 'Apple TV+' })[0])).not.toHaveProperty('with_watch_providers')
  })

  it('kataloğu yerli olan platform ülke eşiğini kullanır; puhutv reklamlıyı da kapsar', () => {
    expect(p(kur({ platform: 'Exxen' })[0])).toMatchObject({ 'vote_count.gte': '20', with_watch_providers: '1791' })
    expect(p(kur({ platform: 'puhutv' })[0]).with_watch_monetization_types).toBe('flatrate|free|ads')
    expect(p(kur({ platform: 'Netflix' })[0])['vote_count.gte']).toBe('150')
  })
})

describe('yıl', () => {
  it('son yıllar bu yıldan geriye altı yıldır', () => {
    expect(p(kur({ yil: 'son' })[0])['first_air_date.gte']).toBe('2021-01-01')
    expect(p(kur({ yil: '1990', ne: 'film' })[0])).toMatchObject({
      'primary_release_date.gte': '1990-01-01', 'primary_release_date.lte': '2009-12-31',
    })
  })

  it('eski hissi yılla kesişir; çelişirse sorgu hiç kurulmaz', () => {
    expect(p(kur({ his: 'eski', yil: '1990', ne: 'film' })[0])['primary_release_date.lte']).toBe('1999-12-31')
    expect(p(kur({ his: 'eski', yil: 'eski', ne: 'film' })[0])['primary_release_date.lte']).toBe('1989-12-31')
    expect(kur({ his: 'eski', yil: 'son' })).toEqual([])
  })
})

describe('his ve tür', () => {
  it('his kuralı tek başına tek kaynaktır; veya dikey çizgiyle gider', () => {
    expect(p(kur({ his: 'ger', ne: 'film' })[0])).toMatchObject({ with_genres: '53|27', without_genres: '16,35,10751,10749' })
    expect(p(kur({ his: 'isit' })[0]).with_genres).toBe('35,18')
    expect(p(kur({ his: 'dusundur', ne: 'film' })[0])).toMatchObject({ without_keywords: '9715,9717' })
    expect(p(kur({ his: 'dusundur', ne: 'film' })[0]).with_keywords.split('|')).toHaveLength(10)
  })

  // TMDB "53|27,80" ifadesini sessizce "53,80" sayıyor (ölçüldü); hiçbir sorguda
  // ikisi birlikte geçmemeli.
  it('hiçbir his + tür birleşiminde virgül ve dikey çizgi karışmaz', () => {
    for (const his of Object.keys(HIS_KURALLARI)) {
      for (const tur of ['aksiyon', 'komedi', 'dram', 'suc', 'gizem', 'gerilim', 'bilimkurgu', 'tarih', 'belgesel']) {
        for (const k of kur({ ne: 'ikisi', his, tur })) {
          const g = k.parametreler.with_genres
          expect(g.includes(',') && g.includes('|'), `${his}+${tur}: ${g}`).toBe(false)
        }
      }
    }
  })

  it('veya kuralı türle birleşince kesişmeyen dallara bölünür', () => {
    const dallar = kur({ ne: 'film', his: 'ger', tur: 'suc' })
    expect(dallar.map(d => d.parametreler.with_genres)).toEqual(['80,53', '80,27'])
    expect(dallar[0].parametreler.without_genres.split(',')).not.toContain('53')
    expect(dallar[1].parametreler.without_genres.split(',')).toContain('53')
    expect(new Set(dallar.map(d => d.anahtar)).size).toBe(2)
  })

  it('tür zaten hissin içindeyse tek dal, hissin hariç tuttuğuysa hiç dal yok', () => {
    expect(kur({ ne: 'film', his: 'ger', tur: 'gerilim' }).map(d => d.parametreler.with_genres)).toEqual(['53'])
    expect(kur({ ne: 'film', his: 'ger', tur: 'komedi' })).toEqual([])
    expect(turDallari({ ve: [35, 18] }, 18)).toEqual([{ ve: [35, 18], veya: [], haric: [] }])
  })

  it('dizi karşılığı olmayan tür: dizide kaynak yok, ikisinde yalnız film', () => {
    expect(kur({ tur: 'korku' })).toEqual([])
    expect(kur({ ne: 'ikisi', tur: 'korku' }).map(k => k.medya)).toEqual(['movie'])
  })
})

describe('aynı koşulların yerel uygulaması (gündem)', () => {
  const film = (ek) => ({ _mediaType: 'movie', _genreIds: [53, 80], _releaseDate: '2024-05-01', platforms: ['Netflix'], ...ek })
  const uyar = (kart, ek, secenek) => yerelUyar(kart, { ...VARSAYILAN_CUMLE, ne: 'ikisi', ...ek }, { simdi: SIMDI, ...secenek })

  it('ne, tür, yıl ve platform', () => {
    expect(uyar(film(), {})).toBe(true)
    expect(uyar(film(), { ne: 'dizi' })).toBe(false)
    expect(uyar(film(), { tur: 'suc' })).toBe(true)
    expect(uyar(film(), { tur: 'komedi' })).toBe(false)
    expect(uyar(film(), { yil: 'son' })).toBe(true)
    expect(uyar(film(), { yil: '2010' })).toBe(false)
    expect(uyar(film({ _releaseDate: null }), { yil: 'son' })).toBe(false)
    expect(uyar(film(), { platform: 'Netflix' })).toBe(true)
    expect(uyar(film(), { platform: 'Mubi' })).toBe(false)
  })

  it('animasyon ve çocuk dizisi', () => {
    const cizgi = film({ _genreIds: [16, 35] })
    expect(uyar(cizgi, {})).toBe(false)
    expect(uyar(cizgi, {}, { animasyon: true })).toBe(true)
    expect(uyar(cizgi, { tur: 'animasyon' })).toBe(true)
    expect(uyar({ ...film(), _mediaType: 'tv', _genreIds: [10762] }, {}, { animasyon: true })).toBe(false)
  })

  it('his: ve, veya, hariç, tarih ve anahtar kelime', () => {
    expect(hisUyar(film(), 'ger')).toBe(true)
    expect(hisUyar(film({ _genreIds: [53, 35] }), 'ger')).toBe(false)
    expect(hisUyar(film({ _genreIds: [35] }), 'isit')).toBe(false)
    expect(hisUyar(film({ _releaseDate: '1999-12-31' }), 'eski')).toBe(true)
    expect(hisUyar(film({ _releaseDate: '2000-01-01' }), 'eski')).toBe(false)
    const bilimKurgu = film({ _genreIds: [878] })
    expect(hisUyar(bilimKurgu, 'dusundur', [4565])).toBe(true)
    expect(hisUyar(bilimKurgu, 'dusundur', [4565, 9715])).toBe(false)
    expect(hisUyar(bilimKurgu, 'dusundur', null)).toBe(false)
    expect(hisUyar(film({ _genreIds: [14] }), 'buyule', null)).toBe(true)
  })
})
