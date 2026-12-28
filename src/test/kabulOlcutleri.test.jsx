// Kabul ölçütü 1 ve 4'ün uygulama düzeyi boşlukları: her işleve ulaşılıyor mu,
// tercihler kalıcı mı, katmanlar geri tuşu ve Escape ile doğru kapanıyor mu.
// Gerçek bileşenler; yalnız ağ taklit. Rol sorguları bilerek bir kapsayıcıyla
// sınırlıdır: bütün belgede düğme aramak jsdom'da saniyeler sürüyor.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, act, cleanup } from '@testing-library/react'
import React from 'react'
import App from '../App.jsx'
import { DeviceProvider } from '../contexts/DeviceContext.jsx'
import { FavoritesProvider } from '../contexts/FavoritesContext.jsx'
import { ThemeProvider } from '../contexts/ThemeContext.jsx'
import { providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => null, isSupabaseConfigured: false }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: null, isAuthed: false, configured: false, loading: false, signOut: () => {} }) }))

// Bütün uygulamayı çizen testler jsdom'da yavaş; ölçülen şey hız değil.
vi.setConfig({ testTimeout: 20_000 })

let istekler, telefonMu
const discover = () => istekler.filter(u => u.pathname.includes('/discover/'))
const ham = (medya, i) => ({
  id: (medya === 'tv' ? 1 : 2) * 100_000 + i, vote_count: 10_000 - i, vote_average: 8, genre_ids: [[80], [9648], [35]][i % 3],
  ...(medya === 'tv' ? { name: `Dizi ${i}x`, first_air_date: '2020-01-01' } : { title: `Film ${i}x`, release_date: '2020-01-01' }),
})

function yanit(u) {
  if (u.pathname.endsWith('/watch/providers')) return { results: {} }
  if (u.pathname.includes('/trending/')) return { total_pages: 1, results: [1, 2, 3].map(i => ({ ...ham('tv', i), media_type: 'tv' })) }
  if (u.pathname.includes('/discover/')) {
    const medya = u.pathname.split('/').at(-1), no = Number(u.searchParams.get('page'))
    return { total_pages: 39, total_results: 780, results: Array.from({ length: 20 }, (_, i) => ham(medya, (no - 1) * 20 + i)) }
  }
  return { results: [], cast: [], crew: [] }
}

const hazir = () => waitFor(() => expect(document.querySelector('.iskelet')).toBeNull())
async function ac({ telefon = false } = {}) {
  telefonMu = telefon
  const kok = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'root' }))
  const r = render(<ThemeProvider><DeviceProvider><FavoritesProvider><App /></FavoritesProvider></DeviceProvider></ThemeProvider>, { container: kok })
  await hazir()
  return { ...r, kapat: () => { r.unmount(); kok.remove() } }
}

const icinde = (secici) => within(document.querySelector(secici))
const cumle = () => document.querySelector('.cumle').textContent.replace(/\s+/g, ' ').trim()
const sozcuk = (ad) => icinde('.cumle').getByRole('button', { name: ad })
const tepside = (ad) => fireEvent.click(icinde('.tepsi').getByRole('button', { name: ad }))
const sec = async (soz, secenek) => { fireEvent.click(sozcuk(soz)); tepside(secenek); await hazir() }
const bant = (ad) => fireEvent.click(icinde('.bant').getByRole('button', { name: ad }))
// Geri tuşu: geçmiş bir önceki girişin durumuna döner, popstate gelir.
const geriTusu = (durum) => act(() => {
  window.history.replaceState(durum, '', '/')
  window.dispatchEvent(new PopStateEvent('popstate', { state: durum }))
})
const animasyonAnahtari = () => {
  bant('Hesap ve ayarlar')
  return icinde('.bant').getByRole('switch', { name: 'Animasyonları göster' })
}

