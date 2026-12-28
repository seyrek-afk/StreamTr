import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useHistoryLayer } from '../hooks/useHistoryLayer.js'

beforeEach(() => { window.history.replaceState(null, '', '/') })

describe('useHistoryLayer', () => {
  it('açıkken geçmişe bir giriş yazar, geri tuşu (popstate) katmanı kapatır', async () => {
    const onClose = vi.fn()
    renderHook(() => useHistoryLayer(true, onClose))
    expect(window.history.state?.streamtrLayer).toMatch(/^katman-/)

    // Geri tuşu: giriş düşer, popstate gelir.
    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  // Gerçek Chrome'da ölçüldü (390 px): 'auto' iken Listem'den dönen hep en üste düşüyordu.
  it('girişi yazmadan önce tarayıcının kendi kaydırma geri yüklemesini kapatır', () => {
    let yazarken
    Object.defineProperty(window.history, 'scrollRestoration', { value: 'auto', writable: true, configurable: true })
    const gercek = window.history.pushState.bind(window.history)
    const yaz = vi.spyOn(window.history, 'pushState').mockImplementation((...a) => { yazarken = window.history.scrollRestoration; gercek(...a) })
    renderHook(() => useHistoryLayer(true, () => {}))
    expect(yazarken).toBe('manual')
    yaz.mockRestore()
    delete window.history.scrollRestoration
  })

  it('kapalıyken geçmişe dokunmaz', () => {
    const before = window.history.length
    renderHook(() => useHistoryLayer(false, () => {}))
    expect(window.history.state?.streamtrLayer).toBeUndefined()
    expect(window.history.length).toBe(before)
  })

  it('katman geri tuşu DIŞINDA kapanırsa kendi girişini geri alır', async () => {
    vi.useFakeTimers()
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const { rerender } = renderHook(({ acik }) => useHistoryLayer(acik, () => {}), { initialProps: { acik: true } })
    expect(back).not.toHaveBeenCalled()
    rerender({ acik: false })           // X ile kapandı
    act(() => { vi.runAllTimers() })
    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
    vi.useRealTimers()
  })

  it('geçmişin tepesinde sahipsiz bir katman girişi varsa üstüne yazar, yenisini eklemez', () => {
    // Sayfa yenilendi ya da StrictMode efekti çift kurdu: giriş var, katman yok.
    window.history.pushState({ streamtrLayer: 'katman-eski' }, '', '/')
    const len = window.history.length
    renderHook(() => useHistoryLayer(true, () => {}))
    expect(window.history.length).toBe(len)
    expect(window.history.state.streamtrLayer).not.toBe('katman-eski')
  })

  it('iki katman yığılınca geri tuşu yalnız ÜSTTEKİNİ kapatır', () => {
    const altKapat = vi.fn(), ustKapat = vi.fn()
    renderHook(() => useHistoryLayer(true, altKapat))
    const altJeton = window.history.state.streamtrLayer
    renderHook(() => useHistoryLayer(true, ustKapat))
    act(() => {
      window.history.replaceState({ streamtrLayer: altJeton }, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate', { state: { streamtrLayer: altJeton } }))
    })
    expect(ustKapat).toHaveBeenCalledTimes(1)
    expect(altKapat).not.toHaveBeenCalled()
  })
})
