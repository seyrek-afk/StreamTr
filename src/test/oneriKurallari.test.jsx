import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { localRecommendations, useRecommendations } from '../hooks/useRecommendations.js'
import { devamlariSeyrelt, seriKoku, titleKeys } from '../lib/recommend.js'
import { loadPlatforms, providerCache } from '../lib/platforms.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

const film = (id, title, ek) => ({
  id, media_type: 'movie', title, release_date: '2005-01-01', genre_ids: [28], vote_average: 8, vote_count: 5000, ...ek,
})
const matrix = { key: 'tmdb:movie:603', title: 'Matrix', year: '1999', tmdbId: 603, mediaType: 'movie', genres: ['Aksiyon'], _w: 2 }
const oneriler = [film(604, 'Matrix Reloaded'), film(605, 'Matrix Revolutions'), ...Array.from({ length: 12 }, (_, i) => film(700 + i, `Ayrı Film ${String.fromCharCode(65 + i)}`))]

function sahte({ seri = true } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const json = (() => {
      if (url.includes('/recommendations')) return { results: oneriler }
      if (url.includes('/discover/')) return { results: [] }
      if (url.includes('/collection/2344')) return { parts: [{ id: 603 }, { id: 604 }, { id: 605 }] }
      if (/\/movie\/60[45]\?/.test(url)) return seri ? { belongs_to_collection: { id: 2344 } } : null
      return {}
    })()
    return json ? { ok: true, status: 200, json: async () => json } : { ok: false, status: 500, headers: new Headers() }
  }))
}
const sirala = async (tohum = [matrix], ...ek) => {
  const r = renderHook(() => useRecommendations(tohum, ...ek))
  await waitFor(() => expect(r.result.current.recommendations.length).toBeGreaterThan(0))
  return r.result.current.recommendations
}

