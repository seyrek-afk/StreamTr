// Uçtan uca: erken betiğin istediği sayfaları useKesif gerçekten kullanıyor mu?
// erken.test.js modül düzeyinde URL eşitliğine bakar; burada gerçek kanca açılır
// ve ağa İKİNCİ bir discover isteği çıkmaması beklenir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import React from 'react'
import { FavoritesProvider } from '../contexts/FavoritesContext.jsx'
import { baslat } from '../erken.js'
import { useKesif } from '../hooks/useKesif.js'
import { ilkCumle, neYaz } from '../lib/cumle.js'
import { havuzSayfasiYaz } from '../lib/hafiza.js'
import { readShowAnimation, saveShowAnimation } from '../lib/listLogic.js'
import { providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => null, isSupabaseConfigured: false }))
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: null, loading: false }) }))

const KEY = 'test-anahtari' // vite.config.js
const OLCULEN = { tv: 39, movie: 54 }
let toplamSayfa, erkenIstenen, uygulamaIstenen

const yanit = (url) => {
  const u = new URL(url)
  if (u.pathname.endsWith('/watch/providers')) return { ok: true, status: 200, json: async () => ({ results: {} }) }
  const medya = u.pathname.split('/').at(-1)
  const no = Number(u.searchParams.get('page'))
  const sayfa = toplamSayfa[medya]
  return { ok: true, status: 200, json: async () => ({
    total_pages: sayfa, total_results: sayfa * 20,
    results: no <= sayfa ? Array.from({ length: 20 }, (_, i) => ({
      id: (medya === 'tv' ? 1 : 2) * 100_000 + (no - 1) * 20 + i, genre_ids: [80], vote_average: 8, vote_count: 900,
      name: `D ${no}-${i}`, title: `F ${no}-${i}`,
    })) : [],
  }) }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  localStorage.clear()
  providerCache.clear()
  istekOnbelleginiTemizle()
  delete globalThis.__streamtrErken
  toplamSayfa = { ...OLCULEN }
  erkenIstenen = []
  uygulamaIstenen = []
  vi.stubGlobal('fetch', vi.fn(async (url) => { uygulamaIstenen.push(url); return yanit(url) }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete globalThis.__streamtrErken
})

const wrapper = ({ children }) => <FavoritesProvider>{children}</FavoritesProvider>

async function sayfayiAc() {
  baslat({ key: KEY, fetcher: async (url) => { erkenIstenen.push(url); return yanit(url) } })
  const r = renderHook(() => useKesif(ilkCumle(), { animasyon: readShowAnimation() }), { wrapper })
  await waitFor(() => expect(r.result.current.yukleniyor).toBe(false))
  return r
}
const discover = () => uygulamaIstenen.filter(u => u.includes('/discover/'))

describe('erken istekleri kanca tüketir', () => {
  const OGLEN = new Date(2026, 11, 27, 12, 0)

  it.each([
    ['ilk ziyaret, dizi', {}, 5],
    ['hatırlanan film', { ne: 'film' }, 5],
    ['dizi ya da film', { ne: 'ikisi' }, 10],
    ['animasyon açık', { animasyon: true }, 5],
    ['gece 04.59 (dünün programı)', { simdi: new Date(2026, 11, 28, 4, 59) }, 5],
    ['sabah 05.00', { simdi: new Date(2026, 11, 28, 5, 0) }, 5],
    ['cihazda bilinen sayfa sayısı', { bilinen: 47 }, 5],
  ])('%s: ikinci discover isteği yok', async (_ad, { ne, animasyon = false, simdi = OGLEN, bilinen }, adet) => {
    vi.setSystemTime(simdi)
    if (ne) neYaz(ne)
    saveShowAnimation(animasyon)
    if (bilinen) {
      havuzSayfasiYaz(`tv|-|-|-|-|-|${animasyon ? 1 : 0}|0`, bilinen)
      toplamSayfa.tv = bilinen
    }
    const r = await sayfayiAc()
    expect(erkenIstenen).toHaveLength(adet)
    expect(discover()).toEqual([])
    expect(globalThis.__streamtrErken.size).toBe(0)
    expect(r.result.current.program).toHaveLength(10)
  })

  it('aynı gün ikinci ziyarette (saklı program ve havuz) de istek iki kez atılmaz', async () => {
    vi.setSystemTime(OGLEN)
    const ilk = await sayfayiAc()
    ilk.unmount()
    istekOnbelleginiTemizle()
    erkenIstenen = []
    await sayfayiAc()
    expect(erkenIstenen).toHaveLength(5)
    expect(discover()).toEqual([])
  })
})
