// Oturumlu kullanıcı: buluttaki liste keşfe nasıl yansır? Supabase bellekte
// taklit edilir; FavoritesProvider ve useKesif gerçektir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { HAFIZA_ANAHTARLARI, programOku } from '../lib/hafiza.js'
import { VARSAYILAN_CUMLE, cumleAnahtari } from '../lib/cumle.js'
import { favKey } from '../lib/kayit.js'
import { gunNo } from '../lib/program.js'
import { providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

const oturum = vi.hoisted(() => ({ user: null, loading: false, sb: null }))
vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => oturum.sb, isSupabaseConfigured: true }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: oturum.user, loading: oturum.loading }) }))

const { FavoritesProvider, useFavorites, DURUM_YOK, DURUM_BEGENI, DURUM_GIZLI } = await import('../contexts/FavoritesContext.jsx')
const { useKesif } = await import('../hooks/useKesif.js')

// once: okuma başlamadan beklenen söz; reddederse bulut okuması başarısızdır.
function sahteTablo({ once } = {}) {
  const tablo = new Map()
  const secim = () => {
    const sonuc = Promise.resolve(once).then(() => ({ data: [...tablo].map(([key, item]) => ({ key, item })), error: null }))
    const zincir = { eq: () => zincir, order: () => sonuc, then: (...a) => sonuc.then(...a) }
    return zincir
  }
  return {
    tablo,
    auth: { getSession: async () => ({ data: { session: { user: oturum.user } } }) },
    from: () => ({
      select: secim,
      upsert: async (v) => { [].concat(v).forEach(r => tablo.set(r.key, r.item)); return { error: null } },
      delete: () => ({ eq: () => ({ eq: async (_s, key) => { tablo.delete(key); return { error: null } } }) }),
    }),
  }
}

const ham = (i) => ({ id: 100_000 + i, name: `Dizi ${i}x`, genre_ids: [[80], [9648], [35]][i % 3], vote_average: 8, vote_count: 9000 - i })
const wrapper = ({ children }) => <FavoritesProvider>{children}</FavoritesProvider>
const kur = () => renderHook(({ ek } = {}) => ({ kesif: useKesif({ ...VARSAYILAN_CUMLE, ...ek }), fav: useFavorites() }), { wrapper, initialProps: { ek: {} } })
const hazir = (r) => waitFor(() => {
  expect(r.result.current.fav.hazir).toBe(true)
  expect(r.result.current.kesif.yukleniyor).toBe(false)
})
const anahtarlar = (kartlar) => kartlar.map(favKey)
const depo = (ad) => localStorage.getItem(HAFIZA_ANAHTARLARI[ad])

const kapi = () => {
  let ac, kapat
  const soz = new Promise((c, r) => { ac = c; kapat = r })
  soz.catch(() => {})
  return { soz, ac, kapat }
}
const kartlarGeldi = (r) => waitFor(() => expect(r.result.current.kesif.yukleniyor).toBe(false))
const komedi = { key: 'tmdb:tv:999', title: 'Sevilen', tmdbId: 999, mediaType: 'tv', genres: ['Komedi'], like: 2, watchlist: false }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 27, 12, 0))
  localStorage.clear()
  istekOnbelleginiTemizle()
  providerCache.clear()
  Object.assign(oturum, { user: { id: 'u1' }, loading: false, sb: sahteTablo() })
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = new URL(url)
    const no = Number(u.searchParams.get('page'))
    return { ok: true, status: 200, json: async () => (u.pathname.includes('/discover/')
      ? { total_pages: 39, total_results: 780, results: Array.from({ length: 20 }, (_, i) => ham((no - 1) * 20 + i)) }
      : { results: {} }) }
  }))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const gizliKayit = (kart) => ({
  key: favKey(kart), title: kart.title, tmdbId: kart._tmdbId, mediaType: kart._mediaType, like: 0, watchlist: false, gizli: true,
})

describe('başka cihazda "bana göre değil"', () => {
  it('saklı günlük programda olsa da liste gelince programdan ve ızgaradan düşer', async () => {
    const ilk = kur()
    await hazir(ilk)
    const hedef = ilk.result.current.kesif.program[0]
    const izgaradaki = ilk.result.current.kesif.izgara[0]
    ilk.unmount()

    for (const k of [hedef, izgaradaki]) oturum.sb.tablo.set(favKey(k), gizliKayit(k))
    const sonra = kur()
    await hazir(sonra)
    const gorunen = anahtarlar([...sonra.result.current.kesif.program, ...sonra.result.current.kesif.izgara])
    expect(sonra.result.current.kesif.program).toHaveLength(9)
    expect(gorunen).not.toContain(favKey(hedef))
    expect(gorunen).not.toContain(favKey(izgaradaki))
  })
})

