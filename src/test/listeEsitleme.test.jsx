// Oturumlu listenin bulutla eşitlenmesi: geç gelen, hiç gelmeyen ve hata dönen
// bulut. Supabase bellekte taklit edilir; FavoritesProvider gerçektir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import React from 'react'

const oturum = vi.hoisted(() => ({ user: null, loading: false, sb: null }))
vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => oturum.sb, isSupabaseConfigured: true }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: oturum.user, loading: oturum.loading }) }))

const {
  FavoritesProvider, useFavorites, DURUM_YOK, DURUM_BEGENI, DURUM_BAYILMA, DURUM_IZLEME,
} = await import('../contexts/FavoritesContext.jsx')

const kapi = () => {
  let ac
  const soz = new Promise(c => { ac = c })
  return { soz, ac }
}

// okuma() ve yazma(tur, key) taklidin davranışını değiştirir: söz, ya da { error }.
function sahteBulut(kayitlar = [], { okuma = () => {}, yazma = () => {} } = {}) {
  const bulut = {
    tablo: new Map(kayitlar.map(k => [k.key, k])), yazilanlar: [], okuma, yazma,
    auth: { getSession: async () => ({ data: { session: oturum.user && { user: oturum.user } } }) },
  }
  const yaz = async (tur, key, uygula) => {
    bulut.yazilanlar.push(`${tur} ${key}`)
    const sonuc = await bulut.yazma(tur, key)
    if (sonuc?.error) return { error: sonuc.error }
    uygula()
    return { error: null }
  }
  bulut.from = () => ({
    select: () => {
      const sonuc = Promise.resolve().then(() => bulut.okuma())
        .then(r => ({ data: [...bulut.tablo].map(([key, item]) => ({ key, item })), error: r?.error ?? null }))
      const zincir = { eq: () => zincir, order: () => sonuc, then: (...a) => sonuc.then(...a) }
      return zincir
    },
    upsert: (v) => (Array.isArray(v)
      ? yaz('tasi', v.map(r => r.key).join(','), () => v.forEach(r => bulut.tablo.set(r.key, r.item)))
      : yaz('yaz', v.key, () => bulut.tablo.set(v.key, v.item))),
    delete: () => ({ eq: () => ({ eq: (_s, key) => yaz('sil', key, () => bulut.tablo.delete(key)) }) }),
  })
  return bulut
}

const wrapper = ({ children }) => <FavoritesProvider>{children}</FavoritesProvider>
const kur = () => renderHook(() => useFavorites(), { wrapper })
const hazir = (r) => waitFor(() => expect(r.result.current.hazir).toBe(true))
const yapim = (i) => ({ title: `Yapım ${i}`, year: '2020', genres: ['Dram'], _tmdbId: i, _mediaType: 'tv' })
const anahtar = (i) => `tmdb:tv:${i}`
const kayit = (i, ek) => ({ key: anahtar(i), title: `Yapım ${i}`, year: '2020', tmdbId: i, mediaType: 'tv', genres: ['Dram'], like: 1, watchlist: false, ...ek })
const yerel = () => JSON.parse(localStorage.getItem('streamtr-favorites') || '[]')
const yerelYaz = (...kayitlar) => localStorage.setItem('streamtr-favorites', JSON.stringify(kayitlar))
const isaretle = (r, i, durum) => act(() => r.result.current.setDurum(yapim(i), durum))
const durum = (r, i) => r.result.current.durum(yapim(i))
const oturumla = (r, user) => { oturum.user = user; r.rerender() }
const defter = () => JSON.parse(localStorage.getItem('streamtr-favori-bekleyen') || '[]')
const agGeldi = () => act(async () => { window.dispatchEvent(new Event('online')) })

