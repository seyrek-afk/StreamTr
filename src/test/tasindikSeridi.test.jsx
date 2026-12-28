import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import TasindikSeridi from '../components/TasindikSeridi.jsx'
import { THEMES } from '../constants/index.js'
import { karsitlik } from '../lib/bant.js'

const durum = vi.hoisted(() => ({ auth: {}, saved: [], hazir: true }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => durum.auth }))
vi.mock('../contexts/FavoritesContext.jsx', () => ({ useFavorites: () => ({ saved: durum.saved, hazir: durum.hazir }) }))

const ANAHTAR = 'streamtr-tasindik-kapali'
const OTURUM_IZI = 'sb-proje-auth-token'
const HESAPTA = 'Listelerin orada da hazır, aynı hesapla giriş yap.'
const TARAYICIDA = 'Listelerin bu tarayıcıda kayıtlı. Taşımak için önce burada giriş yap.'
const kayit = { key: 'tmdb:tv:1', title: 'Kayıt', like: 1 }

const adres = (url) => vi.stubGlobal('location', new URL(url))
const girisYok = { isAuthed: false, loading: false }
const girisli = { isAuthed: true, loading: false }
const bakiliyor = { isAuthed: false, loading: true }
const serit = () => document.querySelector('.tasindik')
const not = () => document.querySelector('.tasindik-not')
const kapat = () => fireEvent.click(screen.getByRole('button', { name: 'Adres bildirimini kapat' }))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  durum.auth = girisYok
  durum.saved = []
  durum.hazir = true
  adres('https://streamtr.onrender.com/')
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('hangi adreste', () => {
  it('eski adreste çıkar, yeni adrese bağlantı verir', () => {
    render(<TasindikSeridi />)
    expect(screen.getByRole('complementary', { name: 'Adres değişikliği' })).toBe(serit())
    expect(serit().textContent).toBe('Yeni adresimiz vizyonradar.onrender.com')
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://vizyonradar.onrender.com')
  })

  it.each([
    'https://vizyonradar.onrender.com/', 'http://localhost:3001/', 'http://127.0.0.1:3001/',
    'https://streamtr.onrender.com.ornek.com/', 'https://vizyonradar.onrender.com/?x=streamtr.onrender.com',
  ])('%s adresinde DOM\'a girmez', (url) => {
    adres(url)
    durum.saved = [kayit]
    const { container } = render(<TasindikSeridi />)
    expect(container.innerHTML).toBe('')
  })
})

describe('ikinci cümle', () => {
  it.each([
    ['giriş yapılmış', girisli, [kayit], HESAPTA],
    ['giriş yapılmış, liste boş', girisli, [], HESAPTA],
    ['giriş yok, liste var', girisYok, [kayit], TARAYICIDA],
    ['giriş yok, yalnız gizlenen var', girisYok, [{ ...kayit, like: 0, gizli: true }], TARAYICIDA],
  ])('%s', (_, auth, saved, beklenen) => {
    Object.assign(durum, { auth, saved })
    render(<TasindikSeridi />)
    expect(not().textContent).toBe(beklenen)
    expect(document.body.innerHTML).not.toMatch(/StreamTR/)
  })

  it('liste ve giriş yoksa ne cümle ne boşluk vardır', () => {
    render(<TasindikSeridi />)
    expect(not()).toBeNull()
  })
})

describe('oturum sorgulanırken', () => {
  it.each([
    ['listesiz', [], HESAPTA],
    ['listeli', [kayit], TARAYICIDA],
  ])('saklı oturum varsa cümle yazılmaz ama yeri ayrılır, oturum gelince yer değişmez (%s)', (_, saved, yer) => {
    localStorage.setItem(OTURUM_IZI, '{}')
    Object.assign(durum, { auth: bakiliyor, saved })
    const { rerender } = render(<TasindikSeridi />)
    expect(not().textContent).toBe('')
    expect(not().dataset.yer).toBe(yer)
    durum.auth = girisli
    rerender(<TasindikSeridi />)
    expect(not().textContent).toBe(HESAPTA)
    expect(not().dataset.yer).toBe(yer)
  })

  it('saklı oturumun süresi dolmuşsa doğru cümleye geçer', () => {
    localStorage.setItem(OTURUM_IZI, '{}')
    Object.assign(durum, { auth: bakiliyor, saved: [kayit] })
    const { rerender } = render(<TasindikSeridi />)
    durum.auth = girisYok
    rerender(<TasindikSeridi />)
    expect(not().textContent).toBe(TARAYICIDA)
  })

  it('giriş bağlantısından dönüşte de beklenir', () => {
    adres('https://streamtr.onrender.com/#access_token=x&type=magiclink')
    Object.assign(durum, { auth: bakiliyor, saved: [kayit] })
    render(<TasindikSeridi />)
    expect(not().textContent).toBe('')
  })

  it('oturum izi yoksa cevap bellidir, cümle ilk çizimde yazar', () => {
    Object.assign(durum, { auth: bakiliyor, saved: [kayit] })
    render(<TasindikSeridi />)
    expect(not().textContent).toBe(TARAYICIDA)
  })
})

