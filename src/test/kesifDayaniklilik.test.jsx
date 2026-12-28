// Keşfin arıza modları ve sınırları. Silinen useStreamData*, reziliyansTamamlama
// ve guvenlikTamamlama testlerindeki değişmezlerin useKesif karşılığı.
// TMDB yanıtı güven sınırının dışındadır; yalnız ağ taklit edilir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { FavoritesProvider } from '../contexts/FavoritesContext.jsx'
import { useKesif } from '../hooks/useKesif.js'
import { gundemAkisi, kesifAkisi } from '../lib/akis.js'
import { VARSAYILAN_CUMLE } from '../lib/cumle.js'
import { HAFIZA_ANAHTARLARI } from '../lib/hafiza.js'
import { favKey } from '../lib/kayit.js'
import { providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => null, isSupabaseConfigured: false }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: null, loading: false }) }))

const ANAHTAR = 'test-anahtari' // vite.config.js
const wrapper = ({ children }) => <FavoritesProvider>{children}</FavoritesProvider>
const cumle = (ek) => ({ ...VARSAYILAN_CUMLE, ...ek })
const kur = (ilk = cumle(), secenek) => renderHook(
  ({ c, s }) => useKesif(c, s), { wrapper, initialProps: { c: ilk, s: secenek } })
const hazir = (r) => waitFor(() => expect(r.result.current.yukleniyor).toBe(false))
const anahtarlar = (kartlar) => kartlar.map(favKey)
const bekle = (ms) => act(() => new Promise(coz => setTimeout(coz, ms)))

const ham = (medya, i, ek) => ({
  id: (medya === 'tv' ? 1 : 2) * 100_000 + i, vote_count: 10_000 - i, vote_average: 7.5 + (i % 10) / 10,
  genre_ids: [[80], [9648], [35]][i % 3],
  ...(medya === 'tv' ? { name: `Dizi ${i}x`, first_air_date: '2020-01-01' } : { title: `Film ${i}x`, release_date: '2020-01-01' }),
  ...ek,
})

const tamam = (json) => ({ ok: true, status: 200, headers: new Headers(), json: async () => json })
const kod = (status) => ({ ok: false, status, headers: new Headers(), json: async () => ({}) })
const NETFLIX = { results: { TR: { flatrate: [{ provider_id: 8, provider_name: 'Netflix' }] } } }

let istekler // bütün fetch URL'leri (string)
const listeIstekleri = () => istekler.filter(u => u.includes('/discover/'))
const platformIstekleri = () => istekler.filter(u => u.includes('/watch/providers'))
const sayfaNo = (u) => Number(new URL(u).searchParams.get('page'))

// ozel(u, opts) bir yanıt (ya da söz) dönerse o kullanılır.
function sahteTmdb({ sayfa = 39, ozel = () => undefined, sonuc } = {}) {
  istekler = []
  vi.stubGlobal('fetch', vi.fn(async (url, opts) => {
    istekler.push(url)
    const u = new URL(url)
    const o = await ozel(u, opts)
    if (o) return o
    if (u.pathname.endsWith('/watch/providers')) return tamam({ results: {} })
    const no = Number(u.searchParams.get('page'))
    const medya = u.pathname.split('/').at(-1)
    const toplamSayfa = typeof sayfa === 'function' ? sayfa(u) : sayfa
    return tamam({
      total_pages: toplamSayfa, total_results: 780,
      results: sonuc ? sonuc(medya, no)
        : no <= toplamSayfa ? Array.from({ length: 20 }, (_, i) => ham(medya, (no - 1) * 20 + i)) : [],
    })
  }))
}

function kapi() {
  let ac
  const soz = new Promise(coz => { ac = coz })
  return { soz, ac }
}

