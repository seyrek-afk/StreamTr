import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  isAnimation, withoutAnimation, readShowAnimation, saveShowAnimation, ANIMATION_PREF_KEY,
} from '../lib/listLogic.js'

describe('isAnimation (AC-5)', () => {
  it('Türkçe etiketi büyük/küçük harf ve boşluktan bağımsız tanır', () => {
    expect(isAnimation({ genres: ['Animasyon'] })).toBe(true)
    expect(isAnimation({ genres: ['animasyon'] })).toBe(true)
    expect(isAnimation({ genres: [' Animasyon '] })).toBe(true)
    expect(isAnimation({ genres: ['ANİMASYON'] })).toBe(true)
    expect(isAnimation({ genres: ['Aksiyon', 'Animasyon'] })).toBe(true)
  })

  it('animasyon olmayan ya da türü bilinmeyen yapım false', () => {
    expect(isAnimation({ genres: ['Dram'] })).toBe(false)
    expect(isAnimation({ genres: [] })).toBe(false)
    expect(isAnimation({ genres: null })).toBe(false)
    expect(isAnimation({})).toBe(false)
    expect(isAnimation(null)).toBe(false)
    expect(isAnimation(undefined)).toBe(false)
    expect(isAnimation({ genres: [16, null] })).toBe(false)
  })

  it('withoutAnimation animasyonları çıkarır, sırayı korur', () => {
    const list = [
      { title: 'A', genres: ['Dram'] },
      { title: 'B', genres: ['Animasyon'] },
      { title: 'C' },
    ]
    expect(withoutAnimation(list).map(i => i.title)).toEqual(['A', 'C'])
    expect(withoutAnimation(null)).toEqual([])
  })
})

describe('animasyon tercihi — localStorage (FR-1, AC-2)', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('boşken varsayılan gizli (false)', () => {
    expect(readShowAnimation()).toBe(false)
  })

  it("'1' / '0' olarak yazılır ve geri okunur", () => {
    saveShowAnimation(true)
    expect(localStorage.getItem(ANIMATION_PREF_KEY)).toBe('1')
    expect(readShowAnimation()).toBe(true)
    saveShowAnimation(false)
    expect(localStorage.getItem(ANIMATION_PREF_KEY)).toBe('0')
    expect(readShowAnimation()).toBe(false)
  })

  it('localStorage hata fırlatırsa çökmez, varsayılana düşer', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('kapalı') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('kota') })
    expect(readShowAnimation()).toBe(false)
    expect(saveShowAnimation(true)).toBe(false)
  })
})
