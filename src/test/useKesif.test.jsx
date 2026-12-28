import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { FavoritesProvider, useFavorites, DURUM_BEGENI, DURUM_GIZLI } from '../contexts/FavoritesContext.jsx'
import { useKesif } from '../hooks/useKesif.js'
import { VARSAYILAN_CUMLE } from '../lib/cumle.js'
import { HAFIZA_ANAHTARLARI, gosterimOku } from '../lib/hafiza.js'
import { favKey } from '../lib/kayit.js'
import { providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => null, isSupabaseConfigured: false }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: null, loading: false }) }))

const wrapper = ({ children }) => <FavoritesProvider>{children}</FavoritesProvider>
const cumle = (ek) => ({ ...VARSAYILAN_CUMLE, ...ek })
const kur = (ilk = cumle(), secenek) => renderHook(
  ({ c, s }) => ({ kesif: useKesif(c, s), fav: useFavorites() }), { wrapper, initialProps: { c: ilk, s: secenek } })
const hazir = (r) => waitFor(() => expect(r.result.current.kesif.yukleniyor).toBe(false))
const anahtarlar = (kartlar) => kartlar.map(favKey)

const TURLER = [[80], [9648], [35]]
const ham = (medya, i) => ({
  id: (medya === 'tv' ? 1 : 2) * 100_000 + i, vote_count: 10_000 - i, vote_average: 7.5 + (i % 10) / 10, genre_ids: TURLER[i % 3],
  ...(medya === 'tv' ? { name: `Dizi ${i}x`, first_air_date: '2020-01-01' } : { title: `Film ${i}x`, release_date: '2020-01-01' }),
})
let istekler
// cevap(url) → { sayfa } | 'hata' | Promise | undefined (varsayılan 39 sayfa)
function sahteTmdb(cevap = () => undefined) {
  istekler = []
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = new URL(url)
    if (u.pathname.endsWith('/watch/providers')) return { ok: true, status: 200, json: async () => ({ results: {} }) }
    istekler.push(u)
    const ozel = await cevap(u)
    if (ozel === 'hata') return { ok: false, status: 500, headers: new Headers() }
    const sayfa = ozel?.sayfa ?? 39
    const no = Number(u.searchParams.get('page'))
    const medya = u.pathname.split('/').at(-1)
    return { ok: true, status: 200, json: async () => ({
      total_pages: sayfa, total_results: sayfa * 20,
      results: no <= sayfa ? Array.from({ length: 20 }, (_, i) => ham(medya, (no - 1) * 20 + i)) : [],
    }) }
  }))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 27, 12, 0))
  localStorage.clear()
  istekOnbelleginiTemizle()
  providerCache.clear()
  sahteTmdb()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('günün programı', () => {
  it('beş istekle on yapımlık program ve programı içermeyen ızgara', async () => {
    const r = kur()
    expect(r.result.current.kesif).toMatchObject({ yukleniyor: true, program: [], izgara: [], hata: null })
    await hazir(r)
    const { kesif } = r.result.current
    expect(istekler).toHaveLength(5)
    expect(kesif.program).toHaveLength(10)
    expect(kesif.izgara).toHaveLength(30)
    expect(kesif).toMatchObject({ toplam: 780, dahaVar: true, kacis: null, gunBasligi: '27 Aralık Pazar programı' })
    const programda = new Set(anahtarlar(kesif.program))
    expect(anahtarlar(kesif.izgara).some(a => programda.has(a))).toBe(false)
    expect(Object.keys(gosterimOku()).sort()).toEqual([...programda].sort())
  })

  it('aynı gün yeniden açılınca aynı program ilk karede gelir', async () => {
    const r = kur()
    await hazir(r)
    const ilk = anahtarlar(r.result.current.kesif.program)
    r.unmount()
    istekOnbelleginiTemizle()
    const r2 = kur()
    expect(anahtarlar(r2.result.current.kesif.program)).toEqual(ilk)
    await hazir(r2)
    expect(anahtarlar(r2.result.current.kesif.program)).toEqual(ilk)
  })

  it('beğeni eklemek bugünkü programı karıştırmaz; ertesi gün etiketler gelir', async () => {
    const r = kur()
    await hazir(r)
    const ilk = r.result.current.kesif.program
    act(() => r.result.current.fav.setDurum(ilk[0], DURUM_BEGENI))
    expect(anahtarlar(r.result.current.kesif.program)).toEqual(anahtarlar(ilk))
    r.unmount()
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
    const r2 = kur()
    await hazir(r2)
    const yarin = r2.result.current.kesif.program
    expect(yarin.every(k => k.neden)).toBe(true)
    expect(anahtarlar(yarin).some(a => anahtarlar(ilk).includes(a))).toBe(false)
  })

  it('05.00 geçince yeni program sekmeye dönülünce gelir', async () => {
    vi.setSystemTime(new Date(2026, 11, 28, 4, 50))
    const r = kur()
    await hazir(r)
    const ilk = anahtarlar(r.result.current.kesif.program)
    vi.setSystemTime(new Date(2026, 11, 28, 5, 1))
    r.rerender({ c: cumle() })
    expect(r.result.current.kesif.gunBasligi).toBe('27 Aralık Pazar programı')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(r.result.current.kesif.gunBasligi).toBe('28 Aralık Pazartesi programı')
    await hazir(r)
    expect(anahtarlar(r.result.current.kesif.program).some(a => ilk.includes(a))).toBe(false)
  })

  it('sıralama değişince program kalır, ızgara sunucudan yeni sırayla gelir', async () => {
    const r = kur()
    await hazir(r)
    const ilk = anahtarlar(r.result.current.kesif.program)
    r.rerender({ c: cumle({ sirala: 'puan' }) })
    expect(anahtarlar(r.result.current.kesif.program)).toEqual(ilk)
    await hazir(r)
    expect(istekler.at(-1).searchParams.get('sort_by')).toBe('vote_average.desc')
    expect(r.result.current.kesif.izgara).toHaveLength(30)
  })

  it('bozuk depo açılışı engellemez', async () => {
    for (const a of Object.values(HAFIZA_ANAHTARLARI)) localStorage.setItem(a, '[[[')
    const r = kur()
    await hazir(r)
    expect(r.result.current.kesif.program).toHaveLength(10)
  })

  it('kapalı depoda da çalışır', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const m of ['getItem', 'setItem']) vi.spyOn(Storage.prototype, m).mockImplementation(() => { throw new Error('kapalı') })
    const r = kur()
    await hazir(r)
    expect(r.result.current.kesif.program).toHaveLength(10)
  })
})