let uyarilar
beforeEach(() => {
  localStorage.clear()
  uyarilar = vi.spyOn(console, 'warn').mockImplementation(() => {})
  Object.assign(oturum, { user: { id: 'u1' }, loading: false, sb: sahteBulut() })
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('liste gelmeden yapılan işaretleme', () => {
  function gecGelen(...kayitlar) {
    const bekleyen = kapi()
    oturum.sb = sahteBulut(kayitlar, { okuma: () => bekleyen.soz })
    const r = kur()
    return { r, gelsin: async () => { await act(async () => bekleyen.ac()); await hazir(r) } }
  }

  it('gerçek listenin üstüne uygulanır; geri al buluttaki gerçek kaydı döndürür, silmez', async () => {
    const { r, gelsin } = gecGelen(kayit(1, { like: 2, description: 'eski' }), kayit(2))
    isaretle(r, 1, DURUM_IZLEME)
    expect(durum(r, 1)).toBe(DURUM_IZLEME)
    expect(oturum.sb.yazilanlar).toEqual([])
    await gelsin()
    expect(durum(r, 1)).toBe(DURUM_IZLEME)
    expect(durum(r, 2)).toBe(DURUM_BEGENI)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).watchlist).toBe(true))
    expect(r.result.current.sonIslem).toMatchObject({ onceki: DURUM_BAYILMA, yeni: DURUM_IZLEME })

    act(() => r.result.current.geriAl())
    expect(durum(r, 1)).toBe(DURUM_BAYILMA)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1))).toMatchObject({ like: 2, watchlist: false, description: 'eski' }))
    expect(oturum.sb.yazilanlar).toEqual([`yaz ${anahtar(1)}`, `yaz ${anahtar(1)}`])
  })

  it('liste gelmeden geri alınırsa ya da aynı düğmeyle kaldırılırsa buluta hiç yazılmaz', async () => {
    const { r, gelsin } = gecGelen(kayit(1, { like: 2 }), kayit(2, { like: 2 }))
    isaretle(r, 1, DURUM_BEGENI)
    act(() => r.result.current.geriAl())
    expect(durum(r, 1)).toBe(DURUM_YOK)
    isaretle(r, 2, DURUM_BEGENI)
    isaretle(r, 2, DURUM_YOK)
    await gelsin()
    expect([durum(r, 1), durum(r, 2)]).toEqual([DURUM_BAYILMA, DURUM_BAYILMA])
    expect(oturum.sb.yazilanlar).toEqual([])
    expect(oturum.sb.tablo.size).toBe(2)
  })

  it('iki işaretlemenin sonuncusu geri alınınca kullanıcının bir önceki seçimi kalır', async () => {
    const { r, gelsin } = gecGelen()
    isaretle(r, 1, DURUM_BEGENI)
    isaretle(r, 1, DURUM_BAYILMA)
    await gelsin()
    act(() => r.result.current.geriAl())
    expect(durum(r, 1)).toBe(DURUM_BEGENI)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(1))
  })

  it('ekranda görünen yerel kaydı kaldırmak buluttan da siler', async () => {
    yerelYaz(kayit(1))
    const { r, gelsin } = gecGelen(kayit(1), kayit(2))
    isaretle(r, 1, DURUM_YOK)
    await gelsin()
    await waitFor(() => expect([...oturum.sb.tablo.keys()]).toEqual([anahtar(2)]))
    expect(yerel().map(k => k.key)).toEqual([anahtar(1)])
  })

  it('oturum sorgulanırken yapılan, sayfa kapansa da hesaba gider', async () => {
    Object.assign(oturum, { user: null, loading: true, sb: sahteBulut([kayit(1, { like: 2 })]) })
    const ilk = kur()
    isaretle(ilk, 1, DURUM_IZLEME)
    isaretle(ilk, 3, DURUM_BEGENI)
    expect(yerel()).toEqual([])
    ilk.unmount()

    const r = kur()
    expect(durum(r, 3)).toBe(DURUM_BEGENI)
    Object.assign(oturum, { user: { id: 'u1' }, loading: false })
    r.rerender()
    await hazir(r)
    await waitFor(() => expect(oturum.sb.tablo.size).toBe(2))
    expect(oturum.sb.tablo.get(anahtar(1)).watchlist).toBe(true)
    expect(durum(r, 1)).toBe(DURUM_IZLEME)
  })

  it('oturum yokmuş: yerel listeye girer, bir sonraki açılışta da oradadır', async () => {
    Object.assign(oturum, { user: null, loading: true })
    const r = kur()
    isaretle(r, 1, DURUM_BAYILMA)
    oturum.loading = false
    r.rerender()
    await hazir(r)
    expect(durum(r, 1)).toBe(DURUM_BAYILMA)
    expect(yerel().map(k => k.key)).toEqual([anahtar(1)])
    act(() => r.result.current.geriAl())
    expect(yerel()).toEqual([])
  })

  it('bulut okunamazsa işaret cihazda kalır, sonraki başarılı açılışta gider', async () => {
    oturum.sb = sahteBulut([kayit(1, { like: 2 })], { okuma: () => ({ error: { message: 'kopuk' } }) })
    const ilk = kur()
    isaretle(ilk, 1, DURUM_IZLEME)
    await waitFor(() => expect(uyarilar).toHaveBeenCalled())
    isaretle(ilk, 2, DURUM_BEGENI)
    expect([durum(ilk, 1), durum(ilk, 2)]).toEqual([DURUM_IZLEME, DURUM_BEGENI])
    expect(ilk.result.current.hazir).toBe(false)
    ilk.unmount()

    const ikinci = kur()
    await waitFor(() => expect([durum(ikinci, 1), durum(ikinci, 2)]).toEqual([DURUM_IZLEME, DURUM_BEGENI]))
    ikinci.unmount()

    oturum.sb.okuma = () => {}
    const r = kur()
    await hazir(r)
    expect([durum(r, 1), durum(r, 2)]).toEqual([DURUM_IZLEME, DURUM_BEGENI])
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(2))?.like).toBe(1))
    expect(oturum.sb.tablo.get(anahtar(1)).watchlist).toBe(true)
    r.unmount()

    // Gitmiş işaretleme defterden düşer: başka cihazdaki karar ezilmez.
    oturum.sb.tablo.set(anahtar(1), kayit(1, { like: 1 }))
    const son = kur()
    await hazir(son)
    expect(durum(son, 1)).toBe(DURUM_BEGENI)
  })

  it('liste geldikten sonraki karar, buluta yazılamamış eski işaretlemeyi geçersiz kılar', async () => {
    const { r, gelsin } = gecGelen()
    oturum.sb.yazma = () => ({ error: { message: 'dolu' } })
    isaretle(r, 1, DURUM_BEGENI)
    await gelsin()
    await waitFor(() => expect(uyarilar).toHaveBeenCalled())
    oturum.sb.yazma = () => {}
    isaretle(r, 1, DURUM_YOK)
    await waitFor(() => expect(oturum.sb.yazilanlar.at(-1)).toBe(`sil ${anahtar(1)}`))
    r.unmount()
    const sonra = kur()
    await hazir(sonra)
    expect(durum(sonra, 1)).toBe(DURUM_YOK)
  })
})