let uyarilar
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 27, 12, 0))
  localStorage.clear()
  istekOnbelleginiTemizle()
  providerCache.clear()
  delete globalThis.__streamtrErken
  uyarilar = vi.spyOn(console, 'warn').mockImplementation(() => {})
  sahteTmdb()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('süre sınırı', () => {
  function sinyaller() {
    const liste = []
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const ctrl = new AbortController()
      liste.push({ ms, ctrl })
      return ctrl.signal
    })
    return liste
  }
  const asili = (_u, opts) => new Promise((_, reddet) => {
    opts.signal.addEventListener('abort', () => reddet(new DOMException('zaman aşımı', 'TimeoutError')), { once: true })
  })

  it('yanıt vermeyen TMDB 10 sn sınırında hataya düşer, yükleme takılı kalmaz', async () => {
    const liste = sinyaller()
    sahteTmdb({ ozel: asili })
    const r = kur()
    await waitFor(() => expect(liste).toHaveLength(5))
    expect(r.result.current.yukleniyor).toBe(true)
    expect(liste.map(s => s.ms)).toEqual([10_000, 10_000, 10_000, 10_000, 10_000])
    await act(async () => { liste.forEach(s => s.ctrl.abort()) })
    await hazir(r)
    expect(r.result.current).toMatchObject({ hata: 'Yapımlar yüklenemedi.', program: [], dahaYukleniyor: false })
  })

  it('tek asılı sayfa programı düşürmez', async () => {
    const liste = sinyaller()
    let n = 0
    sahteTmdb({ ozel: (u, opts) => (++n === 3 ? asili(u, opts) : undefined) })
    const r = kur()
    await waitFor(() => expect(liste).toHaveLength(5))
    await act(async () => { liste.forEach(s => s.ctrl.abort()) })
    await hazir(r)
    expect(r.result.current.hata).toBeNull()
    expect(r.result.current.program).toHaveLength(10)
  })
})

describe('istek sınırları (bozuk ya da düşmanca yanıt)', () => {
  it('total_pages=1e9: 500. sayfanın ötesi istenmez, her "daha fazla" birkaç istektir, tekrar yok', async () => {
    sahteTmdb({ sayfa: 1e9, sonuc: (medya, no) => Array.from({ length: 20 }, (_, i) => ham(medya, (no - 1) * 20 + i)) })
    const r = kur()
    await hazir(r)
    expect(listeIstekleri()).toHaveLength(5)
    for (let i = 0; i < 8; i++) {
      const once = listeIstekleri().length
      await act(() => r.result.current.dahaGoster())
      expect(listeIstekleri().length - once).toBeLessThanOrEqual(3)
    }
    expect(Math.max(...listeIstekleri().map(sayfaNo))).toBeLessThanOrEqual(500)
    expect(new Set(listeIstekleri()).size).toBe(listeIstekleri().length)
  })

  // Eski davranış: tek eylem en fazla 25 sayfaya kadar gider, düğme kapanır.
  it('boş sayfa dönen yukarı akış yüzlerce istek doğurmaz', async () => {
    let n = 0
    // Sigorta: sınır yoksa döngü 500 sayfayı gezmesin, test temiz kırmızıya dönsün.
    sahteTmdb({ sayfa: 500, sonuc: () => [], ozel: () => (++n > 80 ? kod(422) : undefined) })
    const r = kur(cumle({ sirala: 'puan' }))
    await hazir(r)
    // 5 program sayfası + ızgara için en fazla 25 sayfa.
    expect(listeIstekleri().length).toBeLessThanOrEqual(30)
  })

  it('dolu sayfalarla gezen kullanıcıyı sınır kesmez', async () => {
    sahteTmdb({ sayfa: 60 })
    const akis = kesifAkisi(cumle({ sirala: 'puan' }), { animasyon: false, apiKey: ANAHTAR })
    let sayi = 0
    while (!akis.bittiMi()) sayi += (await akis.al(30)).kartlar.length
    expect(sayi).toBe(1200)
  })

  it.each([
    ['5&api_key=saldirgan#x'], [-1], [1e308], ['7'], [6.5], [null], [{ sayfa: 99 }], [0],
  ])('düşmanca total_pages=%j: URL sabit kalır (tek api_key, pozitif tam sayfa ≤500)', async (toplam) => {
    sahteTmdb({ sayfa: () => toplam, sonuc: (medya, no) => Array.from({ length: 20 }, (_, i) => ham(medya, no * 20 + i)) })
    for (const sirala of ['program', 'puan']) {
      const r = kur(cumle({ sirala }))
      await hazir(r)
      for (let i = 0; i < 4; i++) await act(() => r.result.current.dahaGoster())
      r.unmount()
    }
    expect(istekler.length).toBeGreaterThan(0)
    for (const url of listeIstekleri()) {
      const u = new URL(url)
      expect(u.origin).toBe('https://api.themoviedb.org')
      expect(u.hash).toBe('')
      expect(u.searchParams.getAll('api_key')).toEqual([ANAHTAR])
      expect(u.searchParams.get('page')).toMatch(/^[1-9]\d*$/)
      expect(sayfaNo(url)).toBeLessThanOrEqual(500)
    }
  })

  it('animasyon tercihini art arda açıp kapamak hiçbir sayfayı iki kez istemez', async () => {
    const r = kur(cumle(), { animasyon: false })
    for (let i = 0; i < 30; i++) {
      r.rerender({ c: cumle(), s: { animasyon: true } })
      r.rerender({ c: cumle(), s: { animasyon: false } })
    }
    await hazir(r)
    expect(listeIstekleri()).toHaveLength(10)
    expect(new Set(listeIstekleri()).size).toBe(10)
    expect(r.result.current.program).toHaveLength(10)
  })

  it('tek sayfalık havuz: her yapım bir kez, "daha fazla" yok, yeni istek atılmaz', async () => {
    sahteTmdb({ sayfa: 1 })
    const r = kur()
    await hazir(r)
    const hepsi = anahtarlar([...r.result.current.program, ...r.result.current.izgara])
    expect(hepsi).toHaveLength(20)
    expect(new Set(hepsi).size).toBe(20)
    expect(r.result.current.dahaVar).toBe(false)
    const once = istekler.length
    await act(() => r.result.current.dahaGoster())
    expect(istekler).toHaveLength(once)
  })
})