describe('giriş yapılmış, liste hesaba taşınırken', () => {
  it.each([
    ['sayfa saklı oturumla açıldı, liste yok', true, [], HESAPTA],
    ['sayfa saklı oturumla açıldı, liste var', true, [kayit], TARAYICIDA],
    ['bu sayfada giriş yapıldı', false, [kayit], TARAYICIDA],
    ['bu sayfada giriş yapıldı, liste yok', false, [], HESAPTA],
  ])('liste gelene dek cümle yok ama yeri ayrılı, gelince yazılır (%s)', (_, izli, saved, yer) => {
    if (izli) localStorage.setItem(OTURUM_IZI, '{}')
    Object.assign(durum, { auth: izli ? bakiliyor : girisYok, saved })
    const { rerender } = render(<TasindikSeridi />)
    Object.assign(durum, { auth: girisli, hazir: false })
    rerender(<TasindikSeridi />)
    expect(not().textContent).toBe('')
    expect(not().dataset.yer).toBe(yer)
    durum.hazir = true
    rerender(<TasindikSeridi />)
    expect(not().textContent).toBe(HESAPTA)
  })
})

describe('kapatma', () => {
  it('kapanınca gider ve sekme boyunca gelmez', () => {
    const { unmount } = render(<><TasindikSeridi /><main id="icerik" tabIndex={-1} /></>)
    kapat()
    expect(serit()).toBeNull()
    expect(document.activeElement).toBe(document.getElementById('icerik'))
    expect(sessionStorage.getItem(ANAHTAR)).toBe('1')
    unmount()
    render(<TasindikSeridi />)
    expect(serit()).toBeNull()
  })

  it('depo kapalıyken çökmez, düğme yine kapatır', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('kapalı') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('kapalı') })
    const uyari = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<TasindikSeridi />)
    expect(serit()).toBeTruthy()
    kapat()
    expect(serit()).toBeNull()
    expect(uyari).toHaveBeenCalled()
  })
})

it('şeridin yazısı 5 temada da 4,5:1 karşıtlıktadır', () => {
  expect(THEMES).toHaveLength(5)
  for (const t of THEMES) expect(karsitlik(t.css['--text'], t.css['--bg-elevated']), t.id).toBeGreaterThanOrEqual(4.5)
})

it('kendiliğinden yönlendirmez: adres çizimden ve kapatmadan sonra aynı kalır', () => {
  const eski = 'https://streamtr.onrender.com/?q=1'
  adres(eski)
  durum.auth = girisli
  render(<TasindikSeridi />)
  expect(window.location.href).toBe(eski)
  kapat()
  expect(window.location.href).toBe(eski)
})

// jsdom CSS uygulamaz (css: false); kurallar kaynak dosyadan okunur.
it('CSS: hedefler en az 44 px, şerit akışta, renkleri karşıtlığı ölçülen çifttir', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const kural = (secici) => css.match(new RegExp(`(?:^|\\n)${secici.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`))[1]
  expect(css).toMatch(/--dokun:\s*44px/)
  expect(kural('.tasindik a')).toMatch(/min-height:\s*var\(--dokun\)/)
  expect(kural('.icon-btn')).toMatch(/width:\s*var\(--dokun\);\s*height:\s*var\(--dokun\)/)
  expect(kural('.tasindik')).toMatch(/background:\s*var\(--bg-elevated\);\s*color:\s*var\(--text\)/)
  expect(kural('.tasindik')).not.toMatch(/position\s*:/)
  expect(kural('.tasindik-not::before')).toMatch(/content:\s*attr\(data-yer\)/)
})
