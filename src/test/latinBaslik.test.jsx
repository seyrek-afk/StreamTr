import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { adlariYerlestir, adOnbelleginiTemizle, okunmazBaslik } from '../lib/latinBaslik.js'
import { useLatinBaslik } from '../hooks/useLatinBaslik.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'
import { adYaz } from '../lib/hafiza.js'

const kart = (id, title, ek) => ({ title, _tmdbId: id, _mediaType: 'tv', ...ek })
const adVer = (ad) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ name: ad }) })))

beforeEach(() => { localStorage.clear(); adOnbelleginiTemizle(); istekOnbelleginiTemizle() })
afterEach(() => vi.unstubAllGlobals())

it('yalnız harf içerip Latin harfi içermeyen başlık okunmazdır', () => {
  expect(['그대에게 드림', 'เด็กใหม่', 'Тест', '進撃の巨人 2'].map(okunmazBaslik)).toEqual([true, true, true, true])
  expect(['Çukur', '1917', '86', 'Re:ゼロ', '', undefined].map(okunmazBaslik)).toEqual([false, false, false, false, false, false])
})

describe('useLatinBaslik', () => {
  it('okunmaz başlığın yerine İngilizce adı koyar ve cihazda saklar', async () => {
    adVer('Girl from Nowhere')
    const liste = [kart(1, 'เด็กใหม่'), kart(2, 'Çukur')]
    const { result } = renderHook(() => useLatinBaslik(liste))
    expect(result.current).toBe(liste)
    await waitFor(() => expect(result.current.map(k => k.title)).toEqual(['Girl from Nowhere', 'Çukur']))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][0]).toContain('/tv/1?language=en-US')

    adOnbelleginiTemizle()
    expect(adlariYerlestir(liste)[0].title).toBe('Girl from Nowhere')
  })

  it('İngilizcesi de okunmazsa özgün ad kalır ve yeniden sorulmaz', async () => {
    adVer('결혼의 완성')
    const { result, rerender } = renderHook(({ l }) => useLatinBaslik(l), { initialProps: { l: [kart(3, '결혼의 완성')] } })
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    await new Promise(r => setTimeout(r, 0))
    rerender({ l: [kart(3, '결혼의 완성'), kart(4, 'Dark')] })
    expect(result.current[0].title).toBe('결혼의 완성')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('okunur listede istek yok; geçersiz kimlik URL\'ye girmez', async () => {
    adVer('X')
    renderHook(() => useLatinBaslik([kart(5, 'Dark'), kart('../a', '그대')]))
    await new Promise(r => setTimeout(r, 0))
    expect(fetch).not.toHaveBeenCalled()
  })

  it('saklanan ad ilk karede yerindedir', () => {
    adYaz('tv:7', 'Alchemy of Souls')
    adVer('X')
    const { result } = renderHook(() => useLatinBaslik([kart(7, '환혼')]))
    expect(result.current[0].title).toBe('Alchemy of Souls')
    expect(fetch).not.toHaveBeenCalled()
  })
})