describe('dinlenme', () => {
  // Havuz her gün aynı 100 yapım: tekrarı yalnız gösterim günlüğü engelleyebilir.
  it('dün programda çıkan yapım bugün çıkmaz', async () => {
    sahteTmdb({ sayfa: 5 })
    const gosterilen = new Set()
    for (let gun = 0; gun < 5; gun++) {
      vi.setSystemTime(new Date(2026, 11, 20 + gun, 12, 0))
      istekOnbelleginiTemizle()
      const r = kur()
      await hazir(r)
      const bugun = anahtarlar(r.result.current.program)
      expect(bugun).toHaveLength(10)
      expect(bugun.filter(a => gosterilen.has(a))).toEqual([])
      bugun.forEach(a => gosterilen.add(a))
      r.unmount()
    }
  })
})

describe('nesil ve iptal', () => {
  async function ucustaDahaFazla() {
    const bekleyen = kapi()
    let tut = false
    sahteTmdb({ ozel: async (u) => { if (tut && u.pathname.endsWith('/tv')) await bekleyen.soz } })
    const r = kur()
    await hazir(r)
    // Havuzda 90 kart var; ilk iki "daha fazla" ağa çıkmaz.
    for (let i = 0; i < 2; i++) await act(() => r.result.current.dahaGoster())
    expect(listeIstekleri()).toHaveLength(5)
    tut = true
    let is
    act(() => { is = r.result.current.dahaGoster() })
    expect(r.result.current.dahaYukleniyor).toBe(true)
    const coz = () => act(async () => { bekleyen.ac(); await is })
    return { r, coz }
  }

  it('"daha fazla" uçuştayken cümle değişirse eski sayfalar yeni listeye eklenmez', async () => {
    const { r, coz } = await ucustaDahaFazla()
    r.rerender({ c: cumle({ ne: 'film' }) })
    await hazir(r)
    expect(r.result.current.dahaYukleniyor).toBe(false)
    const filmler = anahtarlar(r.result.current.izgara)
    await coz()
    expect(anahtarlar(r.result.current.izgara)).toEqual(filmler)
    expect(filmler.every(a => a.startsWith('tmdb:movie:'))).toBe(true)
  })

  it('"daha fazla" uçuştayken yenile: bayrak kapanır, eski yanıt yeni listeyi büyütmez', async () => {
    const { r, coz } = await ucustaDahaFazla()
    act(() => r.result.current.yenile())
    expect(r.result.current.dahaYukleniyor).toBe(false)
    await coz()
    await hazir(r)
    expect(r.result.current.izgara).toHaveLength(30)
  })

  it('yükleme sürerken kaldırılırsa geç yanıt cihaza bir şey yazmaz', async () => {
    const bekleyen = kapi()
    sahteTmdb({ ozel: async () => { await bekleyen.soz } })
    const hatalar = vi.spyOn(console, 'error')
    const r = kur()
    r.unmount()
    await act(async () => { bekleyen.ac() })
    await bekle(5)
    expect(localStorage.getItem(HAFIZA_ANAHTARLARI.program)).toBeNull()
    expect(localStorage.getItem(HAFIZA_ANAHTARLARI.gosterim)).toBeNull()
    expect(hatalar).not.toHaveBeenCalled()
  })
})

