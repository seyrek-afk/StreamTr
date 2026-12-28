import { describe, it, expect, afterEach } from 'vitest'
import { bandiBoya, bantRenkleri, ESIK, HIS_RENKLERI, karsitlik } from '../lib/bant.js'
import { THEMES } from '../constants/index.js'
import { secenekler, VARSAYILAN_CUMLE } from '../lib/cumle.js'

const HISLER = secenekler('his', VARSAYILAN_CUMLE).map(s => s.deger)
const BIRLESIMLER = [
  ...THEMES.map(t => [`tema ${t.id}`, null, t]),
  ...HISLER.map(h => [`his ${h}`, h, THEMES[0]]),
]

describe('bant rengi', () => {
  it('cümledeki her hissin rengi var, fazlası yok', () => {
    expect(Object.keys(HIS_RENKLERI).sort()).toEqual([...HISLER].sort())
  })

  it('ölçüt doğru: siyah-beyaz 21, aynı renk 1', () => {
    expect(karsitlik('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(karsitlik('#777777', '#777777')).toBe(1)
  })

  it.each(BIRLESIMLER)('%s: mürekkep, soluk yazı ve üzerine gelinen zemin 4,5:1 geçer', (_, his, tema) => {
    const { bant, murekkep, soluk, ustunde } = bantRenkleri(his, tema)
    expect(karsitlik(murekkep, bant)).toBeGreaterThanOrEqual(ESIK)
    expect(karsitlik(soluk, bant)).toBeGreaterThanOrEqual(ESIK)
    expect(karsitlik(murekkep, ustunde)).toBeGreaterThanOrEqual(ESIK)
  })

  it('his seçiliyken renk temadan bağımsızdır, his yokken temanın vurgusudur', () => {
    expect(new Set(THEMES.map(t => bantRenkleri('ger', t).bant)).size).toBe(1)
    for (const t of THEMES) expect(bantRenkleri(null, t).bant).toBe(t.css['--accent'].toLowerCase())
  })
})

describe('bandiBoya', () => {
  afterEach(() => { document.documentElement.removeAttribute('style') })

  it('CSS değişkenlerini ve tarayıcı çubuğunun rengini birlikte yazar', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000000">'
    const renkler = bantRenkleri('guldur', THEMES[0])
    bandiBoya(renkler)
    const stil = document.documentElement.style
    expect(stil.getPropertyValue('--bant')).toBe(renkler.bant)
    expect(stil.getPropertyValue('--bant-murekkep')).toBe(renkler.murekkep)
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1)
    expect(document.querySelector('meta[name="theme-color"]').content).toBe(renkler.bant)
  })
})