describe('yerel listenin hesaba taşınması', () => {
  const acKapat = async () => { const r = kur(); await hazir(r); r.unmount() }

  it('buluttan silinen kayıt sonraki açılışta geri gelmez; yerel liste silinmez', async () => {
    yerelYaz(kayit(1), kayit(2))
    await acKapat()
    expect(oturum.sb.tablo.size).toBe(2)
    oturum.sb.tablo.delete(anahtar(1))
    const r = kur()
    await hazir(r)
    expect(r.result.current.saved.map(k => k.key)).toEqual([anahtar(2)])
    expect(oturum.sb.tablo.size).toBe(1)
    oturumla(r, null)
    await hazir(r)
    expect(r.result.current.saved.map(k => k.key)).toEqual([anahtar(1), anahtar(2)])
  })

  it.each([
    ['hata dönerse', () => ({ error: { message: 'dolu' } })],
    ['koparsa', () => { throw new TypeError('Failed to fetch') }],
  ])('taşıma %s taşınmış sayılmaz, liste yine gelir, sonraki açılışta yeniden denenir', async (_ad, yazma) => {
    yerelYaz(kayit(1))
    oturum.sb.yazma = yazma
    await acKapat()
    expect(oturum.sb.tablo.size).toBe(0)
    oturum.sb.yazma = () => {}
    await acKapat()
    expect([...oturum.sb.tablo.keys()]).toEqual([anahtar(1)])
  })

  it('eski sürümün taşıdığı kayıt (defterde yok, bulutta var) da taşınmış sayılır', async () => {
    yerelYaz(kayit(1))
    oturum.sb = sahteBulut([kayit(1)])
    await acKapat()
    expect(oturum.sb.yazilanlar).toEqual([])
    oturum.sb.tablo.clear()
    await acKapat()
    expect(oturum.sb.tablo.size).toBe(0)
  })

  it('oturum kapalıyken yeniden işaretlenen yeniden taşınır; işaret geri alınırsa taşınmaz', async () => {
    yerelYaz(kayit(1), kayit(2))
    await acKapat()
    oturum.sb.tablo.clear()
    oturum.user = null
    const r = kur()
    await hazir(r)
    isaretle(r, 2, DURUM_BAYILMA)
    act(() => r.result.current.geriAl())
    isaretle(r, 1, DURUM_BAYILMA)
    oturumla(r, { id: 'u1' })
    await hazir(r)
    expect([...oturum.sb.tablo.keys()]).toEqual([anahtar(1)])
    expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2)
  })

  it('defter hesap başınadır: başka hesap yerel listeyi yine alır', async () => {
    yerelYaz(kayit(1))
    await acKapat()
    Object.assign(oturum, { user: { id: 'u2' }, sb: sahteBulut() })
    await acKapat()
    expect(oturum.sb.tablo.size).toBe(1)
  })

  it('oturumsuz işaretlemenin "geri al"ı girişten sonra hesabın kaydını silemez', async () => {
    Object.assign(oturum, { user: null, sb: sahteBulut([kayit(1, { like: 2 })]) })
    const r = kur()
    await hazir(r)
    isaretle(r, 1, DURUM_BEGENI)
    oturumla(r, { id: 'u1' })
    expect(r.result.current.sonIslem).toBeNull()
    await hazir(r)
    act(() => r.result.current.geriAl())
    expect(durum(r, 1)).toBe(DURUM_BAYILMA)
    expect(oturum.sb.yazilanlar).toEqual([])
  })

  it('hesaptan hesaba geçişte önceki hesabın listesi görünmez', async () => {
    oturum.sb = sahteBulut([kayit(1)])
    const r = kur()
    await hazir(r)
    const bekleyen = kapi()
    oturum.sb = sahteBulut([kayit(2)], { okuma: () => bekleyen.soz })
    oturumla(r, { id: 'u2' })
    expect(r.result.current).toMatchObject({ hazir: false, saved: [], cikisNo: 1 })
    await act(async () => bekleyen.ac())
    await hazir(r)
    expect(r.result.current.saved.map(k => k.key)).toEqual([anahtar(2)])
  })
})