describe('çıkış', () => {
  it('kullanıcının profili ve gizledikleri cihazda kalmaz; program oturumsuz yeniden kurulur', async () => {
    const begeni = { key: 'tmdb:tv:999', title: 'Yalnız Bulutta', tmdbId: 999, mediaType: 'tv', genres: ['Suç'], like: 2, watchlist: false }
    oturum.sb.tablo.set(begeni.key, begeni)
    const r = kur()
    await hazir(r)
    const gizlenen = r.result.current.kesif.program[0]
    act(() => r.result.current.fav.setDurum(gizlenen, DURUM_GIZLI))
    await waitFor(() => expect(depo('profil')).toContain('Yalnız Bulutta'))

    oturum.user = null
    r.rerender()
    await waitFor(() => expect(r.result.current.fav.cikisNo).toBe(1))
    await hazir(r)

    expect(depo('profil') ?? '').not.toContain('Yalnız Bulutta')
    expect(depo('profil') ?? '').not.toContain(gizlenen.title)
    const anahtar = cumleAnahtari(VARSAYILAN_CUMLE, { animasyon: false })
    await waitFor(() => expect(programOku(gunNo(), anahtar)).not.toBeNull())
    expect(programOku(gunNo(), anahtar).some(k => k.neden)).toBe(false)
    expect(r.result.current.kesif.program).toHaveLength(10)
    expect(r.result.current.kesif.program.some(k => k.neden)).toBe(false)
  })

  it('oturum henüz sorgulanırken saklı profil ve program kullanılır, silinmez', async () => {
    oturum.sb.tablo.set('tmdb:tv:999', { key: 'tmdb:tv:999', title: 'Sevilen', tmdbId: 999, mediaType: 'tv', genres: ['Suç'], like: 2, watchlist: false })
    const ilk = kur()
    await hazir(ilk)
    await waitFor(() => expect(depo('profil')).toContain('Sevilen'))
    const program = anahtarlar(ilk.result.current.kesif.program)
    ilk.unmount()

    Object.assign(oturum, { user: null, loading: true })
    const sonra = kur()
    expect(anahtarlar(sonra.result.current.kesif.program)).toEqual(program)
    await waitFor(() => expect(sonra.result.current.kesif.yukleniyor).toBe(false))
    expect(depo('profil')).toContain('Sevilen')
    expect(depo('program')).not.toBeNull()
  })
})

describe('buluttaki çift kayıt', () => {
  it('kaldırınca iki satır da silinir, geri alınca ikisi de eski hâliyle döner', async () => {
    const eski = { key: 'title:Breaking Bad:2008', title: 'Breaking Bad', year: 2008, like: 1, watchlist: false }
    const yeni = { key: 'tmdb:tv:1396', title: 'Breaking Bad', year: '2008', tmdbId: 1396, mediaType: 'tv', like: 2, watchlist: false }
    oturum.sb.tablo.set(eski.key, eski).set(yeni.key, yeni)
    const r = renderHook(() => useFavorites(), { wrapper })
    await waitFor(() => expect(r.result.current.count).toBe(1))

    act(() => r.result.current.setDurum({ title: 'Breaking Bad', year: '2008', _tmdbId: 1396, _mediaType: 'tv' }, DURUM_YOK))
    await waitFor(() => expect(oturum.sb.tablo.size).toBe(0))
    act(() => r.result.current.geriAl())
    await waitFor(() => expect(oturum.sb.tablo.size).toBe(2))
    expect(oturum.sb.tablo.get(eski.key).like).toBe(1)
    expect(oturum.sb.tablo.get(yeni.key).like).toBe(2)
  })
})

