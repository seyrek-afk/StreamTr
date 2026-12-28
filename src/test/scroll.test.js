import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  prefersReducedMotion, scrollBehavior, scrollToTop, headerHeight,
  isTopVisibleBelowHeader, scrollBelowHeader, scheduleScrollBelowHeader, SCROLL_GAP, DAR_BANT,
} from '../lib/scroll.js'


function hareketTercihi(reduce) {
  window.matchMedia = vi.fn((q) => ({
    matches: reduce && q === '(prefers-reduced-motion: reduce)',
    media: q, addEventListener() {}, removeEventListener() {},
  }))
}

function hedef(top) {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => ({ top, bottom: top + 200, height: 200 })
  document.body.appendChild(el)
  return el
}

let originalMatchMedia
beforeEach(() => {
  originalMatchMedia = window.matchMedia
  document.body.innerHTML = ''
  window.scrollTo = vi.fn()
  Object.defineProperty(window, 'scrollY', { value: 3000, configurable: true, writable: true })
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true, writable: true })
  hareketTercihi(false)
})
afterEach(() => {
  window.matchMedia = originalMatchMedia
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('azaltılmış hareket (AC-19)', () => {
  it('reduce eşleşirse auto, değilse smooth', () => {
    expect(prefersReducedMotion()).toBe(false)
    expect(scrollBehavior()).toBe('smooth')
    hareketTercihi(true)
    expect(prefersReducedMotion()).toBe(true)
    expect(scrollBehavior()).toBe('auto')
  })

  it('matchMedia yoksa ya da hata verirse smooth', () => {
    window.matchMedia = undefined
    expect(scrollBehavior()).toBe('smooth')
    window.matchMedia = () => { throw new Error('yok') }
    expect(scrollBehavior()).toBe('smooth')
  })

})

it('scrollToTop anında başa döner: içerik aynı anda değişir', () => {
  scrollToTop()
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
})

describe('bant ofsetli kaydırma', () => {
  afterEach(() => { delete document.documentElement.dataset.ff })

  it('üst pay masaüstünde dar bandın boyu, telefonda sıfırdır (bant altta)', () => {
    expect(headerHeight()).toBe(DAR_BANT)
    document.documentElement.dataset.ff = 'phone'
    expect(headerHeight()).toBe(0)
  })


  it('hedef = belge konumu − başlık − boşluk', () => {
    const el = hedef(-2500)
    expect(scrollBelowHeader(el)).toBe(true)
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 3000 - 2500 - DAR_BANT - SCROLL_GAP, behavior: 'smooth',
    })
  })

  it('azaltılmış harekette anlık kaydırır', () => {
    hareketTercihi(true)
    scrollBelowHeader(hedef(-2500))
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }))
  })

  it('hedef başlığın altında görünür durumdaysa kaydırmaz', () => {
    const el = hedef(DAR_BANT + 10)
    expect(isTopVisibleBelowHeader(el)).toBe(true)
    expect(scrollBelowHeader(el)).toBe(false)
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('hedef başlığın ALTINA girmişse (kısmen örtülü) kaydırır', () => {
    expect(scrollBelowHeader(hedef(40))).toBe(true)
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 3000 + 40 - DAR_BANT - SCROLL_GAP }))
  })

  it('hedef görünümün alt yarısındaysa da kaydırır', () => {
    expect(scrollBelowHeader(hedef(760))).toBe(true)
  })

  it('hedef konum negatif olmaz', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true, writable: true })
    scrollBelowHeader(hedef(-50))
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
  })

  it('öğe yoksa hiçbir şey yapmaz', () => {
    expect(scrollBelowHeader(null)).toBe(false)
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
})

describe('ertelenmiş kaydırma', () => {
  it('bir sonraki karede kaydırır; iptal edilirse kaydırmaz', async () => {
    const el = hedef(-2500)
    const iptal = scheduleScrollBelowHeader(() => el)
    expect(window.scrollTo).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(window.scrollTo).toHaveBeenCalledTimes(1))

    window.scrollTo.mockClear()
    const iptal2 = scheduleScrollBelowHeader(() => el)
    iptal2()
    await new Promise(r => setTimeout(r, 50))
    expect(window.scrollTo).not.toHaveBeenCalled()
    iptal()
  })

})