describe('gizlenen yapım', () => {
  it('programdan, ızgaradan ve toplamdan hemen düşer; yenisi de önerilmez', async () => {
    const r = kur()
    await hazir(r)
    const { program, izgara } = r.result.current.kesif
    act(() => r.result.current.fav.setDurum(program[2], DURUM_GIZLI))
    act(() => r.result.current.fav.setDurum(izgara[0], DURUM_GIZLI))
    const simdi = r.result.current.kesif
    expect(simdi.program).toHaveLength(9)
    expect(anahtarlar([...simdi.program, ...simdi.izgara])).not.toContain(favKey(program[2]))
    expect(anahtarlar(simdi.izgara)).not.toContain(favKey(izgara[0]))
    expect(simdi.izgara).toHaveLength(30)
    expect(simdi.toplam).toBe(778)
    act(() => r.result.current.fav.geriAl())
    expect(anahtarlar(r.result.current.kesif.izgara)).toEqual(anahtarlar(izgara))
  })
})

describe('cümle değişimi', () => {
  it('önceki cümlenin kartları gösterilmez, geç gelen eski yanıt atılır', async () => {
    let coz
    const bekleyen = new Promise(r => { coz = r })
    sahteTmdb(u => (u.pathname.endsWith('/tv') ? bekleyen : undefined))
    const r = kur()
    r.rerender({ c: cumle({ ne: 'film' }) })
    await hazir(r)
    const filmler = anahtarlar(r.result.current.kesif.program)
    expect(filmler.every(a => a.startsWith('tmdb:movie:'))).toBe(true)
    await act(async () => { coz(undefined); await new Promise(s => setTimeout(s, 5)) })
    expect(anahtarlar(r.result.current.kesif.program)).toEqual(filmler)
    expect(r.result.current.kesif.izgara.every(k => k._mediaType === 'movie')).toBe(true)
  })

  it('değişim anında eski ızgara boşalır', async () => {
    const r = kur()
    await hazir(r)
    r.rerender({ c: cumle({ ne: 'film' }) })
    expect(r.result.current.kesif).toMatchObject({ yukleniyor: true, izgara: [], program: [] })
    await hazir(r)
  })

  it('geri dönülen cümle yeniden istenmez', async () => {
    const r = kur()
    await hazir(r)
    r.rerender({ c: cumle({ ne: 'film' }) })
    await hazir(r)
    const once = istekler.length
    r.rerender({ c: cumle() })
    await hazir(r)
    expect(istekler).toHaveLength(once)
  })

  it('animasyon tercihi başka bir programdır', async () => {
    const r = kur()
    await hazir(r)
    r.rerender({ c: cumle(), s: { animasyon: true } })
    await hazir(r)
    expect(istekler.at(-1).searchParams.get('without_genres')).toBe('10762')
  })
})

