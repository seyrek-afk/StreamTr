import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { kayitDizini, kayitSuzgeci } from '../lib/kayit.js'
import { HAFIZA_ANAHTARLARI, programYaz } from '../lib/hafiza.js'

const oturum = vi.hoisted(() => ({ user: null, loading: false, sb: null }))
vi.mock('../lib/supabase.js', () => ({
  getSupabase: async () => oturum.sb,
  get isSupabaseConfigured() { return oturum.sb !== null },
}))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: oturum.user, loading: oturum.loading }) }))

const {
  FavoritesProvider, useFavorites, durumOf, migrateSaved,
  DURUM_YOK, DURUM_BEGENI, DURUM_BAYILMA, DURUM_IZLEME, DURUM_GIZLI,
} = await import('../contexts/FavoritesContext.jsx')
const { default: UndoToast } = await import('../components/UndoToast.jsx')

const wrapper = ({ children }) => <FavoritesProvider>{children}<UndoToast /></FavoritesProvider>
const kur = () => renderHook(() => useFavorites(), { wrapper })
const matrix = { title: 'Matrix', originalTitle: 'The Matrix', year: '1999', _tmdbId: 603, _mediaType: 'movie', genres: ['Aksiyon'] }
const bbTmdb = { title: 'Breaking Bad', originalTitle: 'Breaking Bad', year: '2008', _tmdbId: 1396, _mediaType: 'tv', genres: ['Suç'] }
const saklanan = () => JSON.parse(localStorage.getItem('streamtr-favorites'))

// Bellekte duran "favorites" tablosu; gerçek istemcinin zincirini taklit eder.
function sahteTablo(satirlar = []) {
  const tablo = new Map(satirlar.map(s => [s.key, s]))
  const gunluk = []
  const secim = () => {
    const sonuc = Promise.resolve({ data: [...tablo.values()].map(item => ({ key: item.key, item })), error: null })
    const zincir = { eq: () => zincir, order: () => sonuc, then: (...a) => sonuc.then(...a) }
    return zincir
  }
  return {
    tablo, gunluk,
    auth: { getSession: async () => ({ data: { session: { user: oturum.user } } }) },
    from: () => ({
      select: secim,
      upsert: async (v) => { [].concat(v).forEach(r => { gunluk.push(['yaz', r.key]); tablo.set(r.key, r.item) }); return { error: null } },
      delete: () => ({ eq: () => ({ eq: async (_s, key) => { gunluk.push(['sil', key]); tablo.delete(key); return { error: null } } }) }),
    }),
  }
}

beforeEach(() => {
  localStorage.clear()
  Object.assign(oturum, { user: null, loading: false, sb: null })
})
afterEach(() => vi.restoreAllMocks())