describe('buluta yazma', () => {
  it('çift kaydın birinin hatası ötekini atlatmaz', async () => {
    const eski = { key: 'title:Yapım 1:2020', title: 'Yapım 1', year: '2020', like: 1, watchlist: false }
    oturum.sb = sahteBulut([eski, kayit(1)], { yazma: (_t, key) => (key === eski.key ? { error: { message: 'x' } } : undefined) })
    const r = kur()
    await hazir(r)
    isaretle(r, 1, DURUM_BAYILMA)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2))
    expect(oturum.sb.tablo.get(eski.key).like).toBe(1)
  })

  // Bağlantı koparsa, sunucu hata dönerse ya da sekme istek sürerken kapanırsa.
  it.each([
    ['hata dönerse', () => ({ error: { message: 'dolu' } })],
    ['koparsa', () => { throw new TypeError('Failed to fetch') }],
    ['yarım kalırsa', () => new Promise(() => {})],
  ])('liste eldeyken verilen karar %s sonraki açılışta uygulanır', async (_ad, yazma) => {
    oturum.sb = sahteBulut([kayit(1, { like: 0, watchlist: true }), kayit(2), kayit(3)])
    const ilk = kur()
    await hazir(ilk)
    oturum.sb.yazma = yazma
    isaretle(ilk, 1, DURUM_BAYILMA)
    isaretle(ilk, 2, DURUM_YOK)
    isaretle(ilk, 3, DURUM_BAYILMA)
    act(() => ilk.result.current.geriAl())
    await waitFor(() => expect(oturum.sb.yazilanlar.length).toBeGreaterThanOrEqual(3))
    ilk.unmount()

    oturum.sb.yazma = () => {}
    const r = kur()
    await hazir(r)
    expect([1, 2, 3].map(i => durum(r, i))).toEqual([DURUM_BAYILMA, DURUM_YOK, DURUM_BEGENI])
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2))
    expect([...oturum.sb.tablo.keys()]).toEqual([anahtar(1), anahtar(3)])
    await waitFor(() => expect(defter()).toEqual([]))
  })

  it('işaret yazılıp "geri al" yazılamazsa sonraki açılışta geri alınmış olur', async () => {
    oturum.sb = sahteBulut([kayit(1, { like: 0, watchlist: true })])
    const ilk = kur()
    await hazir(ilk)
    isaretle(ilk, 1, DURUM_BAYILMA)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2))
    oturum.sb.yazma = () => ({ error: { message: 'x' } })
    act(() => ilk.result.current.geriAl())
    await waitFor(() => expect(uyarilar).toHaveBeenCalled())
    ilk.unmount()
    oturum.sb.yazma = () => {}
    const r = kur()
    await hazir(r)
    expect(durum(r, 1)).toBe(DURUM_IZLEME)
  })

  it('yazılan karar defterde kalmaz: başka cihazın sonraki kararını ezmez', async () => {
    const r = kur()
    await hazir(r)
    isaretle(r, 1, DURUM_BEGENI)
    expect(defter()).toHaveLength(1)
    await waitFor(() => expect(defter()).toEqual([]))
  })

  it('ağ dönünce gidemeyen karar kendiliğinden, kaydın son hâliyle gider', async () => {
    const r = kur()
    await hazir(r)
    oturum.sb.yazma = () => { throw new TypeError('Failed to fetch') }
    isaretle(r, 1, DURUM_BEGENI)
    isaretle(r, 1, DURUM_BAYILMA)
    await waitFor(() => expect(oturum.sb.yazilanlar).toHaveLength(2))
    oturum.sb.yazma = () => {}
    await agGeldi()
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1))?.like).toBe(2))
    await waitFor(() => expect(defter()).toEqual([]))
    const once = oturum.sb.yazilanlar.length
    await agGeldi()
    expect(oturum.sb.yazilanlar).toHaveLength(once)
  })

  it('alınamamış liste ağ dönünce kendiliğinden gelir, bekleyen karar üstüne uygulanır', async () => {
    oturum.sb = sahteBulut([kayit(1, { like: 2 }), kayit(2)], { okuma: () => ({ error: { message: 'kopuk' } }) })
    const r = kur()
    await waitFor(() => expect(uyarilar).toHaveBeenCalled())
    isaretle(r, 1, DURUM_IZLEME)
    expect(r.result.current.hazir).toBe(false)
    oturum.sb.okuma = () => {}
    await agGeldi()
    await hazir(r)
    expect([durum(r, 1), durum(r, 2)]).toEqual([DURUM_IZLEME, DURUM_BEGENI])
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).watchlist).toBe(true))
  })

  // Yenilenemeyen oturumda istek anonim gider; RLS silmeyi "0 satır, hata yok" diye geçirir.
  it('oturum yenilenemediyse silme gönderilmez ve yapılmış sayılmaz', async () => {
    oturum.sb = sahteBulut([kayit(1)])
    const r = kur()
    await hazir(r)
    const { getSession } = oturum.sb.auth
    oturum.sb.auth.getSession = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } })
    isaretle(r, 1, DURUM_YOK)
    await waitFor(() => expect(uyarilar).toHaveBeenCalled())
    expect(oturum.sb.yazilanlar).toEqual([])
    oturum.sb.auth.getSession = getSession
    await agGeldi()
    await waitFor(() => expect(oturum.sb.tablo.size).toBe(0))
  })

  // Dolu depo okunur ama yazılamaz; kapalı depo ikisini de reddeder.
  describe.each([['dolu', ['setItem']], ['kapalı', ['setItem', 'getItem']]])('yerel depo %s', (_ad, yontemler) => {
    const depoyuBoz = () => yontemler.forEach(y => vi.spyOn(Storage.prototype, y).mockImplementation(() => { throw new Error('depo') }))

    it('gidemeyen karar ağ dönünce yine gider', async () => {
      oturum.sb = sahteBulut([kayit(1)])
      const r = kur()
      await hazir(r)
      depoyuBoz()
      oturum.sb.yazma = () => { throw new TypeError('Failed to fetch') }
      isaretle(r, 1, DURUM_BAYILMA)
      await waitFor(() => expect(oturum.sb.yazilanlar).toHaveLength(1))
      oturum.sb.yazma = () => {}
      await agGeldi()
      await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2))
    })

    it('liste gelmeden verilen karar liste gelince yine uygulanır', async () => {
      oturum.sb = sahteBulut([kayit(1)], { okuma: () => ({ error: { message: 'kopuk' } }) })
      const r = kur()
      await waitFor(() => expect(uyarilar).toHaveBeenCalled())
      depoyuBoz()
      isaretle(r, 1, DURUM_BAYILMA)
      oturum.sb.okuma = () => {}
      await agGeldi()
      await hazir(r)
      expect(durum(r, 1)).toBe(DURUM_BAYILMA)
      await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2))
    })
  })

  it('takılan yazma başka kaydı bekletmez; süre sınırında bırakılır, aynı kaydın sonraki yazması gider', async () => {
    const r = kur()
    await hazir(r)
    vi.useFakeTimers()
    oturum.sb.yazma = (tur, key) => (tur === 'yaz' && key === anahtar(1) ? new Promise(() => {}) : undefined)
    isaretle(r, 1, DURUM_BEGENI)
    isaretle(r, 2, DURUM_BEGENI)
    isaretle(r, 1, DURUM_YOK)
    await act(() => vi.advanceTimersByTimeAsync(9_000))
    expect(oturum.sb.yazilanlar).toEqual([`yaz ${anahtar(1)}`, `yaz ${anahtar(2)}`])
    await act(() => vi.advanceTimersByTimeAsync(1_500))
    expect(oturum.sb.yazilanlar.at(-1)).toBe(`sil ${anahtar(1)}`)
  })

  it('yanıtsız bulut okuması süre sınırında bırakılır, ekranda yerel liste kalır', async () => {
    vi.useFakeTimers()
    yerelYaz(kayit(1))
    oturum.sb = sahteBulut([], { okuma: () => new Promise(() => {}) })
    const r = kur()
    await act(() => vi.advanceTimersByTimeAsync(9_000))
    expect(r.result.current.syncing).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(1_500))
    expect(r.result.current).toMatchObject({ syncing: false, hazir: false, count: 1 })
  })

  it('bozuk defter açılışı engellemez', async () => {
    localStorage.setItem('streamtr-favori-bekleyen', '[null,{"id":1},{"id":"x","key":"k","item":{},"hedef":1,"taban":0}]')
    localStorage.setItem('streamtr-favori-tasinan', '{"u1":"x"}')
    yerelYaz(kayit(1))
    const r = kur()
    await hazir(r)
    expect(r.result.current.count).toBe(1)
  })
})