describe('liste geç gelirse', () => {
  const program = (r) => anahtarlar(r.result.current.kesif.program)

  it('program geçici gösterilir, saklanmaz; liste gelince bir kez kurulup sabitlenir', async () => {
    const bekleyen = kapi()
    oturum.sb = sahteTablo({ once: bekleyen.soz })
    const r = kur()
    await kartlarGeldi(r)
    const gecici = r.result.current.kesif.program
    expect(gecici).toHaveLength(10)
    expect(gecici.some(k => k.neden)).toBe(false)
    expect([depo('program'), depo('gosterim'), depo('profil')]).toEqual([null, null, null])

    const bayilinan = { ...komedi, key: favKey(gecici[0]), title: gecici[0].title, tmdbId: gecici[0]._tmdbId }
    oturum.sb.tablo.set(bayilinan.key, bayilinan).set(komedi.key, komedi)
    await act(async () => bekleyen.ac())
    await hazir(r)
    const kesin = program(r)
    expect(kesin).toHaveLength(10)
    expect(kesin).not.toContain(bayilinan.key)
    expect(r.result.current.kesif.program.every(k => k.neden)).toBe(true)
    const izgarada = new Set(anahtarlar(r.result.current.kesif.izgara))
    expect(kesin.some(a => izgarada.has(a))).toBe(false)
    expect(anahtarlar(programOku(gunNo(), cumleAnahtari(VARSAYILAN_CUMLE, { animasyon: false })))).toEqual(kesin)
    expect(Object.keys(JSON.parse(depo('gosterim'))).sort()).toEqual([...kesin].sort())

    act(() => r.result.current.fav.setDurum(r.result.current.kesif.izgara[0], DURUM_BEGENI))
    expect(program(r)).toEqual(kesin)
  })

  it.each([['hiç kaydı yoksa', false], ['yalnız beklerken bir kart işaretlediyse', true]])(
    '%s kartlar yer değiştirmez, aynı program sabitlenir', async (_ad, isaretle) => {
      const bekleyen = kapi()
      oturum.sb = sahteTablo({ once: bekleyen.soz })
      const r = kur()
      await kartlarGeldi(r)
      const gecici = program(r)
      if (isaretle) act(() => r.result.current.fav.setDurum(r.result.current.kesif.program[3], DURUM_BEGENI))
      await act(async () => bekleyen.ac())
      await hazir(r)
      expect(program(r)).toEqual(gecici)
      await waitFor(() => expect(depo('program')).not.toBeNull())
      expect(Object.keys(JSON.parse(depo('gosterim'))).sort()).toEqual([...gecici].sort())
    })

  it('beklerken cümle değişip geri dönülmüşse de program kaybolmaz ve sabitlenir', async () => {
    const bekleyen = kapi()
    oturum.sb = sahteTablo({ once: bekleyen.soz })
    const r = kur()
    await kartlarGeldi(r)
    const gecici = program(r)
    r.rerender({ ek: { yil: 'son' } })
    await kartlarGeldi(r)
    r.rerender({ ek: {} })
    await kartlarGeldi(r)
    expect(program(r)).toEqual(gecici)
    await act(async () => bekleyen.ac())
    await hazir(r)
    expect(program(r)).toEqual(gecici)
    await waitFor(() => expect(depo('program')).not.toBeNull())
  })

  it('bulut hiç gelmezse program oturum boyunca sabit kalır; "bana göre değil" kartı yine kaldırır', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const bekleyen = kapi()
    oturum.sb = sahteTablo({ once: bekleyen.soz })
    const r = kur()
    await kartlarGeldi(r)
    const gecici = program(r)
    await act(async () => bekleyen.kapat(new Error('kopuk')))
    await waitFor(() => expect(r.result.current.fav.syncing).toBe(false))
    expect(r.result.current.fav.hazir).toBe(false)
    expect(program(r)).toEqual(gecici)

    act(() => r.result.current.fav.setDurum(r.result.current.kesif.izgara[0], DURUM_BEGENI))
    const gizlenen = r.result.current.kesif.program[4]
    const izgaradaki = r.result.current.kesif.izgara[1]
    act(() => r.result.current.fav.setDurum(gizlenen, DURUM_GIZLI))
    act(() => r.result.current.fav.setDurum(izgaradaki, DURUM_GIZLI))
    const kalan = gecici.filter(a => a !== favKey(gizlenen))
    expect(program(r)).toEqual(kalan)
    expect(anahtarlar(r.result.current.kesif.izgara)).not.toContain(favKey(izgaradaki))

    r.rerender({ ek: { yil: 'son' } })
    await kartlarGeldi(r)
    r.rerender({ ek: {} })
    await kartlarGeldi(r)
    expect(program(r)).toEqual(kalan)
    expect(depo('program')).toBeNull()
    vi.restoreAllMocks()
  })
})