beforeEach(() => { localStorage.clear(); istekOnbelleginiTemizle(); providerCache.clear() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('devam filmleri', () => {
  it('ilk sıra devam filmi olmaz, ilk onda en çok bir tane; ötekiler sonraya kalır', async () => {
    sahte()
    const idler = (await sirala()).map(k => k._tmdbId)
    const devam = idler.map((id, i) => ([604, 605].includes(id) ? i : -1)).filter(i => i >= 0)
    expect(idler).toHaveLength(14)
    expect(devam).toHaveLength(2)
    expect(devam[0]).toBeGreaterThan(0)
    expect(devam.filter(i => i < 10)).toHaveLength(1)
  })

  it('seri dışı öneri dokuz olsa da hiçbir devam filmi düşmez, fazlası onuncudan sonraya kalır', () => {
    const devam = ['d1', 'd2', 'd3'].map(k => ({ k, d: 1 }))
    const ayri = Array.from({ length: 9 }, (_, i) => ({ k: `a${i}` }))
    for (const liste of [[...devam, ...ayri], [...ayri, ...devam]]) {
      const sonuc = devamlariSeyrelt(liste, c => c.d)
      expect(sonuc).toHaveLength(12)
      expect(sonuc[0].d).toBeUndefined()
      expect(sonuc.slice(0, 10).filter(c => c.d)).toHaveLength(1)
    }
  })

  it('ilk on dolmuyorsa da kural geçerlidir', () => {
    const sonuc = devamlariSeyrelt([{ k: 'd1', d: 1 }, { k: 'a' }, { k: 'd2', d: 1 }, { k: 'b' }], c => c.d)
    expect(sonuc.map(c => c.k)).toEqual(['a', 'd1', 'b'])
  })

  it('seri bilgisi alınamazsa başlık köküne bakılır', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    sahte({ seri: false })
    const ilk = devamlariSeyrelt([{ k: 'd1', d: 1 }, { k: 'd2', d: 1 }, { k: 'a' }], c => c.d)
    expect(ilk.map(c => c.k)).toEqual(['a', 'd1'])
    expect((await sirala([{ ...matrix, title: 'Matrix: Başlangıç' }]))[0]._tmdbId).toBeGreaterThanOrEqual(604)
  })

  it('başlık kökü sıra sayısını ve alt başlığı atar', () => {
    expect(['Testere 2', 'Rocky III', 'Yüzüklerin Efendisi: İki Kule', 'Matrix'].map(seriKoku))
      .toEqual(['testere', 'rocky', 'yüzüklerinefendisi', 'matrix'])
  })
})

describe('kayıtlar', () => {
  it('çift kayıt tek oydur: aynı yapımın önerileri bir kez istenir, güçlü ağırlık kalır', async () => {
    sahte()
    await sirala([{ ...matrix, key: 'title:Matrix:1999', tmdbId: undefined, mediaType: undefined, _w: 1 }, matrix])
    expect(fetch.mock.calls.filter(([u]) => u.includes('/recommendations'))).toHaveLength(1)
    expect(fetch.mock.calls.some(([u]) => u.includes('/search/multi'))).toBe(false)
  })

  it('gizlenen ya da listeye eklenen öneri yeni liste gelmeden ekrandan düşer', async () => {
    sahte()
    const { result, rerender } = renderHook(({ d }) => useRecommendations([matrix], d), { initialProps: { d: [] } })
    await waitFor(() => expect(result.current.recommendations.length).toBeGreaterThan(0))
    const hedef = result.current.recommendations[0]
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    rerender({ d: [hedef.key] })
    expect(result.current.recommendations.map(k => k.key)).not.toContain(hedef.key)
    expect(result.current.recommendations.length).toBeGreaterThan(0)
  })
})

describe('yerel yedek öneriler', () => {
  it('gizlenen yapımı anahtarı tutmasa da başlığıyla dışlar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('kopuk') }))
    const tohum = [{ ...matrix, genres: ['Dram', 'Suç'] }]
    const hedef = (await sirala(tohum))[0]
    const { result, rerender } = renderHook(({ k, b }) => useRecommendations(tohum, k, b), { initialProps: { k: [], b: [] } })
    await waitFor(() => expect(result.current.recommendations.map(r => r.title)).toContain(hedef.title))
    // Kullanıcı aynı yapımın TMDB sürümünü gizledi: kimlik farklı, ad ve yıl aynı.
    rerender({ k: ['tmdb:tv:424242'], b: titleKeys(hedef) })
    expect(result.current.recommendations.map(r => r.title)).not.toContain(hedef.title)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.recommendations.length).toBeGreaterThan(0)
    expect(result.current.recommendations.map(r => r.title)).not.toContain(hedef.title)
  })

  it('listedeki yapımın yerini sıradaki öneri doldurur', () => {
    const tohum = [{ ...matrix, genres: ['Dram', 'Suç'] }]
    const [ilk] = localRecommendations(tohum)
    const sonra = localRecommendations(tohum, [], { excludeTitles: titleKeys(ilk) })
    expect(sonra.map(r => r.title)).not.toContain(ilk.title)
    expect(sonra).toHaveLength(localRecommendations(tohum).length)
  })
})

describe('platform bilgisi', () => {
  const kart = { _tmdbId: 1, _mediaType: 'tv' }
  it('alınamayan yanıt "platformu yok" diye saklanmaz', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))
    await loadPlatforms([kart])
    expect(providerCache.size).toBe(0)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: { TR: { ads: [{ provider_id: 342 }] } } }) })))
    await loadPlatforms([kart])
    expect(providerCache.get('tv:1')).toEqual(['puhutv'])
  })

  it('yanıt vermeyen istek on saniyede bırakılır', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn((_u, { signal }) => new Promise((_c, reddet) => {
      signal.addEventListener('abort', () => reddet(new DOMException('x', 'AbortError')))
    })))
    const soz = loadPlatforms([kart])
    await vi.advanceTimersByTimeAsync(10_000)
    await soz
    expect(providerCache.size).toBe(0)
    vi.useRealTimers()
  })
})
