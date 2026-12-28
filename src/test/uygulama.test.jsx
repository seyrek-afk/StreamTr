// App düzeyi: gerçek bileşenler ve kancalar, yalnız ağ taklit.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { configure, render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import React from 'react'
import App from '../App.jsx'
import { DeviceProvider } from '../contexts/DeviceContext.jsx'
import { FavoritesProvider } from '../contexts/FavoritesContext.jsx'
import { ThemeProvider } from '../contexts/ThemeContext.jsx'
import { HIS_RENKLERI } from '../lib/bant.js'
import { providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => null, isSupabaseConfigured: false }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: null, isAuthed: false, configured: false, loading: false, signOut: () => {} }) }))

// Bütün uygulama çizilir; yük altında ilk ekran varsayılan 1 saniyeyi aşabilir.
// Düğmeler kapsayıcı içinde aranır (bant, ızgara, arama): bütün belgede rol
// sorgusu jsdom'da her düğme için stil hesapladığından saniyeler sürüyordu.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 20_000 })

const TURLER = [[80], [9648], [35]]
const ham = (medya, i) => ({
  id: (medya === 'tv' ? 1 : 2) * 100_000 + i, vote_count: 10_000 - i, vote_average: 7.5 + (i % 10) / 10,
  genre_ids: TURLER[i % 3], overview: `Özet ${i}`,
  ...(medya === 'tv' ? { name: `Dizi ${i}x`, first_air_date: '2020-01-01' } : { title: `Film ${i}x`, release_date: '2020-01-01' }),
})
let istekler, sayfaSayisi
const kesifIstekleri = () => istekler.filter(u => u.pathname.includes('/discover/'))
function yanit(u) {
  const yol = u.pathname
  if (yol.endsWith('/watch/providers')) return { results: { TR: { flatrate: [{ provider_id: 8, provider_name: 'Netflix' }] } } }
  if (yol.endsWith('/search/multi')) {
    return { results: [{ id: 603, media_type: 'movie', title: 'Matrix', original_title: 'The Matrix', release_date: '1999-03-31', vote_average: 8.2, vote_count: 9000, popularity: 90 }] }
  }
  if (/\/(movie|tv)\/\d+$/.test(yol)) {
    return { id: 603, title: 'Matrix', name: 'Matrix', overview: 'Neo uyanır.', release_date: '1999-03-31', vote_average: 8.2, genres: [], credits: { cast: [], crew: [] }, reviews: { results: [] }, videos: { results: [] }, recommendations: { results: [] } }
  }
  if (yol.includes('/discover/') || yol.includes('/trending/')) {
    const sayfa = sayfaSayisi(u), no = Number(u.searchParams.get('page') ?? 1), medya = yol.includes('movie') ? 'movie' : 'tv'
    return { total_pages: sayfa, total_results: sayfa * 20, results: no <= sayfa ? Array.from({ length: 20 }, (_, i) => ham(medya, (no - 1) * 20 + i)) : [] }
  }
  return { results: [], cast: [], crew: [] }
}

const kayit = (id, ek) => ({
  key: `tv:${id}`, title: `Kayıt ${id}`, year: '2019', type: 'dizi', genres: ['Dram'], imdbScore: 8,
  tmdbId: id, mediaType: 'tv', _tmdbId: id, _mediaType: 'tv', like: 0, watchlist: false, ...ek,
})
const kayitlariYaz = (...k) => localStorage.setItem('streamtr-favorites', JSON.stringify(k))

let telefonMu
async function ac({ telefon = false } = {}) {
  telefonMu = telefon
  const r = render(<ThemeProvider><DeviceProvider><FavoritesProvider><App /></FavoritesProvider></DeviceProvider></ThemeProvider>)
  await hazir()
  return r
}
const hazir = () => waitFor(() => expect(document.querySelector('.iskelet')).toBeNull())
const cumle = () => document.querySelector('.cumle').textContent.replace(/\s+/g, ' ').trim()
const sozcuk = (ad) => within(document.querySelector('.cumle')).getByRole('button', { name: ad })
const tepsi = () => document.querySelector('.tepsi')
const icinde = (secici) => within(document.querySelector(secici))
const sec = async (soz, secenek) => {
  fireEvent.click(sozcuk(soz))
  fireEvent.click(within(tepsi()).getByRole('button', { name: secenek }))
  await hazir()
}
const kaydir = (y) => act(() => { window.scrollY = y; window.dispatchEvent(new Event('scroll')) })

