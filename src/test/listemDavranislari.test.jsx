// Listem'in eski "Bana Özel" sekmesinden devraldığı kurallar. Öneri hattı ayrı
// test edilir; burada yalnız ona ne verildiği ve sonucun nasıl gösterildiği.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import React from 'react'
import Listem from '../components/Listem.jsx'
import { FavoritesProvider } from '../contexts/FavoritesContext.jsx'
import { providerCache } from '../lib/platforms.js'

const oneri = vi.hoisted(() => ({ liste: [], cagri: [] }))
vi.mock('../lib/supabase.js', () => ({ getSupabase: async () => null, isSupabaseConfigured: false }))
vi.mock('../hooks/useRecommendations.js', () => ({
  useRecommendations: (tohum, anahtarlar, basliklar, secenek) => {
    oneri.cagri.push({ tohum, anahtarlar, basliklar, secenek })
    return { recommendations: oneri.liste, loading: false, error: null }
  },
}))

const kayit = (id, ek) => ({
  key: `tv:${id}`, title: `Kayıt ${id}`, year: '2019', type: 'dizi', genres: ['Dram'],
  _tmdbId: id, _mediaType: 'tv', tmdbId: id, mediaType: 'tv', like: 0, watchlist: false, ...ek,
})
const yaz = (...k) => localStorage.setItem('streamtr-favorites', JSON.stringify(k))
const cizgi = { key: 'title:Öneri Çizgi:2020', title: 'Öneri Çizgi', year: '2020', type: 'film', genres: ['Animasyon'] }

const onListe = vi.fn()
const onAnimasyon = vi.fn()
const sar = (ek) => render(
  <FavoritesProvider>
    <Listem acikListe={null} onListe={onListe} animasyon={false} onAnimasyon={onAnimasyon} {...ek} />
  </FavoritesProvider>
)

beforeEach(() => {
  localStorage.clear()
  providerCache.clear()
  oneri.liste = []
  oneri.cagri = []
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ results: {} }) })))
})
afterEach(() => vi.unstubAllGlobals())

describe('öneri girdileri', () => {
  it('tohum yalnız beğenilerdir; "bana göre değil" ve izleme listesi öneriden çıkarılır', () => {
    yaz(kayit(1, { like: 2 }), kayit(2, { watchlist: true }), kayit(3, { gizli: true }))
    sar()
    const son = oneri.cagri.at(-1)
    expect(son.tohum.map(k => k.title)).toEqual(['Kayıt 1'])
    expect(son.anahtarlar).toEqual(['tv:1', 'tv:2', 'tv:3'])
    expect(son.basliklar.join('|')).toMatch(/kayıt3/)
    expect(son.secenek).toEqual({ hideAnimation: true })
  })

  it('animasyon açıkken tercih öneri hattına geçer', () => {
    yaz(kayit(1, { like: 2 }))
    sar({ animasyon: true })
    expect(oneri.cagri.at(-1).secenek).toEqual({ hideAnimation: false })
  })
})

describe('animasyon gizliyken', () => {
  it('öneriler yalnız animasyonsa açıklar ve göstermeyi önerir', () => {
    yaz(kayit(1, { like: 2 }))
    oneri.liste = [cizgi]
    sar()
    expect(screen.queryByText('Öneri Çizgi')).toBeNull()
    expect(screen.getByText(/yalnız animasyon yapımlardan oluşuyor/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Animasyonları göster' }))
    expect(onAnimasyon).toHaveBeenCalledWith(true)
  })

  it('kullanıcının kendi animasyon kaydı gizlenmez', () => {
    yaz(kayit(1, { like: 2, genres: ['Animasyon'] }))
    sar()
    expect(screen.getAllByText('Kayıt 1').length).toBeGreaterThan(0)
  })
})

describe('süzgeçler', () => {
  it('açık liste boşalınca raflara dönülür', () => {
    yaz(kayit(1, { like: 2 }))
    sar({ acikListe: 'watchlist' })
    expect(onListe).toHaveBeenCalledWith(null)
  })

  it('seçili platformun son kaydı kalkınca listeler sessizce boşalmaz', () => {
    providerCache.set('tv:1', ['Netflix'])
    yaz(kayit(1, { like: 2 }), kayit(2, { like: 2 }))
    sar({ acikListe: 'loved' })
    fireEvent.click(screen.getByRole('button', { name: 'Netflix 1' }))
    const kartlar = () => screen.queryAllByRole('article')
    expect(kartlar()).toHaveLength(1)
    const netflixli = kartlar()[0]
    fireEvent.click(within(netflixli).getByRole('button', { name: 'Bayıldım' }))
    expect(screen.queryByRole('button', { name: /^Netflix/ })).toBeNull()
    expect(kartlar()).toHaveLength(1)
    expect(screen.queryByText('Bu seçime uygun kayıt yok.')).toBeNull()
  })
})