describe('daha fazla', () => {
  it('30\'ar ekler, tekrarsız; çift dokunuş tek yüklemedir', async () => {
    const r = kur()
    await hazir(r)
    for (let i = 0; i < 4; i++) {
      await act(async () => { await Promise.all([r.result.current.kesif.dahaGoster(), r.result.current.kesif.dahaGoster()]) })
    }
    const hepsi = anahtarlar(r.result.current.kesif.izgara)
    expect(hepsi).toHaveLength(150)
    expect(new Set(hepsi).size).toBe(150)
    expect(r.result.current.kesif.dahaYukleniyor).toBe(false)
  })

  it('devamı düşerse eldekiler kalır, yeniden denenebilir', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let bozuk = false
    sahteTmdb(() => (bozuk ? 'hata' : undefined))
    const r = kur()
    await hazir(r)
    for (let i = 0; i < 2; i++) await act(() => r.result.current.kesif.dahaGoster())
    expect(r.result.current.kesif.izgara).toHaveLength(90)
    bozuk = true
    await act(() => r.result.current.kesif.dahaGoster())
    expect(r.result.current.kesif).toMatchObject({ hata: null, dahaVar: true })
    expect(r.result.current.kesif.izgara).toHaveLength(90)
    bozuk = false
    await act(() => r.result.current.kesif.dahaGoster())
    expect(r.result.current.kesif.izgara).toHaveLength(120)
  })
})

describe('hata', () => {
  it('bir sayfa düşerse program yine kurulur ve sabitlenir', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let n = 0
    sahteTmdb(() => (++n === 2 ? 'hata' : undefined))
    const r = kur()
    await hazir(r)
    expect(r.result.current.kesif).toMatchObject({ hata: null })
    expect(r.result.current.kesif.program).toHaveLength(10)
    expect(localStorage.getItem(HAFIZA_ANAHTARLARI.program)).not.toBeNull()
  })

  it('havuzun yarısından azı geldiyse program o gün için saklanmaz', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let n = 0
    sahteTmdb(() => (++n > 2 ? 'hata' : undefined))
    const r = kur()
    await hazir(r)
    expect(r.result.current.kesif.program).toHaveLength(10)
    expect(localStorage.getItem(HAFIZA_ANAHTARLARI.program)).toBeNull()
  })

  it('hiçbiri gelmezse hata; yenile düzeltir', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let bozuk = true
    sahteTmdb(() => (bozuk ? 'hata' : undefined))
    const r = kur()
    await hazir(r)
    expect(r.result.current.kesif).toMatchObject({ hata: 'Yapımlar yüklenemedi.', dahaVar: false, kacis: null, program: [] })
    bozuk = false
    act(() => r.result.current.kesif.yenile())
    expect(r.result.current.kesif.yukleniyor).toBe(true)
    await hazir(r)
    expect(r.result.current.kesif.hata).toBeNull()
    expect(r.result.current.kesif.program).toHaveLength(10)
  })
})

describe('sonuç yoksa kaçış', () => {
  // Kore + gergin hiçbir şey döndürmez; koşullardan biri çıkınca gelen sayılar farklı.
  const dar = (u) => {
    const ulke = u.searchParams.has('with_origin_country')
    const his = u.searchParams.has('with_genres')
    return ulke && his ? { sayfa: 0 } : ulke ? { sayfa: 43 } : his ? { sayfa: 14 } : undefined
  }

  it('en çok yapım getirecek tek koşulu ve gerçek sayısını verir', async () => {
    sahteTmdb(dar)
    const r = kur(cumle({ his: 'ger', ulke: 'KR' }))
    await waitFor(() => expect(r.result.current.kesif.kacis).toEqual({ kosul: 'his', sayi: 860 }))
    expect(r.result.current.kesif).toMatchObject({ toplam: 0, dahaVar: false, hata: null })
    r.rerender({ c: cumle({ ulke: 'KR' }) })
    expect(r.result.current.kesif.kacis).toBeNull()
  })

  it('tek koşul çıkarmak yetmiyorsa hepsini önerir', async () => {
    sahteTmdb(u => (u.searchParams.has('with_origin_country') || u.searchParams.has('with_genres') ? { sayfa: 0 } : undefined))
    const r = kur(cumle({ his: 'ger', ulke: 'KR' }))
    await waitFor(() => expect(r.result.current.kesif.kacis).toEqual({ kosul: 'hepsi', sayi: 780 }))
  })

  it('kendiyle çelişen cümle istek atmadan boş döner ve kaçış verir', async () => {
    const r = kur(cumle({ tur: 'korku' }))
    await waitFor(() => expect(r.result.current.kesif.kacis).toEqual({ kosul: 'tur', sayi: 780 }))
  })
})

describe('gündem', () => {
  it('program yok, başlık haftanın; sıralama yerelde', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({ ok: true, status: 200, json: async () => (url.includes('/trending/')
      ? { total_pages: 1, results: url.includes('page=1&') ? [ham('tv', 1), ham('tv', 9), ham('tv', 4)].map(r => ({ ...r, media_type: 'tv' })) : [] }
      : { results: {} }) })))
    const r = kur(cumle({ gundem: true }))
    await hazir(r)
    expect(r.result.current.kesif).toMatchObject({ program: [], toplam: 3, dahaVar: false, gunBasligi: 'Bu hafta konuşulanlar' })
    expect(r.result.current.kesif.izgara.map(k => k.title)).toEqual(['Dizi 1x', 'Dizi 9x', 'Dizi 4x'])
    r.rerender({ c: cumle({ gundem: true, sirala: 'puan' }) })
    await hazir(r)
    expect(r.result.current.kesif.izgara[0].title).toBe('Dizi 9x')
  })
})
