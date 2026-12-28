import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { renderHook, act, cleanup } from '@testing-library/react'

// Her test yeni bir sayfa yüklemesidir: hook taze gelir, önceki kopyanın dinleyicisi sökülür.
// Kalsaydı yeni kopyanın girişlerini sahipsiz sanıp fazladan geri giderdi.
let useHistoryLayer
let sok = () => {}
async function sayfayiYukle() {
  sok()
  vi.resetModules()
  const ekle = vi.spyOn(window, 'addEventListener')
  ;({ useHistoryLayer } = await import('../hooks/useHistoryLayer.js'))
  const dinleyiciler = ekle.mock.calls.filter(([olay]) => olay === 'popstate').map(([, dinleyici]) => dinleyici)
  ekle.mockRestore()
  expect(dinleyiciler).toHaveLength(1)
  sok = () => dinleyiciler.forEach(d => window.removeEventListener('popstate', d))
}

// jsdom'un gerçek geçmişi: back() eşzamansızdır, popstate sonradan gelir.
// Süre değil olay döngüsü turu beklenir: yük altında sabit süre zincirin sonuna yetmiyor.
const bekle = () => act(async () => { for (let tur = 0; tur < 25; tur++) await new Promise(r => setTimeout(r, 2)) })
const katman = () => {
  const kapandi = vi.fn()
  const { rerender, unmount } = renderHook(({ acik }) => useHistoryLayer(acik, () => { kapandi(); rerender({ acik: false }) }), { initialProps: { acik: true } })
  return { kapandi, kapat: unmount }
}
const tepedeki = () => window.history.state?.streamtrLayer
const geri = async () => { window.history.back(); await bekle() }

// Taban her testte ayrıdır; ortak olsaydı fazladan bir back() önceki testin tabanında gizlenirdi.
let taban = { taban: 0 }
beforeEach(async () => {
  await sayfayiYukle()
  taban = { taban: taban.taban + 1 }
  window.history.pushState(taban, '', '/')
})
afterEach(async () => { cleanup(); await bekle() })

describe('geçmişte iç içe katmanlar', () => {
  it('üç katman geri tuşuyla birer birer, üstten alta kapanır', async () => {
    const alt = katman(), orta = katman(), ust = katman()
    await geri()
    expect([alt, orta, ust].map(k => k.kapandi.mock.calls.length)).toEqual([0, 0, 1])
    await geri()
    expect([alt, orta, ust].map(k => k.kapandi.mock.calls.length)).toEqual([0, 1, 1])
    await geri()
    expect([alt, orta, ust].map(k => k.kapandi.mock.calls.length)).toEqual([1, 1, 1])
    expect(window.history.state).toEqual(taban)
  })

  it('StrictMode çift kurulumunda tek giriş yazılır, elle kapanınca geri alınır', async () => {
    const boy = window.history.length
    const { unmount } = renderHook(() => useHistoryLayer(true, () => {}), { wrapper: StrictMode })
    await bekle()
    expect(tepedeki()).toBeTruthy()
    expect(window.history.length).toBe(boy + 1)
    unmount()
    await bekle()
    expect(window.history.state).toEqual(taban)
  })

  it('üstteki elle kapanınca alttaki açık kalır', async () => {
    const alt = katman(), altGiris = tepedeki()
    katman().kapat()
    await bekle()
    expect(alt.kapandi).not.toHaveBeenCalled()
    expect(tepedeki()).toBe(altGiris)
  })

  it('ikisi aynı anda kapanınca ölü giriş kalmaz', async () => {
    const alt = katman(), ust = katman()
    ust.kapat(); alt.kapat()
    await bekle()
    expect(window.history.state).toEqual(taban)
  })

  it('alttaki, üsttekinin geri alması sürerken kapanınca ölü giriş kalmaz', async () => {
    const alt = katman(), ust = katman()
    const back = vi.spyOn(window.history, 'back')
    ust.kapat()
    await vi.waitFor(() => expect(back).toHaveBeenCalled(), { interval: 1 })
    alt.kapat()
    await bekle()
    back.mockRestore()
    expect(window.history.state).toEqual(taban)
  })

  it('geri alma sürerken açılan katman kapanmaz, geri tuşu yalnız onu kapatır', async () => {
    const alt = katman(), eski = katman()
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    eski.kapat()
    await bekle()
    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
    const yeni = katman()
    window.history.back()
    await bekle()
    expect(yeni.kapandi).not.toHaveBeenCalled()
    await geri()
    expect(yeni.kapandi).toHaveBeenCalledTimes(1)
    expect(alt.kapandi).not.toHaveBeenCalled()
  })

  it('İleri tuşu kapanmış katmanın girişine düşürünce açık katman kapanmaz', async () => {
    const alt = katman(), altGiris = tepedeki()
    katman()
    await geri()
    window.history.forward()
    await bekle()
    expect(alt.kapandi).not.toHaveBeenCalled()
    expect(tepedeki()).toBe(altGiris)
  })

  it('yenilenen sayfada katman açılmadan tek geri basışı sahipsiz girişleri geçip tabana iner', async () => {
    window.history.pushState({ streamtrLayer: 'katman-1' }, '', '/')
    window.history.pushState({ streamtrLayer: 'katman-2' }, '', '/')
    await sayfayiYukle()
    await bekle()
    expect(tepedeki()).toBe('katman-2') // yükleme kendiliğinden geri gitmez
    await geri()
    expect(window.history.state).toEqual(taban)
  })

  it('sayfa yenilenince kalan girişler yeni katmanın geri tuşunu yutmaz', async () => {
    window.history.pushState({ streamtrLayer: 'katman-1' }, '', '/')
    window.history.pushState({ streamtrLayer: 'katman-2' }, '', '/')
    await sayfayiYukle()
    const yeni = katman()
    await geri()
    expect(yeni.kapandi).toHaveBeenCalledTimes(1)
    expect(window.history.state).toEqual(taban)
  })
})