describe('"Bana göre değil"', () => {
  it('hiçbir listeye, tohuma ya da sayaca girmez; ayrı durum olarak okunur', () => {
    const { result } = kur()
    act(() => result.current.setDurum(matrix, DURUM_GIZLI))
    const f = result.current
    expect(f.durum(matrix)).toBe(DURUM_GIZLI)
    expect(f.gizliler.map(k => k.title)).toEqual(['Matrix'])
    expect([f.liked, f.loved, f.watchlist, f.tohum]).toEqual([[], [], [], []])
    expect(f.count).toBe(0)
    expect(saklanan()[0]).toMatchObject({ like: 0, watchlist: false, gizli: true })
  })

  it('öteki durumlarla birbirini dışlar', () => {
    const { result } = kur()
    act(() => result.current.setDurum(matrix, DURUM_BAYILMA))
    act(() => result.current.setDurum(matrix, DURUM_GIZLI))
    expect(result.current.loved).toEqual([])
    act(() => result.current.setDurum(matrix, DURUM_IZLEME))
    expect(result.current.gizliler).toEqual([])
    expect(saklanan()[0]).toMatchObject({ like: 0, watchlist: true, gizli: false })
  })

  it('bildirim çıkar, geri alınca önceki beğeni döner', () => {
    const { result } = kur()
    act(() => result.current.setDurum(matrix, DURUM_BEGENI))
    act(() => result.current.setDurum(matrix, DURUM_GIZLI))
    expect(document.body.textContent).toContain('"Matrix" artık önerilmeyecek')
    act(() => result.current.geriAl())
    expect(result.current.durum(matrix)).toBe(DURUM_BEGENI)
    expect(result.current.sonIslem).toBeNull()
  })

  it('kayıtsız yapımda geri alma kaydı tümüyle kaldırır', () => {
    const { result } = kur()
    act(() => result.current.setDurum(matrix, DURUM_GIZLI))
    act(() => result.current.geriAl())
    expect(result.current.saved).toEqual([])
  })

  // Yayındaki eski sürüm gizli kaydı beğeniye çevirince `gizli` alanını bilmeden taşır.
  it('eski istemciden gelen gizli + beğeni kaydı beğenidir', () => {
    const [begeni, izleme] = migrateSaved([
      { key: 'a', title: 'A', like: 1, watchlist: false, gizli: true },
      { key: 'b', title: 'B', like: 0, watchlist: true, gizli: true },
    ])
    expect([durumOf(begeni), begeni.gizli]).toEqual([DURUM_BEGENI, false])
    expect([durumOf(izleme), izleme.gizli]).toEqual([DURUM_IZLEME, false])
    const temiz = { key: 'c', like: 0, watchlist: false, gizli: true }
    expect(migrateSaved([temiz])[0]).toBe(temiz)
  })

  it('oturumluyken aynı tabloya yazılır', async () => {
    oturum.sb = sahteTablo()
    oturum.user = { id: 'u1' }
    const { result } = kur()
    await waitFor(() => expect(result.current.hazir).toBe(true))
    act(() => result.current.setDurum(matrix, DURUM_GIZLI))
    await waitFor(() => expect(oturum.sb.tablo.get('tmdb:movie:603')).toMatchObject({ like: 0, watchlist: false, gizli: true }))
  })

  it('hızlı geri alma buluta sırayla yazılır', async () => {
    oturum.sb = sahteTablo()
    oturum.user = { id: 'u1' }
    const { result } = kur()
    await waitFor(() => expect(result.current.hazir).toBe(true))
    act(() => { result.current.setDurum(matrix, DURUM_GIZLI) })
    act(() => { result.current.geriAl() })
    await waitFor(() => expect(oturum.sb.gunluk).toEqual([['yaz', 'tmdb:movie:603'], ['sil', 'tmdb:movie:603']]))
    expect(oturum.sb.tablo.size).toBe(0)
  })
})

describe('çift kayıtlar', () => {
  const bbYerel = { key: 'title:Breaking Bad:2008', title: 'Breaking Bad', year: 2008, genres: ['Suç'], like: 1, watchlist: false }
  const bbKayit = { ...bbTmdb, key: 'tmdb:tv:1396', tmdbId: 1396, mediaType: 'tv', posterPath: '/bb.jpg', like: 2, watchlist: false }
  const baska = { key: 'title:Dark:2017', title: 'Dark', year: 2017, genres: [], like: 1, watchlist: false }
  const yukle = (...k) => localStorage.setItem('streamtr-favorites', JSON.stringify(k))

  it('görüntüde tek yapımdır: güçlü durum ve TMDB\'li kayıt; veri silinmez', () => {
    yukle(bbYerel, baska, bbKayit)
    const { result } = kur()
    expect(result.current.loved.map(k => k.key)).toEqual(['tmdb:tv:1396'])
    expect(result.current.liked.map(k => k.title)).toEqual(['Dark'])
    expect(result.current.count).toBe(2)
    expect(result.current.tohum.map(k => [k.title, k._w])).toEqual([['Breaking Bad', 2], ['Dark', 1]])
    expect(result.current.saved).toHaveLength(3)
    expect(result.current.durum(bbTmdb)).toBe(DURUM_BAYILMA)
  })

  it('özgün ad üzerinden de birleşir', () => {
    const { gruplar } = kayitDizini([
      { title: 'Yüzüklerin Efendisi: Yüzük Kardeşliği', originalTitle: 'The Lord of the Rings: The Fellowship of the Ring', year: 2001, tmdbId: 120, mediaType: 'movie' },
      { title: 'The Lord of the Rings: The Fellowship of the Ring', year: '2001' },
    ])
    expect(gruplar).toHaveLength(1)
  })

  it('ikisinin de farklı TMDB kimliği varsa birleşmez; kimliksiz kayıt ikisini köprülemez', () => {
    const dizi = { title: 'Ayna', year: '2020', tmdbId: 1, mediaType: 'tv' }
    const film = { title: 'Ayna', year: '2020', tmdbId: 2, mediaType: 'movie' }
    const yerel = { title: 'Ayna', year: 2020 }
    expect(kayitDizini([dizi, film]).gruplar).toHaveLength(2)
    const { gruplar } = kayitDizini([yerel, dizi, film])
    expect(gruplar.map(g => g.length)).toEqual([2, 1])
    expect(kayitSuzgeci([dizi])(film)).toBe(false)
    expect(kayitSuzgeci([yerel])(film)).toBe(true)
  })

  it('durum eşlerin hepsine yazılır, kaldırınca hepsi kalkar, geri alınca hepsi eski hâline ve yerine döner', () => {
    yukle(bbYerel, baska, bbKayit)
    const { result } = kur()
    act(() => result.current.setDurum(bbTmdb, DURUM_IZLEME))
    expect(saklanan().map(k => k.watchlist)).toEqual([true, false, true])
    act(() => result.current.geriAl())
    expect(saklanan().map(k => k.like)).toEqual([1, 1, 2])

    act(() => result.current.setDurum(bbTmdb, DURUM_YOK))
    expect(result.current.saved.map(k => k.title)).toEqual(['Dark'])
    act(() => result.current.geriAl())
    expect(result.current.saved.map(k => [k.key, k.like])).toEqual([[bbYerel.key, 1], [baska.key, 1], [bbKayit.key, 2]])
  })

  it('başlıkla duran kayda TMDB kartından dokununca ikinci kayıt doğmaz', () => {
    yukle(bbYerel)
    const { result } = kur()
    expect(result.current.durum(bbTmdb)).toBe(DURUM_BEGENI)
    act(() => result.current.setDurum(bbTmdb, DURUM_GIZLI))
    expect(result.current.saved).toHaveLength(1)
    expect(result.current.durum(bbTmdb)).toBe(DURUM_GIZLI)
  })
})

