// Ham TMDB sonucu → kart. Silinen useStreamData ve appLogic testlerindeki
// eşleme değişmezleri (lib/cards.js).
import { describe, it, expect } from 'vitest'
import { buildTrendReason, tmdbToListCard, tmdbToTrendCard } from '../lib/cards.js'

const ham = (ek) => ({ id: 7, vote_average: 7.46, vote_count: 500, genre_ids: [28, 18, 99999], overview: 'x', ...ek })

describe('kart eşlemesi', () => {
  it('tür adı medyaya göre; bilinmeyen tür id düşer, ham id süzgeç için kalır', () => {
    const film = tmdbToListCard(ham({ title: 'F', release_date: '2023-01-15' }), 'movie')
    expect(film).toMatchObject({
      title: 'F', type: 'film', year: '2023', imdbScore: 7.5, genres: ['Aksiyon', 'Dram'],
      _genreIds: [28, 18, 99999], _releaseDate: '2023-01-15', _tmdbId: 7, _mediaType: 'movie', platforms: [],
    })
    const dizi = tmdbToListCard(ham({ name: 'D', first_air_date: '2019-05-01' }), 'tv')
    expect(dizi).toMatchObject({ title: 'D', type: 'dizi', year: '2019' })
    for (const uydurma of ['rottenTomatoesScore', 'letterboxdScore']) expect(film).not.toHaveProperty(uydurma)
  })

  it('oysuz yapımın puanı yoktur; tarih ve tür yoksa çökmez', () => {
    const k = tmdbToListCard({ id: 1, vote_average: 0 }, 'movie')
    expect(k).toMatchObject({ imdbScore: null, genres: [], _genreIds: [], _releaseDate: null, description: '' })
    expect(k.year).toBeUndefined()
  })

  it('gündem kartı sırasını, gerekçesini ve medyasını taşır', () => {
    const k = tmdbToTrendCard(ham({ media_type: 'tv', name: 'D', first_air_date: '2020-01-01' }), 1)
    expect(k).toMatchObject({ type: 'dizi', trendRank: 1, _mediaType: 'tv', releaseDate: '2020-01-01' })
    expect(k.trendReason).toBe('TMDB haftalık trendin zirvesi')
  })
})

describe('buildTrendReason sınırları', () => {
  const SIMDI = new Date('2026-12-27T00:00:00Z').getTime()
  const gunOnce = (gun) => new Date(SIMDI - gun * 86_400_000).toISOString().slice(0, 10)
  const neden = (item, sira = 50) => buildTrendReason({ vote_count: 1, popularity: 1, ...item }, sira, true, SIMDI)

  it.each([
    [0, 'Bu hafta yayınlandı'], [6, 'Bu hafta yayınlandı'], [7, 'Bu ay çıktı'], [29, 'Bu ay çıktı'],
    [30, 'Son 3 ayın gözde yapımı'], [89, 'Son 3 ayın gözde yapımı'], [90, 'TMDB haftalık trendinde 50. sırada'],
  ])('%s gün önce: %s', (gun, beklenen) => {
    expect(neden({ release_date: gunOnce(gun) })).toBe(beklenen)
  })

  it.each([
    [4, 'Bu haftanın top 10 yapımı'], [11, 'Bu hafta yoğun ilgi gören yapım'], [26, 'TMDB haftalık trendinde 26. sırada'],
  ])('%s. sıra: %s', (sira, beklenen) => {
    expect(neden({}, sira)).toBe(beklenen)
  })
})
