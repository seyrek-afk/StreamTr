import { describe, it, expect } from 'vitest'
import { PLATFORMS, THEMES, DEFAULT_THEME_ID, LEGACY_THEME_IDS, POSTER_GRADIENTS } from '../constants/index.js'

describe('PLATFORMS', () => {
  it('should have 6 platforms', () => {
    expect(PLATFORMS).toHaveLength(6)
  })

  it('every platform should have required fields', () => {
    PLATFORMS.forEach(p => {
      expect(p).toHaveProperty('id')
      expect(p).toHaveProperty('label')
      expect(p).toHaveProperty('color')
      expect(p).toHaveProperty('badge')
      expect(typeof p.id).toBe('string')
      expect(typeof p.color).toBe('string')
    })
  })

  it('every platform color should be a valid hex color', () => {
    const hexPattern = /^#[0-9A-Fa-f]{3,6}$/
    PLATFORMS.forEach(p => {
      expect(p.color).toMatch(hexPattern)
    })
  })

  it('should include Netflix and Amazon Prime', () => {
    const ids = PLATFORMS.map(p => p.id)
    expect(ids).toContain('Netflix')
    expect(ids).toContain('Amazon Prime')
    expect(ids).toContain('Disney+')
    expect(ids).toContain('Apple TV+')
  })
})

describe('THEMES', () => {
  const REQUIRED_CSS_VARS = [
    '--bg', '--bg-card', '--bg-elevated', '--bg-header',
    '--surface', '--surface-hover',
    '--accent', '--accent-ink', '--accent-contrast',
    '--border', '--border-strong', '--text', '--text-muted', '--text-faint',
    '--hover-border',
  ]

  it('should have 5 themes', () => {
    expect(THEMES).toHaveLength(5)
  })

  // NOT: `emoji` alanı kaldırıldı — arayüzde emoji kullanılmıyor (her işletim
  // sisteminde farklı çizilir, ikon setinin çizgisini tutturamaz, currentColor
  // almaz). Tema kartında emojinin yerini temanın kendi renk önizlemesi aldı.
  it('every theme should have required fields', () => {
    THEMES.forEach(theme => {
      expect(theme).toHaveProperty('id')
      expect(theme).toHaveProperty('label')
      expect(theme).toHaveProperty('preview')
      expect(theme).toHaveProperty('css')
      expect(Array.isArray(theme.preview)).toBe(true)
      expect(theme.preview).toHaveLength(3)
    })
  })

  it('every theme should have all required CSS variables', () => {
    THEMES.forEach(theme => {
      REQUIRED_CSS_VARS.forEach(cssVar => {
        expect(theme.css).toHaveProperty(cssVar)
      })
    })
  })

  it('theme IDs should be unique', () => {
    const ids = THEMES.map(t => t.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('DEFAULT_THEME_ID should exist in THEMES', () => {
    const ids = THEMES.map(t => t.id)
    expect(ids).toContain(DEFAULT_THEME_ID)
  })

  it('cinema theme should have gold accent', () => {
    const cinema = THEMES.find(t => t.id === 'cinema')
    expect(cinema).toBeDefined()
    expect(cinema.css['--accent']).toBe('#F5C518')
  })

  // Marka adı ve birebir rengi taşıyan tema taklit gibi duruyordu.
  it('no theme carries a streaming brand name', () => {
    THEMES.forEach(t => expect(t.label).not.toMatch(/netflix/i))
    expect(THEMES.find(t => t.id === 'netflix')).toBeUndefined()
  })

  it('kirmizi theme has a darker red accent and an AA text variant', () => {
    const red = THEMES.find(t => t.id === 'kirmizi')
    expect(red.label).toBe('Kırmızı')
    expect(red.css['--accent']).toBe('#C8141E')
    expect(red.css['--accent-ink']).not.toBe(red.css['--accent'])
  })

  it('legacy netflix id maps to kirmizi', () => {
    expect(LEGACY_THEME_IDS.netflix).toBe('kirmizi')
  })

  it('varsayılan tema Neon Siber', () => {
    expect(DEFAULT_THEME_ID).toBe('neon')
  })
})

describe('POSTER_GRADIENTS', () => {
  it('should have 9 gradients', () => {
    expect(POSTER_GRADIENTS).toHaveLength(9)
  })

  it('every gradient should be an array of 2 hex colors', () => {
    const hexPattern = /^#[0-9A-Fa-f]{3,6}$/
    POSTER_GRADIENTS.forEach(grad => {
      expect(Array.isArray(grad)).toBe(true)
      expect(grad).toHaveLength(2)
      grad.forEach(color => {
        expect(color).toMatch(hexPattern)
      })
    })
  })
})
