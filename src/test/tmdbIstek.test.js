import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { istekOnbelleginiTemizle, sirayla, tmdbJson } from '../lib/tmdbIstek.js'

const U = 'https://api.themoviedb.org/3/x?page=1'
const tamam = (json) => ({ ok: true, status: 200, json: async () => json })
const kod = (status, headers = {}) => ({ ok: false, status, headers: new Headers(headers), json: async () => ({}) })

beforeEach(() => { istekOnbelleginiTemizle(); delete globalThis.__streamtrErken })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('tmdbJson', () => {
  it('aynı URL eşzamanlı ve sonradan tek istektir', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => tamam({ a: 1 })))
    const [a, b] = await Promise.all([tmdbJson(U), tmdbJson(U)])
    expect([a, b, await tmdbJson(U)]).toEqual([{ a: 1 }, { a: 1 }, { a: 1 }])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('her istek süre sınırı taşır', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => tamam({})))
    await tmdbJson(U)
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })

  it('hata önbelleğe girmez, sonraki çağrı yeniden dener', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(kod(500)).mockResolvedValueOnce(tamam({ a: 2 })))
    await expect(tmdbJson(U)).rejects.toThrow('TMDB 500')
    expect(await tmdbJson(U)).toEqual({ a: 2 })
  })

  it('vazgeçen beklemez ama istek kesilmez, yanıt sonraki isteyene kalır', async () => {
    let coz
    vi.stubGlobal('fetch', vi.fn(() => new Promise(r => { coz = r })))
    const ctrl = new AbortController()
    const ilk = tmdbJson(U, { signal: ctrl.signal })
    ctrl.abort()
    await expect(ilk).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(() => expect(coz).toBeTypeOf('function'))
    coz(tamam({ a: 3 }))
    expect(await tmdbJson(U)).toEqual({ a: 3 })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['503 döndüyse', async () => kod(503)],
    ['süresi dolduysa', () => Promise.reject(new DOMException('zaman aşımı', 'TimeoutError'))],
    ['gövdesi yarım geldiyse', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x') } })],
  ])('erken betiğin yanıtı %s sayfa bir kez yeniden istenir', async (_ad, erken) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    globalThis.__streamtrErken = new Map([[U, erken()]])
    vi.stubGlobal('fetch', vi.fn(async () => tamam({ a: 5 })))
    expect(await tmdbJson(U)).toEqual({ a: 5 })
    expect(await tmdbJson(U)).toEqual({ a: 5 })
    expect(fetch).toHaveBeenCalledTimes(1)
    delete globalThis.__streamtrErken
  })

  it('429 bir kez, Retry-After kadar beklenip yeniden denenir', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(kod(429, { 'retry-after': '2' })).mockResolvedValueOnce(tamam({ a: 4 })))
    const soz = tmdbJson(U)
    await vi.advanceTimersByTimeAsync(1900)
    expect(fetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(await soz).toEqual({ a: 4 })
  })

  it('ikinci 429 hatadır; uzun Retry-After beş saniyeyle sınırlanır', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(async () => kod(429, { 'retry-after': '600' })))
    const sonuc = tmdbJson(U).catch(e => e.message)
    await vi.advanceTimersByTimeAsync(5000)
    expect(await sonuc).toBe('TMDB 429')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

describe('sirayla', () => {
  it('eşzamanlılığı sınırlar, hata turu durdurmaz', async () => {
    const uyari = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let anlik = 0, enCok = 0
    const biten = []
    await sirayla(Array.from({ length: 12 }, (_, i) => i), async (i) => {
      enCok = Math.max(enCok, ++anlik)
      await new Promise(r => setTimeout(r, 1))
      anlik--
      if (i === 3) throw new Error('bozuk')
      biten.push(i)
    }, { eszaman: 4 })
    expect(enCok).toBe(4)
    expect(biten).toHaveLength(11)
    expect(uyari).toHaveBeenCalledTimes(1)
  })

  it('iptalden sonra yeni öğe başlatılmaz', async () => {
    const ctrl = new AbortController()
    const isle = vi.fn(async () => ctrl.abort())
    await sirayla([1, 2, 3, 4], isle, { signal: ctrl.signal, eszaman: 1 })
    expect(isle).toHaveBeenCalledTimes(1)
  })
})