describe('kısmi hata', () => {
  // "dizi ya da film": bir medya tümden düşerse program tek medyayla o güne sabitlenmemeli.
  it('dizi kaynağı tümden düşerse, ağ düzelince aynı gün diziler de programa gelir', async () => {
    let kopuk = true
    sahteTmdb({ ozel: (u) => (kopuk && u.pathname.endsWith('/tv') ? kod(503) : undefined) })
    const ilk = kur(cumle({ ne: 'ikisi' }))
    await hazir(ilk)
    expect(ilk.result.current.program).toHaveLength(10) // eldeki filmler gösterilir
    ilk.unmount()
    istekOnbelleginiTemizle()

    kopuk = false
    const sonra = kur(cumle({ ne: 'ikisi' }))
    await hazir(sonra)
    expect(new Set(sonra.result.current.program.map(k => k._mediaType))).toEqual(new Set(['tv', 'movie']))
  })

  it('düşen kaynak ızgaradan silinmez: ağ düzelince "daha fazla" onu getirir, program saklanmaz', async () => {
    let kopuk = true
    sahteTmdb({ sayfa: 2, ozel: (u) => (kopuk && u.pathname.endsWith('/tv') ? kod(503) : undefined) })
    const r = kur(cumle({ ne: 'ikisi' }))
    await hazir(r)
    expect(r.result.current).toMatchObject({ hata: null, dahaVar: true })
    expect(localStorage.getItem(HAFIZA_ANAHTARLARI.program)).toBeNull()
    kopuk = false
    await act(() => r.result.current.dahaGoster())
    expect(r.result.current.izgara.some(k => k._mediaType === 'tv')).toBe(true)
    expect(r.result.current.toplam).toBe(780 * 2)
  })

  it('puan sırasında program havuzu düşerken cümle değişirse sahipsiz hata kalmaz', async () => {
    const sahipsiz = vi.fn()
    process.on('unhandledRejection', sahipsiz)
    const bekleyen = kapi()
    sahteTmdb({ ozel: async (u) => {
      if (!u.pathname.endsWith('/tv')) return undefined
      await bekleyen.soz
      return kod(503)
    } })
    const r = kur(cumle({ sirala: 'puan' }))
    r.rerender({ c: cumle({ ne: 'film' }) })
    await act(async () => { bekleyen.ac() })
    await hazir(r)
    await bekle(20)
    process.off('unhandledRejection', sahipsiz)
    expect(sahipsiz).not.toHaveBeenCalled()
  })

  it('loglar API anahtarı ya da istek adresi taşımaz', async () => {
    let n = 0
    sahteTmdb({ ozel: () => {
      n++
      if (n === 2) return kod(401)
      if (n === 3) return Promise.reject(new TypeError('Failed to fetch'))
      return undefined
    } })
    const r = kur()
    await hazir(r)
    const satirlar = uyarilar.mock.calls.map(c => c.map(String).join(' '))
    expect(satirlar.length).toBeGreaterThan(0)
    for (const s of satirlar) expect(s).not.toMatch(/test-anahtari|api_key|themoviedb/)
  })
})

describe('yanıt verisi güvenilmez', () => {
  const dusman = '7/../../account?session_id=x#'
  const izinli = /^\/3\/(trending\/all\/week|discover\/(tv|movie)|(tv|movie)\/[1-9]\d*(\/watch\/providers|\/keywords)?)$/
  const yollar = () => istekler.map(u => new URL(u).pathname)

  it('__proto__ / constructor alanları Object.prototype\'ı kirletmez', async () => {
    sahteTmdb({ sonuc: (medya, no) => JSON.parse(JSON.stringify(Array.from({ length: 20 }, (_, i) => ham(medya, no * 20 + i)))
      .replaceAll('"vote_count"', '"__proto__":{"kirli":1},"constructor":{"prototype":{"kirli":1}},"vote_count"')) })
    const r = kur()
    await hazir(r)
    expect(r.result.current.program).toHaveLength(10)
    expect(({}).kirli).toBeUndefined()
  })

  it('düşmanca id platform ya da ad düzeltme yoluna girmez (keşif)', async () => {
    sahteTmdb({ sonuc: (medya, no) => Array.from({ length: 20 }, (_, i) => ham(medya, no * 20 + i,
      { name: '그대', ...(i % 2 ? { id: dusman } : {}) })) })
    const r = kur()
    await hazir(r)
    await bekle(20)
    expect(platformIstekleri().length).toBeGreaterThan(0)
    for (const yol of yollar()) expect(yol).toMatch(izinli)
  })

  it.each([
    ['Apple TV+ künyesi', { platform: 'Apple TV+' }],
    ['anahtar kelime', { his: 'dusundur' }],
  ])('düşmanca id %s yoluna girmez (gündem)', async (_ad, ek) => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      istekler.push(url)
      if (!url.includes('/trending/')) return tamam({ keywords: [] })
      return tamam({ total_pages: 1, results: [{ id: dusman, media_type: 'movie', title: 'F', genre_ids: [878], release_date: '2020-01-01' }] })
    }))
    await gundemAkisi(cumle({ gundem: true, ne: 'film', ...ek }), { animasyon: false, apiKey: ANAHTAR }).al(30)
    for (const yol of yollar()) expect(yol).toMatch(izinli)
  })
})