const ilkMatchMedia = window.matchMedia
beforeEach(() => {
  localStorage.clear()
  istekOnbelleginiTemizle()
  providerCache.clear()
  istekler = []
  sayfaSayisi = () => 39
  telefonMu = false
  window.history.replaceState(null, '', '/')
  window.scrollTo = vi.fn()
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true })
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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('cümle ve tepsi', () => {
  it('varsayılan cümle günün programını açar', async () => {
    await ac()
    expect(cumle()).toBe('Bu akşam bir dizi istiyorum, ne hissettirirse hissettirsin. bir koşul daha')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/programı$/)
    expect(document.querySelectorAll('.program .kart')).toHaveLength(10)
    expect(document.querySelectorAll('.izgara .kart')).toHaveLength(30)
    expect(screen.getByText('780 yapım bulundu.')).toHaveAttribute('role', 'status')
  })

  it('his seçimi cümleyi, isteği, bandın rengini ve tarayıcı çubuğunu değiştirir', async () => {
    await ac()
    const once = kesifIstekleri().length
    await sec('ne hissettirirse hissettirsin', 'beni gersin')
    expect(cumle()).toContain('istiyorum, beni gersin.')
    expect(kesifIstekleri().length).toBeGreaterThan(once)
    expect(kesifIstekleri().at(-1).search).not.toBe(kesifIstekleri()[0].search)
    expect(document.documentElement.style.getPropertyValue('--bant')).toBe(HIS_RENKLERI.ger)
    expect(document.querySelector('meta[name="theme-color"]').content).toBe(HIS_RENKLERI.ger)
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0)
  })

  it('"ne" seçimi hatırlanır, öteki koşullar yeniden açılışta sıfırlanır', async () => {
    const { unmount } = await ac()
    await sec('bir dizi', 'bir film')
    await sec('ne hissettirirse hissettirsin', 'beni güldürsün')
    unmount()
    await ac()
    expect(cumle()).toBe('Bu akşam bir film istiyorum, ne hissettirirse hissettirsin. bir koşul daha')
  })

  it('koşul eklenir, kendi tepsisinden "fark etmez" ile kalkar', async () => {
    await ac()
    await sec('bir koşul daha', "Netflix'te olsun")
    expect(cumle()).toContain("hissettirsin, Netflix'te olsun.")
    expect(kesifIstekleri().at(-1).searchParams.get('with_watch_providers')).toBe('8')
    // Seçilmiş koşul "bir koşul daha" altında yeniden sunulmaz.
    fireEvent.click(sozcuk('bir koşul daha'))
    expect(within(tepsi()).queryByRole('group', { name: 'Platform' })).toBeNull()
    fireEvent.click(sozcuk('bir koşul daha'))
    await sec("Netflix'te olsun", 'fark etmez')
    expect(cumle()).not.toContain('Netflix')
  })

  it('ülke ve tür ikinci adımda açılır, Geri gruplara döner', async () => {
    await ac()
    fireEvent.click(sozcuk('bir koşul daha'))
    fireEvent.click(within(tepsi()).getByRole('button', { name: 'Tür seç' }))
    expect(within(tepsi()).getByRole('group', { name: 'Tür' })).toBeTruthy()
    fireEvent.click(within(tepsi()).getByRole('button', { name: 'Geri' }))
    fireEvent.click(within(tepsi()).getByRole('button', { name: 'Ülke seç' }))
    fireEvent.click(within(tepsi()).getByRole('button', { name: /^Kore/ }))
    await hazir()
    expect(cumle()).toMatch(/Kore'den olsun\./)
  })

  it('odak: açılınca seçili seçenekte, Escape ile sözcükte, seçimden sonra yeni sözcükte', async () => {
    await ac()
    fireEvent.click(sozcuk('bir dizi'))
    expect(document.activeElement).toBe(within(tepsi()).getByRole('button', { name: 'bir dizi' }))
    expect(document.activeElement).toHaveAttribute('aria-pressed', 'true')
    expect(sozcuk('bir dizi')).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(tepsi()).toBeNull()
    expect(document.activeElement).toBe(sozcuk('bir dizi'))
    await sec('bir koşul daha', 'son yıllardan olsun')
    expect(document.activeElement).toBe(sozcuk('son yıllardan olsun'))
    await sec('son yıllardan olsun', 'fark etmez')
    expect(document.activeElement).toBe(sozcuk('bir koşul daha'))
  })

  it('dışarı dokunmak tepsiyi kapatır', async () => {
    await ac()
    fireEvent.click(sozcuk('bir dizi'))
    fireEvent.pointerDown(document.querySelector('.icerik'))
    expect(tepsi()).toBeNull()
  })

  it('sıralama ızgara başlığındadır ve kaydırmayı başa sarmaz', async () => {
    await ac()
    window.scrollTo.mockClear()
    fireEvent.click(icinde('.izgara').getByRole('button', { name: 'En yüksek puan' }))
    await hazir()
    expect(icinde('.izgara').getByRole('button', { name: 'En yüksek puan' })).toHaveAttribute('aria-pressed', 'true')
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('sonuç yoksa tek kaçış düğmesi koşulu kaldırır, odak başlıkta kalır', async () => {
    sayfaSayisi = (u) => (u.searchParams.get('with_watch_providers') ?.startsWith('11') ? 0 : 39)
    await ac()
    await sec('bir koşul daha', "Mubi'de olsun")
    expect(screen.getByRole('heading', { level: 1, name: 'Bu cümleye uyan yapım yok' })).toBeTruthy()
    const dugmeler = await waitFor(() => {
      const d = within(document.querySelector('.bos')).getAllByRole('button')
      expect(d).toHaveLength(1)
      return d
    })
    fireEvent.click(dugmeler[0])
    await hazir()
    expect(cumle()).not.toContain('Mubi')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it('raflar yalnız "ne" ve ülke seçiliyken görünür', async () => {
    await ac()
    const raflar = () => document.querySelectorAll('.rail-section').length
    expect(raflar()).toBe(0)
    fireEvent.click(sozcuk('bir koşul daha'))
    fireEvent.click(within(tepsi()).getByRole('button', { name: 'Ülke seç' }))
    fireEvent.click(within(tepsi()).getByRole('button', { name: 'yerli olsun' }))
    await hazir()
    expect(raflar()).toBeGreaterThan(0)
    await waitFor(() => expect(document.querySelector('.rail-section .kart-platform').textContent).toBe('Netflix'))
    await sec('ne hissettirirse hissettirsin', 'beni gersin')
    expect(raflar()).toBe(0)
  })
})

describe('Listem', () => {
  const liste = () => icinde('.bant').getByRole('button', { name: 'Listem' })

  it('cümle sayıları söyler, sıfır parçayı yazmaz', async () => {
    kayitlariYaz(kayit(1, { like: 2 }), kayit(2, { like: 2 }), kayit(3, { watchlist: true }), kayit(4, { gizli: true }))
    await ac()
    fireEvent.click(liste())
    expect(cumle()).toBe('2 yapıma bayıldın, 1 yapım seni bekliyor.')
  })

  it('hepsi sıfırsa yol gösteren boş durum', async () => {
    await ac()
    fireEvent.click(liste())
    expect(cumle()).toBe('Listelerin henüz boş.')
    expect(document.querySelector('.icerik > div:not([hidden])').textContent).toMatch(/Bayıldım/)
  })

  it('altı çizili parça listeyi açar, süzgeçler çalışır, geri dönülür', async () => {
    kayitlariYaz(kayit(1, { like: 2 }), kayit(2, { like: 2, type: 'film', title: 'Kayıtlı Film' }), kayit(3, { like: 1 }))
    await ac()
    fireEvent.click(liste())
    fireEvent.click(sozcuk('2 yapıma'))
    expect(sozcuk('2 yapıma')).toHaveAttribute('aria-pressed', 'true')
    const gorunum = within(document.querySelector('.icerik > div:not([hidden])'))
    expect(gorunum.getByRole('heading', { level: 1 }).textContent).toBe('Bayıldıklarım')
    expect(gorunum.getAllByRole('article')).toHaveLength(2)
    fireEvent.click(gorunum.getByRole('button', { name: 'Film' }))
    expect(gorunum.getAllByRole('article')).toHaveLength(1)
    await waitFor(() => expect(gorunum.getByRole('button', { name: 'Netflix 3' })).toBeTruthy())
    fireEvent.click(gorunum.getByRole('button', { name: 'Tümü' }))
    fireEvent.click(gorunum.getByRole('button', { name: 'Bütün listelerim' }))
    expect(gorunum.getByText('Beğendiklerim')).toBeTruthy()
  })

  it('Listem bandı temanın rengindedir; programa dönünce cümle ve ızgara durur', async () => {
    await ac()
    await sec('ne hissettirirse hissettirsin', 'beni gersin')
    const istekSayisi = kesifIstekleri().length
    fireEvent.click(liste())
    expect(document.documentElement.style.getPropertyValue('--bant')).not.toBe(HIS_RENKLERI.ger)
    fireEvent.click(icinde('.bant').getByRole('button', { name: 'Program' }))
    expect(document.documentElement.style.getPropertyValue('--bant')).toBe(HIS_RENKLERI.ger)
    expect(cumle()).toContain('beni gersin')
    expect(kesifIstekleri()).toHaveLength(istekSayisi)
  })
})

describe('arama katmanı', () => {
  const ac2 = async () => {
    await ac()
    const dugme = icinde('.bant').getByRole('button', { name: 'Ara' })
    dugme.focus()
    fireEvent.click(dugme)
  }

  it('öneri ayrıntıyı açar; ayrıntı kapanınca arama durur, sonra Escape onu da kapatır', async () => {
    await ac2()
    const kutu = screen.getByRole('searchbox')
    expect(document.activeElement).toBe(kutu)
    fireEvent.change(kutu, { target: { value: 'matrix' } })
    fireEvent.click(await waitFor(() => icinde('.arama').getByRole('button', { name: /^Matrix/ })))
    expect(await screen.findByRole('dialog', { name: 'Matrix' })).toBeTruthy()
    await waitFor(() => expect(document.querySelector('.arama').inert).toBe(true))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Matrix' })).toBeNull()
    expect(screen.getByRole('searchbox').value).toBe('matrix')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(icinde('.bant').getByRole('button', { name: 'Ara' }))
  })

  it('"Bunu tarif olarak ara" yazılanı serbest metin aramasına verir', async () => {
    await ac2()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: "Kore suç dizileri" } })
    fireEvent.click(icinde('.arama').getByRole('button', { name: /^Bunu tarif olarak ara/ }))
    expect(screen.getByRole('textbox', { name: 'Ne izlemek istediğini yaz' }).value).toBe("Kore suç dizileri")
    expect(await screen.findByText(/^\d+ sonuç$/)).toBeTruthy()
    expect(screen.getByText(/^Anladığım:/).textContent).toMatch(/Kore/)
    fireEvent.click(icinde('.arama').getByRole('button', { name: 'Ad aramasına dön' }))
    expect(screen.getByRole('searchbox')).toBeTruthy()
  })
})