const ilkMatchMedia = window.matchMedia
beforeEach(() => {
  localStorage.clear()
  istekOnbelleginiTemizle()
  providerCache.clear()
  istekler = []
  telefonMu = false
  window.history.replaceState(null, '', '/')
  window.scrollTo = vi.fn()
  window.matchMedia = vi.fn((q) => ({
    matches: telefonMu && ['(max-width: 719px)', '(max-width: 1079px)', '(pointer: coarse)'].includes(q),
    media: q, addEventListener() {}, removeEventListener() {},
  }))
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = new URL(url)
    istekler.push(u)
    return { ok: true, status: 200, headers: new Headers(), json: async () => yanit(u) }
  }))
})
afterEach(() => {
  window.matchMedia = ilkMatchMedia
  document.documentElement.removeAttribute('style')
  delete document.documentElement.dataset.ff
  delete document.documentElement.dataset.input
  document.body.style.overflow = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  // cleanup React kökünü kaldırır, elle eklenen kapsayıcıyı değil.
  cleanup()
  document.getElementById('root')?.remove()
})

describe('eski sekmelerin ve süzgeçlerin karşılığı', () => {
  it('gündem (eski Trend) cümleden açılır: program yok, haftanın başlığı, gündem sırası', async () => {
    await ac()
    await sec('bir koşul daha', 'bu hafta konuşulsun')
    expect(cumle()).toContain('bu hafta konuşulsun')
    expect(document.querySelector('h1').textContent).toBe('Bu hafta konuşulanlar')
    expect(document.querySelector('.program')).toBeNull()
    expect(icinde('.izgara').getByRole('button', { name: 'Gündem sırası' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelectorAll('.izgara .kart')).toHaveLength(3)
    expect(istekler.some(u => u.pathname.includes('/trending/'))).toBe(true)
  })

  it('tür ve yıl seçimi sunucu sorgusuna çevrilir', async () => {
    await ac()
    fireEvent.click(sozcuk('bir koşul daha'))
    tepside('Tür seç')
    tepside('türü komedi olsun')
    await hazir()
    expect(discover().at(-1).searchParams.get('with_genres')).toBe('35')
    await sec('bir koşul daha', "90'lardan önce olsun")
    expect(discover().at(-1).searchParams.get('first_air_date.lte')).toBe('1989-12-31')
    expect(discover().at(-1).searchParams.get('with_genres')).toBe('35')
  })

  it('yalnız "ne" hatırlanır: platform, yıl ve sıralama yeniden açılışta varsayılandır', async () => {
    const ilk = await ac()
    await sec('bir dizi', 'dizi ya da film')
    await sec('bir koşul daha', "Netflix'te olsun")
    await sec('bir koşul daha', 'son yıllardan olsun')
    fireEvent.click(icinde('.izgara').getByRole('button', { name: 'En yeni' }))
    await hazir()
    ilk.kapat()

    await ac()
    expect(cumle()).toBe('Bu akşam dizi ya da film istiyorum, ne hissettirirse hissettirsin. bir koşul daha')
    expect(icinde('.izgara').getByRole('button', { name: 'Günün programı' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('animasyon tercihi (hesap menüsü)', () => {
  it('varsayılan gizli; açınca sorgudan 16 çıkar, tercih yeniden açılışta sürer', async () => {
    const ilk = await ac()
    const haric = () => discover().at(-1).searchParams.get('without_genres').split(',')
    expect(haric()).toContain('16')
    const anahtar = animasyonAnahtari()
    expect(anahtar).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(anahtar)
    await hazir()
    expect(haric()).not.toContain('16')
    ilk.kapat()

    istekOnbelleginiTemizle()
    await ac()
    expect(haric()).not.toContain('16')
    expect(animasyonAnahtari()).toHaveAttribute('aria-checked', 'true')
  })
})

describe('depo kapalı', () => {
  // İkinci satır ilkini daraltır: kırmızı kalan yalnız tema kaydıysa suçlu odur.
  it.each([
    ['tümüyle', () => true],
    ['tema kaydı dışında', (anahtar) => anahtar !== 'streamtr-theme'],
  ])('%s: uygulama açılır, seçim ve animasyon tercihi oturum boyunca çalışır', async (_ad, kapali) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const m of ['getItem', 'setItem', 'removeItem']) {
      const gercek = Storage.prototype[m]
      vi.spyOn(Storage.prototype, m).mockImplementation(function (anahtar, ...gerisi) {
        if (kapali(anahtar)) throw new Error('kapalı')
        return gercek.call(this, anahtar, ...gerisi)
      })
    }
    await ac()
    expect(document.querySelectorAll('.program .kart')).toHaveLength(10)
    await sec('bir dizi', 'bir film')
    expect(cumle()).toContain('bir film istiyorum')
    fireEvent.click(animasyonAnahtari())
    await hazir()
    expect(discover().at(-1).searchParams.has('without_genres')).toBe(false)
  })
})

describe('katmanlar: odak, kilit ve geri tuşu', () => {
  it('ikinci adımdaki tepsi Escape ile kapanır, odak "bir koşul daha"ya döner', async () => {
    await ac()
    fireEvent.click(sozcuk('bir koşul daha'))
    tepside('Ülke seç')
    expect(document.activeElement.closest('.tepsi')).toBeTruthy()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(document.querySelector('.tepsi')).toBeNull()
    expect(document.activeElement).toBe(sozcuk('bir koşul daha'))
  })

  it('arama katmanı sayfayı kilitler; kapatınca kilit ve inert kalkar', async () => {
    await ac()
    bant('Ara')
    const kok = document.getElementById('root')
    await waitFor(() => expect(kok.inert).toBe(true))
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.click(icinde('.arama').getByRole('button', { name: 'Aramayı kapat' }))
    expect(document.querySelector('.arama')).toBeNull()
    expect(kok.inert).toBe(false)
    expect(document.body.style.overflow).toBe('')
  })

  it('ayrıntı: içine dokunmak kapatmaz, dışı kapatır; kart açmak sayfayı kaydırmaz', async () => {
    await ac()
    fireEvent.click(document.querySelector('.program .kart-ac'))
    const pencere = await screen.findByRole('dialog')
    fireEvent.click(pencere)
    expect(screen.queryByRole('dialog')).not.toBeNull()
    fireEvent.click(document.querySelector('.modal-scrim'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('telefonda geri tuşu aramayı, sonra Listem\'i kapatır', async () => {
    await ac({ telefon: true })
    const programda = window.history.state
    bant('Listem')
    expect(document.querySelector('.cumle').textContent).toBe('Listelerin henüz boş.')
    const listemde = window.history.state
    expect(listemde).not.toEqual(programda)
    bant('Ara')
    await waitFor(() => expect(document.querySelector('.arama')).toBeTruthy())
    geriTusu(listemde)
    expect(document.querySelector('.arama')).toBeNull()
    expect(document.querySelector('.cumle').textContent).toBe('Listelerin henüz boş.')
    geriTusu(programda)
    expect(cumle()).toContain('Bu akşam bir dizi istiyorum')
  })
})

describe('arama ile ayrıntı arasında', () => {
  let ayrintiGeldi
  const film = { id: 603, media_type: 'movie', title: 'Matrix', original_title: 'The Matrix', release_date: '1999-03-31', vote_average: 8, vote_count: 9000, popularity: 9, overview: 'Neo.' }
  async function oneriSec({ beklet = false } = {}) {
    ayrintiGeldi = () => {}
    const kapi = beklet ? new Promise(coz => { ayrintiGeldi = coz }) : null
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const u = new URL(url)
      if (u.pathname.endsWith('/movie/603')) await kapi
      const json = u.pathname.endsWith('/search/multi') ? { results: [film] } : u.pathname.endsWith('/movie/603') ? film : yanit(u)
      return { ok: true, status: 200, headers: new Headers(), json: async () => json }
    }))
    await ac()
    bant('Ara')
    const kutu = icinde('.arama').getByRole('searchbox')
    fireEvent.change(kutu, { target: { value: 'matri' } })
    const oneri = await waitFor(() => icinde('.arama').getByRole('button', { name: /Matrix/ }), { timeout: 3000 })
    oneri.focus()
    fireEvent.click(oneri)
    return kutu
  }

  it('ayrıntı kapanınca odak arkadaki kilitli sayfaya değil aramaya döner', async () => {
    await oneriSec()
    await waitFor(() => expect(document.querySelector('.modal-detail')).not.toBeNull())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.modal-detail')).toBeNull()
    expect(document.querySelector('.arama').contains(document.activeElement)).toBe(true)
    expect(document.activeElement.closest('[inert]')).toBeNull()
  })

  it('ayrıntı yüklenirken yazılan yeni arama silinmez, geç gelen ayrıntı açılmaz', async () => {
    const kutu = await oneriSec({ beklet: true })
    await waitFor(() => expect(icinde('.arama').getByText(/yükleniyor/)).toBeTruthy())
    fireEvent.change(kutu, { target: { value: 'dune' } })
    expect(icinde('.arama').queryByText(/yükleniyor/)).toBeNull()
    await act(async () => { ayrintiGeldi(); await new Promise(coz => setTimeout(coz, 20)) })
    expect(document.querySelector('.modal-detail')).toBeNull()
    expect(kutu.value).toBe('dune')
  })
})

describe('telefonda hesap menüsü', () => {
  const kaydir = (y) => act(() => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true, writable: true })
    window.dispatchEvent(new Event('scroll'))
  })
  afterEach(() => { delete window.scrollY })

  it('açıkken sayfa kayınca bant daralmaz, menü durur; kapanınca odak görünür düğmede kalır', async () => {
    await ac({ telefon: true })
    bant('Hesap ve ayarlar')
    kaydir(400)
    expect(document.querySelector('.bant-ust').hidden).toBe(false)
    expect(document.querySelector('.acct-menu')).not.toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.acct-menu')).toBeNull()
    expect(document.querySelector('.bant-ust').hidden).toBe(false)
    expect(document.activeElement).toBe(icinde('.bant').getByRole('button', { name: 'Hesap ve ayarlar' }))
    kaydir(500)
    expect(document.querySelector('.bant-ust').hidden).toBe(true)
  })
})

describe('sonucun tümü programa sığınca', () => {
  it('altına boş ızgara bölümü çizilmez', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const u = new URL(url)
      const json = u.pathname.includes('/discover/')
        ? { total_pages: 1, total_results: 6, results: u.searchParams.get('page') === '1' ? Array.from({ length: 6 }, (_, i) => ham('tv', i)) : [] }
        : yanit(u)
      return { ok: true, status: 200, headers: new Headers(), json: async () => json }
    }))
    await ac()
    expect(document.querySelectorAll('.program .kart')).toHaveLength(6)
    expect(document.querySelector('.izgara')).toBeNull()
  })
})

describe('"Bana göre değil" masaüstünde', () => {
  it('karttan tek dokunuş: program 9\'a iner, geri al kartı yerine koyar', async () => {
    await ac()
    const adlar = () => [...document.querySelectorAll('.program .kart-ad')].map(e => e.textContent)
    const once = adlar()
    const ucuncu = document.querySelectorAll('.program .kart')[2]
    fireEvent.click(within(ucuncu).getByRole('button', { name: 'Bana göre değil' }))
    expect(adlar()).toEqual(once.filter((_, i) => i !== 2))
    fireEvent.click(icinde('.undo-toast').getByRole('button', { name: /Geri al/ }))
    expect(adlar()).toEqual(once)
  })

  it('ilk satırın afişleri tembel yüklenmez, gerisi tembeldir', async () => {
    fetch.mockImplementation(async (url) => {
      const u = new URL(url)
      const json = yanit(u)
      json.results = Array.isArray(json.results) ? json.results.map(r => ({ ...r, poster_path: `/${r.id}.jpg` })) : json.results
      return { ok: true, status: 200, headers: new Headers(), json: async () => json }
    })
    await ac()
    const yukleme = [...document.querySelectorAll('.program .kart img')].map(i => i.getAttribute('loading'))
    expect(yukleme.slice(0, 5).every(v => v !== 'lazy')).toBe(true)
    expect(yukleme.slice(5).every(v => v === 'lazy')).toBe(true)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})
