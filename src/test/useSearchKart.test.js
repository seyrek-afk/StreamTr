import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSearch } from '../hooks/useSearch.js'

describe('useSearch — tmdbToCard edge cases', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('review under 220 chars is NOT appended ellipsis', async () => {
    const shortContent = 'A'.repeat(100)
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Test', original_title: 'Test',
        release_date: '2020-01-01', vote_average: 7.0, overview: 'Good movie.',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [{ author: 'user1', content: shortContent }] },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Test', year: '2020', posterPath: null })
      await vi.runAllTimersAsync()
    })

    const review = result.current.selectedItem?.reviews[0]
    expect(review?.quote).not.toMatch(/…$/)
    expect(review?.quote).toHaveLength(100)
  })

  it('review of exactly 220 chars is NOT truncated', async () => {
    const exactContent = 'B'.repeat(220)
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Test', original_title: 'Test',
        release_date: '2020-01-01', vote_average: 7.0, overview: 'Desc',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [{ author: 'user1', content: exactContent }] },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Test', year: '2020', posterPath: null })
      await vi.runAllTimersAsync()
    })

    const review = result.current.selectedItem?.reviews[0]
    expect(review?.quote).not.toMatch(/…$/)
    expect(review?.quote).toHaveLength(220)
  })

  it('director extracted from crew when Director job exists', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Directed Film', original_title: 'Directed Film',
        release_date: '2020-01-01', vote_average: 8.0, overview: 'A film.',
        genres: [],
        credits: {
          cast: [],
          crew: [
            { id: 101, name: 'Christopher Nolan', job: 'Director' },
            { id: 102, name: 'Someone Else', job: 'Producer' },
          ],
        },
        reviews: { results: [] },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Directed Film', year: '2020', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.director?.name).toBe('Christopher Nolan')
    expect(result.current.selectedItem?.director?.id).toBe(101)
  })

  it('director is null when no crew or created_by exists', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'NoDir Film', original_title: 'NoDir Film',
        release_date: '2020-01-01', vote_average: 6.5, overview: 'No director.',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [] },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'NoDir Film', year: '2020', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.director).toBeNull()
  })

  it('trailer key extracted from YouTube Trailer', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Action Film', original_title: 'Action Film',
        release_date: '2023-01-01', vote_average: 7.5, overview: 'Boom!',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [] },
        videos: {
          results: [
            { key: 'abc123', type: 'Trailer', site: 'YouTube' },
            { key: 'def456', type: 'Teaser', site: 'YouTube' },
          ],
        },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Action Film', year: '2023', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.trailerKey).toBe('abc123')
  })

  it('trailerKey falls back to any YouTube video when no Trailer type', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Teaser Film', original_title: 'Teaser Film',
        release_date: '2023-01-01', vote_average: 7.5, overview: 'Tease!',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [] },
        videos: {
          results: [
            { key: 'xyz789', type: 'Teaser', site: 'YouTube' },
          ],
        },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Teaser Film', year: '2023', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.trailerKey).toBe('xyz789')
  })

  it('trailerKey is null when no YouTube video exists', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'No Trailer', original_title: 'No Trailer',
        release_date: '2023-01-01', vote_average: 7.0, overview: 'No trailer.',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [] },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'No Trailer', year: '2023', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.trailerKey).toBeNull()
  })

  it('similarItems sliced to 12', async () => {
    const manyRecs = Array.from({ length: 20 }, (_, i) => ({
      id: i + 100, media_type: 'movie', title: `Rec ${i}`, name: `Rec ${i}`,
      release_date: '2023-01-01', first_air_date: null, poster_path: null,
    }))

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Main Film', original_title: 'Main Film',
        release_date: '2023-01-01', vote_average: 8.0, overview: 'Main.',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [] },
        videos: { results: [] },
        recommendations: { results: manyRecs },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Main Film', year: '2023', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.similarItems).toHaveLength(12)
  })

  it('reviews sliced to max 3', async () => {
    const manyReviews = Array.from({ length: 10 }, (_, i) => ({
      author: `User${i}`, content: `Great movie review number ${i}`,
    }))

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Well Reviewed', original_title: 'Well Reviewed',
        release_date: '2023-01-01', vote_average: 9.0, overview: 'Amazing!',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: manyReviews },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Well Reviewed', year: '2023', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.reviews).toHaveLength(3)
  })

  it('imdbScore is null when vote_average is 0', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 1, title: 'Unrated', original_title: 'Unrated',
        release_date: '2023-01-01', vote_average: 0, overview: 'Not rated.',
        genres: [],
        credits: { cast: [], crew: [] },
        reviews: { results: [] },
        videos: { results: [] },
        recommendations: { results: [] },
      }),
    })

    const { result } = renderHook(() => useSearch())
    await act(async () => {
      result.current.selectSuggestion({ id: 1, mediaType: 'movie', title: 'Unrated', year: '2023', posterPath: null })
      await vi.runAllTimersAsync()
    })

    expect(result.current.selectedItem?.imdbScore).toBeNull()
  })
})
