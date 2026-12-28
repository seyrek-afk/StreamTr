import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import SaveControls from '../components/SaveControls.jsx'
import UndoToast from '../components/UndoToast.jsx'
import { DeviceProvider } from '../contexts/DeviceContext.jsx'
import { FavoritesProvider } from '../contexts/FavoritesContext.jsx'

const sar = (ui) => render(<FavoritesProvider>{ui}</FavoritesProvider>)

const yapim = (i) => ({
  key: `k${i}`, title: `Yapım ${i}`, year: '2020', type: 'dizi',
  genres: ['Dram'], imdbScore: 8, _tmdbId: i, _mediaType: 'tv',
})

const ilkMatchMedia = window.matchMedia
afterEach(() => { window.matchMedia = ilkMatchMedia })

describe('SaveControls', () => {
  beforeEach(() => { localStorage.clear() })

  it('dört durumu da aynı anda gösterir', () => {
    sar(<SaveControls item={yapim(1)} />)
    expect(screen.getByRole('button', { name: 'Beğendim' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Bayıldım' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'İzleyeceğim' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Bana göre değil' })).toBeTruthy()
  })

  // 44 px'lik dört hedef karta sığmaz; dördüncüsü dokunmatikte ayrıntıdadır.
  it('dokunmatikte "Bana göre değil" kartta yok, yazılı biçimde var', () => {
    window.matchMedia = vi.fn((q) => ({ matches: q === '(pointer: coarse)', media: q, addEventListener() {}, removeEventListener() {} }))
    const { rerender } = render(<DeviceProvider><FavoritesProvider><SaveControls item={yapim(1)} /></FavoritesProvider></DeviceProvider>)
    expect(screen.queryByRole('button', { name: 'Bana göre değil' })).toBeNull()
    rerender(<DeviceProvider><FavoritesProvider><SaveControls item={yapim(1)} yazili /></FavoritesProvider></DeviceProvider>)
    expect(screen.getByRole('button', { name: 'Bana göre değil' })).toBeTruthy()
  })

  it('boştan doğrudan herhangi bir duruma geçilebilir', () => {
    sar(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Bayıldım' }))
    expect(screen.getByRole('button', { name: 'Bayıldım' }).getAttribute('aria-pressed')).toBe('true')
  })

  // DÖRDÜ BİRBİRİNİ DIŞLAR: son seçim kazanır, aynı anda yalnız biri işaretli.
  it('yeni seçim öncekini bırakır — hiçbir zaman iki düğme birden basılı olmaz', () => {
    const { container } = sar(<SaveControls item={yapim(1)} />)
    const basiliSayisi = () =>
      container.querySelectorAll('.kaydet-dugme[aria-pressed="true"]').length

    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    expect(basiliSayisi()).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'İzleyeceğim' }))
    expect(basiliSayisi()).toBe(1)
    expect(screen.getByRole('button', { name: 'Beğendim' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Bayıldım' }))
    expect(basiliSayisi()).toBe(1)
    expect(screen.getByRole('button', { name: 'İzleyeceğim' })).toBeTruthy()
  })

  it('aynı düğmeye tekrar basmak durumu kaldırır', () => {
    const { container } = sar(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    expect(container.querySelectorAll('.kaydet-dugme[aria-pressed="true"]')).toHaveLength(0)
  })

  it('grubun erişilebilir adı yapımı söyler', () => {
    sar(<SaveControls item={yapim(1)} />)
    expect(screen.getByRole('group', { name: 'Yapım 1: listelerim' })).toBeTruthy()
  })
})

describe('UndoToast — geri al bildirimi', () => {
  beforeEach(() => { localStorage.clear() })

  const sarToast = (ui) => render(
    <FavoritesProvider>{ui}<UndoToast /></FavoritesProvider>
  )

  it('durum değişince ne olduğunu SOMUT söyler ve geri al sunar', () => {
    sarToast(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    expect(screen.getByText(/Beğendiklerime eklendi/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Geri al/ })).toBeTruthy()
  })

  // Dışlayıcı modelde en kritik bilgi ÖNCEKİ durumun silindiğidir; mesaj
  // "kaydedildi" deyip geçerse kullanıcı ne kaybettiğini bilemez.
  it('taşıma mesajı hem çıkılan hem girilen listeyi adlandırır', () => {
    sarToast(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bayıldım' }))
    expect(screen.getByText(/Beğendiklerimden Bayıldıklarıma taşındı/)).toBeTruthy()
  })

  it('geri al önceki durumu gerçekten geri yükler', () => {
    const { container } = sarToast(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bayıldım' }))
    fireEvent.click(screen.getByRole('button', { name: /Geri al/ }))
    expect(screen.getByRole('button', { name: 'Beğendim' }).getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelectorAll('.kaydet-dugme[aria-pressed="true"]')).toHaveLength(1)
  })

  // Geri alma yeni bir "son işlem" üretmemeli, yoksa bildirim kendi kendini
  // doğurur ve kullanıcı döngüden çıkamaz.
  it('geri aldıktan sonra bildirim kapanır', () => {
    sarToast(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    fireEvent.click(screen.getByRole('button', { name: /Geri al/ }))
    expect(screen.queryByRole('button', { name: /Geri al/ })).toBeNull()
  })

  it('odağı çalmaz — role=status ile duyurur', () => {
    sarToast(<SaveControls item={yapim(1)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Beğendim' }))
    expect(screen.getByRole('status')).toBeTruthy()
  })
})
