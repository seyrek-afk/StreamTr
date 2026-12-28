// Süresi dolmuş oturumla, Supabase'e ulaşılamadan açılış. İstemci kitaplığı
// GERÇEKTİR (yalnız fetch taklit): "yenilenemedi" ile "çıkış yapılmış" ayrımı
// onun hata sözleşmesine dayanır, sürüm yükseltmesi bozarsa burası kırılır.
import { it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import React from 'react'
import { createClient } from '@supabase/supabase-js'

const ortam = vi.hoisted(() => ({ sb: null }))
vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => ortam.sb, isSupabaseConfigured: true }))
const { AuthProvider, useAuth } = await import('../contexts/AuthContext.jsx')
const { FavoritesProvider, useFavorites, DURUM_BAYILMA } = await import('../contexts/FavoritesContext.jsx')

const wrapper = ({ children }) => <AuthProvider><FavoritesProvider>{children}</FavoritesProvider></AuthProvider>
const parca = (v) => btoa(JSON.stringify(v)).replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_')
const saniye = () => Math.floor(Date.now() / 1000)
const user = { id: 'u1', email: 'a@ornek.test', user_metadata: {}, app_metadata: {} }
const oturum = (omur, yenileme) => ({
  access_token: `${parca({ alg: 'HS256', typ: 'JWT' })}.${parca({ sub: 'u1', exp: saniye() + omur })}.imza`,
  refresh_token: yenileme, expires_at: saniye() + omur, expires_in: 3600, token_type: 'bearer', user,
})
const yanit = (govde, status = 200) => new Response(JSON.stringify(govde), { status, headers: { 'content-type': 'application/json' } })
const gecsin = async (ms) => { for (let t = 0; t < ms; t += 5_000) await act(() => vi.advanceTimersByTimeAsync(5_000)) }

const KAYIT = { key: 'tmdb:tv:1', title: 'Yapım 1', year: '2020', tmdbId: 1, mediaType: 'tv', like: 0, watchlist: true }
const KART = { title: 'Yapım 1', year: '2020', _tmdbId: 1, _mediaType: 'tv' }

let yenileme, tablo, istekSayisi, yazma
beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  tablo = new Map([[KAYIT.key, KAYIT]])
  istekSayisi = { token: 0, okuma: 0, yazma: 0 }
  yazma = () => {}
})
afterEach(async () => { await ortam.sb.auth.dispose(); vi.useRealTimers(); vi.restoreAllMocks() })

// İstemci kurulur kurulmaz oturumu yeniler; yenileme'nin ilk yanıtı önceden bilinmeli.
function istemciKur(ilkYenileme, omur = -100) {
  yenileme = ilkYenileme
  localStorage.setItem('sb-ornek', JSON.stringify(oturum(omur, 'eski')))
  ortam.sb = createClient('https://ornek.supabase.co', 'anon', { auth: { storageKey: 'sb-ornek' }, global: { fetch: async (url, { method, body } = {}) => {
    if (String(url).includes('/token')) { istekSayisi.token++; return yenileme() }
    if (method === 'POST') {
      istekSayisi.yazma++
      const red = yazma()
      if (red) return red
      for (const satir of [JSON.parse(body)].flat()) tablo.set(satir.key, satir.item)
      return yanit([], 201)
    }
    istekSayisi.okuma++
    return yanit([...tablo].map(([key, item]) => ({ key, item })))
  } } })
}

it('çıkış sayılmaz; bu sırada verilen karar ağ dönünce hesaba gider', async () => {
  istemciKur(() => { throw new TypeError('Failed to fetch') })
  const r = renderHook(() => ({ auth: useAuth(), liste: useFavorites() }), { wrapper })
  await gecsin(40_000)
  expect(r.result.current.auth).toMatchObject({ user: null, loading: true })
  act(() => r.result.current.liste.setDurum(KART, DURUM_BAYILMA))

  yenileme = () => yanit(oturum(3600, 'yeni'))
  await gecsin(120_000)
  expect(r.result.current.auth).toMatchObject({ user: { id: 'u1' }, loading: false })
  expect(r.result.current.liste.durum(KART)).toBe(DURUM_BAYILMA)
  expect(tablo.get(KAYIT.key)).toMatchObject({ like: 2, watchlist: false })
  // Tek yükleme (iki okuma): oturumu açan yenileme ikinci bir yükleme başlatmaz.
  expect(istekSayisi).toMatchObject({ okuma: 2, yazma: 1 })
})

it('yenileme anahtarı gerçekten geçersizse çıkış sayılır, "bakılıyor"da takılmaz', async () => {
  istemciKur(() => yanit({ error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }, 400))
  const r = renderHook(() => useAuth(), { wrapper })
  await gecsin(10_000)
  expect(r.result.current).toMatchObject({ user: null, loading: false })
})

const kopuk = () => { throw new TypeError('Failed to fetch') }
const agGeldi = () => act(async () => { window.dispatchEvent(new Event('online')) })

it('ağ, yenileme soğumasında dönerse gidemeyen karar oturum yenilenince kendiliğinden gider', async () => {
  istemciKur(kopuk, 200)
  const r = renderHook(() => useFavorites(), { wrapper })
  await gecsin(5_000)
  expect(r.result.current.hazir).toBe(true)
  await gecsin(200_000)
  act(() => r.result.current.setDurum(KART, DURUM_BAYILMA))
  // Yenilemenin son denemesi de düşene dek bekle: kitaplık 60 sn yeniden sormaz.
  let once
  do { once = istekSayisi.token; await gecsin(20_000) } while (istekSayisi.token !== once)
  yenileme = () => yanit(oturum(3600, 'yeni'))
  await agGeldi()
  await gecsin(5_000)
  expect(istekSayisi).toMatchObject({ token: once, yazma: 0 })

  await gecsin(90_000)
  expect(tablo.get(KAYIT.key)).toMatchObject({ like: 2, watchlist: false })
  expect(istekSayisi.yazma).toBe(1)
})

// Saati ileri olan cihazda her oturum sorgusu yeni bir yenileme doğurur.
it('her sorguda yenilenen oturum ve hep düşen yazma istek döngüsü kurmaz', async () => {
  istemciKur(() => (istekSayisi.token > 150 ? kopuk() : yanit(oturum(-100, 'yeni'))))
  yazma = () => yanit({ message: 'dolu' }, 500)
  const r = renderHook(() => useFavorites(), { wrapper })
  await gecsin(5_000)
  expect(r.result.current.hazir).toBe(true)
  const once = istekSayisi.token
  act(() => r.result.current.setDurum(KART, DURUM_BAYILMA))
  await gecsin(20_000)
  expect(istekSayisi.token - once).toBeLessThan(8)
  expect(istekSayisi.yazma).toBeLessThan(6)
})