describe.each([['masaüstü', false], ['telefon', true]])('tarayıcının geri tuşu, %s', (_, telefon) => {
  const bantta = (ad) => icinde('.bant').getByRole('button', { name: ad })
  const listemAcik = () => document.querySelector('.icerik > div').hidden
  const pencere = () => document.querySelector('.modal-detail')
  const arama = () => document.querySelector('.arama')
  const geri = async () => { window.history.back(); await otur() }
  // Geçmişte geri gitmek eşzamansızdır; süre değil olay döngüsü turu beklenir.
  const otur = () => act(async () => { for (let tur = 0; tur < 25; tur++) await new Promise(r => setTimeout(r, 2)) })
  let taban = { taban: 0 }

  const kur = async () => {
    await otur() // önceki testin geri gidişi bu tabana sızmasın
    taban = { taban: taban.taban + 1 } // ortak olsaydı fazladan back() görünmezdi
    window.history.pushState(taban, '', '/')
    kayitlariYaz(kayit(1, { like: 2 }))
    await ac({ telefon })
  }
  const listemeGit = () => {
    const ozet = document.querySelector('.bant-ozet') // telefonda kaydırınca bant tek satırdır
    if (ozet) fireEvent.click(ozet)
    fireEvent.click(bantta('Listem'))
  }
  const kayitliyiAc = () => {
    const kartlar = [...document.querySelectorAll('.icerik > div:not([hidden]) .kart-ac')]
    fireEvent.click(kartlar.find(k => k.textContent.includes('Kayıt 1')))
    expect(pencere()).toBeTruthy()
  }

  it('Listem ve ayrıntı açıkken önce ayrıntıyı, sonra Listem\'i kapatır; kaydırma yeri korunur', async () => {
    await kur()
    kaydir(640)
    listemeGit()
    kayitliyiAc()
    await geri()
    expect(pencere()).toBeNull()
    expect(listemAcik()).toBe(true)
    await geri()
    expect(listemAcik()).toBe(false)
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 640)
    expect(window.history.state).toEqual(taban)
  })

  it('Listem, arama, ayrıntı: her geri basışı bir katman kapatır', async () => {
    await kur()
    fireEvent.click(bantta('Listem'))
    fireEvent.click(bantta('Ara'))
    const aramaGirisi = window.history.state
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'matrix' } })
    fireEvent.click(await waitFor(() => icinde('.arama').getByRole('button', { name: /^Matrix/ })))
    // Pencere çizilir çizilmez giriş henüz yazılmamış olabilir.
    await waitFor(() => { expect(pencere()).toBeTruthy(); expect(window.history.state).not.toEqual(aramaGirisi) })
    await geri()
    expect([pencere(), Boolean(arama()), listemAcik()]).toEqual([null, true, true])
    await geri()
    expect([arama(), listemAcik()]).toEqual([null, true])
    await geri()
    expect(listemAcik()).toBe(false)
    expect(window.history.state).toEqual(taban)
  })

  it('X ve hemen ardından "Program" ile kapatınca ölü giriş kalmaz, kaydırma yeri korunur', async () => {
    await kur()
    kaydir(640)
    listemeGit()
    kayitliyiAc()
    fireEvent.click(within(pencere()).getByRole('button', { name: 'Kapat' }))
    fireEvent.click(bantta('Program'))
    await otur()
    expect([pencere(), listemAcik()]).toEqual([null, false])
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 640)
    expect(window.history.state).toEqual(taban)
  })

  it('Escape yalnız üstteki katmanı kapatır, geçmiş de bir adım iner', async () => {
    await kur()
    listemeGit()
    const listemGirisi = window.history.state
    kayitliyiAc()
    fireEvent.keyDown(document, { key: 'Escape' })
    await otur()
    expect([pencere(), listemAcik()]).toEqual([null, true])
    expect(window.history.state).toEqual(listemGirisi)
  })
})

