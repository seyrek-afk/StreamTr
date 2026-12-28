import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, beforeEach } from 'vitest'
import { render } from '@testing-library/react'
import { createElement } from 'react'
import BrandMark from '../components/BrandMark.jsx'
import { ISARET, faviconSvg, applyFavicon } from '../lib/favicon.js'
import { bantRenkleri } from '../lib/bant.js'
import { DEFAULT_THEME_ID, THEMES } from '../constants/index.js'

describe('favicon', () => {
  beforeEach(() => { document.head.innerHTML = '' })

  it('her temada bandın rengi ve mürekkebiyle çizilir', () => {
    for (const tema of THEMES) {
      const { bant, murekkep } = bantRenkleri(null, tema)
      expect(faviconSvg(tema)).toContain(`fill="${bant}"`)
      expect(faviconSvg(tema)).toContain(`stroke="${murekkep}"`)
    }
  })

  it('bantta ve sekmede aynı işaret: halka, dolu dilim, iç yay', () => {
    const kutu = document.createElement('div')
    kutu.innerHTML = faviconSvg(THEMES[0])
    const { container } = render(createElement(BrandMark))
    const { halka, dilim, yay } = ISARET
    for (const kok of [kutu, container]) {
      const olcu = (el, adlar) => adlar.map(ad => el.getAttribute(ad))
      const halkalar = [...kok.querySelectorAll('circle')]
      expect(halkalar.map(h => olcu(h, ['cx', 'cy', 'r', 'stroke-width'])))
        .toEqual([['16', '16', String(halka.r), String(halka.kalinlik)]])
      const [dolu, cizgi, ...fazla] = kok.querySelectorAll('path')
      expect(dolu.getAttribute('d')).toBe(dilim)
      expect(dolu.getAttribute('fill')).not.toBe('none')
      expect(olcu(cizgi, ['d', 'stroke-width', 'stroke-linecap'])).toEqual([yay.d, String(yay.kalinlik), 'round'])
      expect(fazla).toHaveLength(0)
    }
  })

  it('public/favicon.svg varsayılan temanın simgesidir', () => {
    const dosya = fs.readFileSync(path.resolve(__dirname, '../../public/favicon.svg'), 'utf8')
    expect(dosya.trim()).toBe(faviconSvg(THEMES.find(t => t.id === DEFAULT_THEME_ID)))
  })

  it('var olan bağlantıyı günceller, yoksa oluşturur', () => {
    applyFavicon(THEMES[0])
    applyFavicon(THEMES[1])
    const baglantilar = document.querySelectorAll('link[rel="icon"]')
    expect(baglantilar).toHaveLength(1)
    expect(decodeURIComponent(baglantilar[0].href)).toContain(faviconSvg(THEMES[1]))
  })
})