describe('iki sekme', () => {
  const baskaSekme = (yeni) => act(() => {
    yerelYaz(...yeni)
    window.dispatchEvent(new StorageEvent('storage', { key: 'streamtr-favorites', newValue: localStorage.getItem('streamtr-favorites') }))
  })

  it('oturumsuz: başka sekmenin işareti bu sekmenin işaretiyle silinmez', async () => {
    oturum.user = null
    const r = kur()
    await hazir(r)
    baskaSekme([kayit(1)])
    expect(durum(r, 1)).toBe(DURUM_BEGENI)
    isaretle(r, 2, DURUM_BAYILMA)
    expect(yerel().map(k => k.key).sort()).toEqual([anahtar(1), anahtar(2)])
  })

  it('oturumlu: ekrandaki bulut listesi yerel listeyle değişmez', async () => {
    oturum.sb = sahteBulut([kayit(1)])
    const r = kur()
    await hazir(r)
    baskaSekme([kayit(2)])
    expect(r.result.current.saved.map(k => k.key)).toEqual([anahtar(1)])
  })

  it('listesi geç gelen sekme, öteki sekmenin tamamladığı eski kararı yeniden uygulamaz', async () => {
    oturum.sb = sahteBulut([kayit(1)])
    const ilk = kur()
    await hazir(ilk)
    const silme = kapi()
    oturum.sb.yazma = () => silme.soz
    isaretle(ilk, 1, DURUM_YOK)
    oturum.sb.okuma = () => ({ error: { message: 'kopuk' } })
    const ikinci = kur() // silme kararını defterden alır, listesi gelmez
    await waitFor(() => expect(uyarilar).toHaveBeenCalled())

    await act(async () => silme.ac())
    await waitFor(() => expect(defter()).toEqual([]))
    isaretle(ilk, 1, DURUM_BAYILMA)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1))?.like).toBe(2))
    await waitFor(() => expect(defter()).toEqual([]))

    oturum.sb.okuma = () => {}
    await agGeldi()
    await hazir(ikinci)
    expect(durum(ikinci, 1)).toBe(DURUM_BAYILMA)
    expect(oturum.sb.tablo.get(anahtar(1))?.like).toBe(2)
  })

  it('birlikte bekleyen iki karardan biri öteki sekmede geçersiz kaldıysa yalnız kalanı gönderilir', async () => {
    const ikinci = kur()
    await hazir(ikinci)
    const okuma = kapi()
    oturum.sb.okuma = () => okuma.soz
    oturum.sb.yazma = () => { throw new TypeError('Failed to fetch') }
    const ilk = kur()
    isaretle(ilk, 1, DURUM_BEGENI)
    isaretle(ilk, 2, DURUM_BEGENI)
    await act(async () => okuma.ac())
    await hazir(ilk)
    await waitFor(() => expect(oturum.sb.yazilanlar).toHaveLength(2))

    oturum.sb.yazma = () => {}
    isaretle(ikinci, 1, DURUM_BAYILMA)
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(1))?.like).toBe(2))
    await agGeldi()
    await waitFor(() => expect(oturum.sb.tablo.get(anahtar(2))?.like).toBe(1))
    expect(oturum.sb.tablo.get(anahtar(1)).like).toBe(2)
    expect(defter()).toEqual([])
  })

  it('başka sekmenin gidememiş kararı defterden silinmez; aynı yapımda sonraki kesin karar geçerlidir', async () => {
    const r = kur()
    await hazir(r)
    const oteki = (i) => ({ id: `s${i}`, kimlik: 'u1', key: anahtar(i), item: yapim(i), hedef: DURUM_IZLEME, taban: -1 })
    localStorage.setItem('streamtr-favori-bekleyen', JSON.stringify([oteki(1), oteki(2)]))
    isaretle(r, 1, DURUM_BEGENI)
    await waitFor(() => expect(oturum.sb.tablo.size).toBe(1))
    await waitFor(() => expect(defter().map(b => b.id)).toEqual(['s2']))
  })
})