describe('eski adresteki "taşındık" şeridi', () => {
  const eskiAdreste = () => vi.stubGlobal('location', new URL('https://streamtr.onrender.com/'))
  beforeEach(() => sessionStorage.clear())

  it('sayfanın en üstünde, bandın önünde ve akıştadır; Listem\'de de durur, eski ad yazmaz', async () => {
    eskiAdreste()
    kayitlariYaz(kayit(1, { like: 2 }))
    await ac()
    const serit = document.querySelector('.kabuk').firstElementChild
    expect(serit).toHaveClass('tasindik')
    expect(serit.nextElementSibling).toHaveClass('bant-yer')
    fireEvent.click(icinde('.bant').getByRole('button', { name: 'Listem' }))
    expect(document.querySelector('.tasindik')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/streamtr/i)
  })

  it('bant şeridin boyu kadar geç daralır, şerit kapanınca eski eşiğe döner', async () => {
    eskiAdreste()
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function () {
      return this.classList.contains('bant') ? (this.dataset.dar ? 56 : 260) : 0
    })
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function () {
      return this.classList.contains('bant-yer') && document.querySelector('.tasindik') ? 48 : 0
    })
    await ac()
    const dar = () => document.querySelector('.bant').hasAttribute('data-dar')
    kaydir(252)
    expect(dar()).toBe(false)
    kaydir(253)
    expect(dar()).toBe(true)
    expect(document.querySelector('.bant-yer').style.height).toBe('260px')
    kaydir(252)
    expect(dar()).toBe(false)
    kaydir(20)
    fireEvent.click(icinde('.tasindik').getByRole('button', { name: 'Adres bildirimini kapat' }))
    expect(dar()).toBe(false)
    kaydir(205)
    expect(dar()).toBe(true)
  })
})