describe('gündem arızaları', () => {
  it('turun tamamı düşerse sayfa imleci atlamaz: sonraki deneme aynı sayfaları ister', async () => {
    let kopuk = true
    sahteTmdb({ sayfa: 10, ozel: () => (kopuk ? kod(503) : undefined), sonuc: (_m, no) => [ham('tv', no, { media_type: 'tv' })] })
    const akis = gundemAkisi(cumle({ gundem: true }), { animasyon: false, apiKey: ANAHTAR })
    expect((await akis.al(30)).hata).toBeTruthy()
    const ilkTur = istekler.map(sayfaNo)
    expect(akis.bittiMi()).toBe(false)
    kopuk = false
    const { kartlar, hata } = await akis.al(1)
    expect(hata).toBeNull()
    expect(istekler.slice(ilkTur.length).map(sayfaNo)).toEqual(ilkTur)
    expect(kartlar.length).toBeGreaterThan(0)
  })

  it.each([['Netflix', '/watch/providers'], ['Apple TV+', '/tv/']])(
    '%s koşulunda sağlayıcı bilgisi gelmezse "0 sonuç" denmez; sonraki deneme aynı yapımları sorar', async (platform, yol) => {
      let sinirli = true
      sahteTmdb({ sayfa: 1, ozel: (u) => (u.pathname.includes(yol)
        ? (sinirli ? kod(503) : tamam({ ...NETFLIX, networks: [{ id: 2552 }] })) : undefined),
      sonuc: () => [1, 2, 3].map(i => ham('tv', i, { media_type: 'tv' })) })
      const akis = gundemAkisi(cumle({ gundem: true, platform }), { animasyon: false, apiKey: ANAHTAR })
      const ilk = await akis.al(30)
      expect(ilk.hata).toBeTruthy()
      expect(akis.bittiMi()).toBe(false)
      sinirli = false
      const sonra = await akis.al(30)
      expect(sonra.hata).toBeNull()
      expect(sonra.kartlar).toHaveLength(3)
      expect(akis.bittiMi()).toBe(true)
    })

  it('tek sayfa düşerse gelenler gösterilir', async () => {
    sahteTmdb({ sayfa: 5, ozel: (u) => (u.searchParams.get('page') === '3' ? kod(503) : undefined),
      sonuc: (_m, no) => [ham('tv', no, { media_type: 'tv' })] })
    const r = kur(cumle({ gundem: true }))
    await hazir(r)
    expect(r.result.current).toMatchObject({ hata: null, toplam: 4 })
    expect(r.result.current.izgara).toHaveLength(4)
  })
})

describe('platform rozeti istekleri', () => {
  const kimlik = (u) => Number(u.match(/\/(\d+)\/watch\/providers/)[1])

  it('yalnız görünen kartlar için, en çok 7 eşzamanlı ve kart başına bir kez', async () => {
    let ucusta = 0, enFazla = 0
    sahteTmdb({ ozel: async (u) => {
      if (!u.pathname.endsWith('/watch/providers')) return undefined
      enFazla = Math.max(enFazla, ++ucusta)
      await new Promise(coz => setTimeout(coz, 1))
      ucusta--
      return tamam(NETFLIX)
    } })
    const r = kur()
    await hazir(r)
    await waitFor(() => expect(r.result.current.izgara.every(k => k.platforms.includes('Netflix'))).toBe(true), { timeout: 4000 })
    const gorunen = [...r.result.current.program, ...r.result.current.izgara].map(k => k._tmdbId)
    expect(platformIstekleri().map(kimlik).sort()).toEqual(gorunen.sort())
    expect(enFazla).toBeLessThanOrEqual(7)
  })

  it('429 "platform yok" diye saklanmaz ve döngü üretmez; liste büyüyünce yeniden istenir', async () => {
    let sinirli = true
    sahteTmdb({ ozel: (u) => (u.pathname.endsWith('/watch/providers') ? (sinirli ? kod(429) : tamam(NETFLIX)) : undefined) })
    const r = kur()
    await hazir(r)
    await bekle(60)
    expect(platformIstekleri()).toHaveLength(40)
    expect(providerCache.size).toBe(0)
    expect(r.result.current.program.every(k => k.platforms.length === 0)).toBe(true)

    sinirli = false
    await act(() => r.result.current.dahaGoster())
    await waitFor(() => expect(r.result.current.program.every(k => k.platforms.includes('Netflix'))).toBe(true))
    expect(platformIstekleri()).toHaveLength(40 + 70)
  })
})
