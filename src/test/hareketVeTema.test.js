// jsdom CSS uygulamaz (css: false); kurallar kaynak dosyadan okunur.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { THEMES } from '../constants/index.js'

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

// "{" ile açılan bloğun gövdesi, iç içe parantezlerle birlikte.
function blok(metin, basi) {
  let derinlik = 0
  for (let i = metin.indexOf('{', basi); i < metin.length; i++) {
    if (metin[i] === '{') derinlik++
    if (metin[i] === '}' && --derinlik === 0) return metin.slice(metin.indexOf('{', basi) + 1, i)
  }
  return ''
}

describe('prefers-reduced-motion', () => {
  const basi = css.indexOf('@media (prefers-reduced-motion: reduce)')
  const azaltilmis = blok(css, basi)
  const geriKalan = css.replace(azaltilmis, '')

  const hareketli = [...css.matchAll(/@keyframes\s+([\w-]+)/g)]
    .filter(m => /transform\s*:\s*(?!none)/.test(blok(css, m.index)))
    .map(m => m[1])
    .filter(ad => ad !== 'don') // dönen yükleme göstergesi

  it('yer değiştiren her canlandırmanın azaltılmış harekette karşılığı var', () => {
    expect(basi).toBeGreaterThan(-1)
    expect(hareketli.length).toBeGreaterThan(0)
    const sinifAdlari = (secici) => secici.match(/\.[a-z][\w-]*/g) ?? []
    for (const ad of hareketli) {
      const kullananlar = [...geriKalan.matchAll(new RegExp(`([^{}]+)\\{[^{}]*animation(?:-name)?\\s*:[^;{}]*\\b${ad}\\b`, 'g'))]
      for (const [, secici] of kullananlar) {
        for (const tekil of secici.split(',')) {
          const hedef = sinifAdlari(tekil).at(-1)
          expect(azaltilmis, `${tekil.trim()} → ${ad}`).toContain(hedef)
        }
      }
    }
  })

  it('geçişler yalnız opaklık ve renge iner', () => {
    expect(azaltilmis).toMatch(/transition-property:\s*opacity, color, background-color\s*!important/)
  })
})

describe('tema yüzeyleri', () => {
  // Saydam olursa tepsi ve menü arkasındaki ızgarayla karışıp okunmaz.
  it('her temanın --bg-elevated zemini opaktır', () => {
    for (const t of THEMES) expect(t.css['--bg-elevated'], t.id).toMatch(/^#[0-9a-f]{6}$/i)
  })
})