describe('çıkışta keşif hafızası', () => {
  const doldur = () => {
    programYaz(1, 'a', [{ ...matrix }])
    localStorage.setItem(HAFIZA_ANAHTARLARI.profil, '{"paylar":{"suc":1}}')
    localStorage.setItem(HAFIZA_ANAHTARLARI.gosterim, '{"x":[null,1]}')
  }
  const dolu = () => ['program', 'profil', 'gosterim'].filter(a => localStorage.getItem(HAFIZA_ANAHTARLARI[a]) !== null)

  it('açılışta oturum yüklenirken "kullanıcı yok" silme sayılmaz', async () => {
    oturum.sb = sahteTablo()
    oturum.loading = true
    doldur()
    const { result, rerender } = kur()
    expect(result.current.hazir).toBe(false)
    expect(dolu()).toHaveLength(3)
    Object.assign(oturum, { user: { id: 'u1' }, loading: false })
    rerender()
    await waitFor(() => expect(result.current.hazir).toBe(true))
    expect(dolu()).toHaveLength(3)
    expect(result.current.cikisNo).toBe(0)
  })

  it('oturumsuz kullanıcı için de silinmez', async () => {
    oturum.sb = sahteTablo()
    doldur()
    const { result } = kur()
    await waitFor(() => expect(result.current.hazir).toBe(true))
    expect(dolu()).toHaveLength(3)
  })

  it('gerçek çıkış profil, program ve gösterim kaydını siler; yerel liste kalır', async () => {
    oturum.sb = sahteTablo([{ key: 'tmdb:movie:603', title: 'Matrix', like: 2, watchlist: false }])
    oturum.user = { id: 'u1' }
    localStorage.setItem('streamtr-favorites', '[]')
    const { result, rerender } = kur()
    await waitFor(() => expect(result.current.loved).toHaveLength(1))
    doldur()
    oturum.user = null
    rerender()
    await waitFor(() => expect(result.current.cikisNo).toBe(1))
    expect(dolu()).toEqual([])
    expect(result.current.loved).toEqual([])
    expect(saklanan()).toEqual([])
  })

  it('hesap değişince de silinir', async () => {
    oturum.sb = sahteTablo()
    oturum.user = { id: 'u1' }
    const { result, rerender } = kur()
    await waitFor(() => expect(result.current.hazir).toBe(true))
    doldur()
    oturum.user = { id: 'u2' }
    rerender()
    await waitFor(() => expect(result.current.cikisNo).toBe(1))
    expect(dolu()).toEqual([])
  })

  it('bulut listesi alınamazsa hazır sayılmaz (eldeki profil korunur)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    oturum.sb = { ...sahteTablo(), from: () => { throw new Error('ağ yok') } }
    oturum.user = { id: 'u1' }
    const { result } = kur()
    await waitFor(() => expect(result.current.syncing).toBe(false))
    expect(result.current.hazir).toBe(false)
  })
})