describe('telefonda "taşındık" şeridi ve dar bant', () => {
  it('şerit içeriğin başındadır: altta sabit banttan ve içerikten önce gelir', async () => {
    vi.stubGlobal('location', new URL('https://streamtr.onrender.com/'))
    sessionStorage.clear()
    await ac({ telefon: true })
    const serit = document.querySelector('.kabuk').firstElementChild
    expect(serit).toHaveClass('tasindik')
    expect(serit.compareDocumentPosition(document.getElementById('icerik')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('koşul seçiliyken tek satır kısa cümleyi yazar', async () => {
    await ac({ telefon: true })
    await sec('bir koşul daha', "Netflix'te olsun")
    kaydir(400)
    expect(document.querySelector('.bant-ozet').textContent).toBe("Bir dizi, Netflix'te olsun.")
  })
})

describe('"Bana göre değil"', () => {
  it('ayrıntıdan iki dokunuş: katman kapanır, kart gider, geri al getirir', async () => {
    await ac({ telefon: true })
    const kart = document.querySelector('.program .kart')
    const ad = kart.querySelector('.kart-ad').textContent
    const adlar = () => [...document.querySelectorAll('.icerik .kart-ad')].map(e => e.textContent)
    expect(within(kart).queryByRole('button', { name: 'Bana göre değil' })).toBeNull()
    fireEvent.click(kart.querySelector('.kart-ac'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Bana göre değil' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    expect(adlar()).not.toContain(ad)
    fireEvent.click(icinde('.undo-toast').getByRole('button', { name: 'Geri al' }))
    expect(adlar()).toContain(ad)
  })
})

describe('kabuk', () => {
  it('telefonda bant kaydırınca tek satıra iner, dokununca açılır', async () => {
    await ac({ telefon: true })
    expect(document.documentElement.dataset.ff).toBe('phone')
    expect(document.querySelector('.bant-tek')).toBeNull()
    kaydir(400)
    const ozet = document.querySelector('.bant-ozet')
    expect(ozet.textContent).toBe('Bu akşam bir dizi istiyorum.')
    fireEvent.click(ozet)
    expect(document.querySelector('.bant-tek')).toBeNull()
    expect(document.activeElement).toBe(sozcuk('bir dizi'))
    kaydir(500)
    expect(document.querySelector('.bant-tek')).toBeTruthy()
    kaydir(60) // eşikler ayrı: 24 ile 96 arasında durum değişmez
    expect(document.querySelector('.bant-tek')).toBeTruthy()
    kaydir(10)
    expect(document.querySelector('.bant-tek')).toBeNull()
  })

  it('masaüstünde dar bandın akıştaki yeri tam boyu tutar, sözcükler dar hâlde de çalışır', async () => {
    const olcu = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function () {
      return this.classList.contains('bant') ? (this.dataset.dar ? 56 : 260) : 0
    })
    await ac()
    kaydir(200)
    expect(document.querySelector('.bant')).not.toHaveAttribute('data-dar')
    kaydir(205)
    expect(document.querySelector('.bant')).toHaveAttribute('data-dar')
    expect(document.querySelector('.bant-yer').style.height).toBe('260px')
    fireEvent.click(sozcuk('bir dizi'))
    expect(tepsi()).toBeTruthy()
    kaydir(204)
    expect(document.querySelector('.bant')).not.toHaveAttribute('data-dar')
    olcu.mockRestore()
  })

  it('eski görünüm kaydı silinir; menüde cihaz ya da tasarım seçimi yok', async () => {
    localStorage.setItem('streamtr-gorunum', 'phone')
    await ac()
    expect(document.documentElement.dataset.ff).toBe('desktop')
    expect(localStorage.getItem('streamtr-gorunum')).toBeNull()
    fireEvent.click(icinde('.bant').getByRole('button', { name: 'Hesap ve ayarlar' }))
    expect(document.body.textContent).not.toMatch(/Masaüstü|Telefon|Tasarım/)
  })

  it('eski adlar ve olmayan kaynaklar hiçbir görünümde yazmaz; TMDB cümlesi birebirdir', async () => {
    kayitlariYaz(kayit(1, { like: 2 }))
    await ac()
    fireEvent.click(icinde('.bant').getByRole('button', { name: 'Hesap ve ayarlar' }))
    fireEvent.click(icinde('.bant').getByRole('button', { name: 'Listem' }))
    fireEvent.click(icinde('.bant').getByRole('button', { name: 'Ara' }))
    expect(document.body.innerHTML).not.toMatch(/StreamTR|Rotten|Letterboxd|IMDB/i)
    expect(document.body.textContent).not.toContain('·')
    const altBilgi = document.querySelector('.alt-bilgi')
    expect(altBilgi.textContent).toContain('This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.')
    expect(altBilgi.querySelector('a[href="https://www.themoviedb.org/"]')).toBeTruthy()
    expect(altBilgi.textContent).toContain('JustWatch')
  })
})
