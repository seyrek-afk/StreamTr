import { useState, useRef, useCallback } from 'react'
import {
  mergeSearchResults, rankSearchResults, typoVariants,
} from '../lib/searchMatch.js'
import { GENRE_MAP } from '../lib/cards.js'
import { isValidTmdbRef } from '../lib/tmdb.js'
import { okunmazBaslik } from '../lib/latinBaslik.js'

const TMDB_BASE = 'https://api.themoviedb.org/3'
const API_KEY   = import.meta.env.VITE_TMDB_KEY

// Tek dilde ham arama sonucu döndürür. Hata/iptal durumunda boş dizi —
// bir dilin düşmesi diğerini engellemesin.
async function rawSearch(query, language, signal) {
  try {
    const res = await fetch(
      `${TMDB_BASE}/search/multi?query=${encodeURIComponent(query)}` +
      `&language=${language}&page=1&include_adult=false&api_key=${API_KEY}`,
      { signal }
    )
    if (!res.ok) return []
    const json = await res.json()
    return json.results || []
  } catch (e) {
    if (e.name === 'AbortError') throw e
    return []
  }
}

// İki dili paralel arar, birleştirir, alakaya göre sıralar.
// Sonuç boşsa ön-ek kırpma ile yazım hatası kurtarmayı dener (bkz. searchMatch.js).
async function smartSearch(query, signal) {
  const attempt = async (q) => {
    const [tr, en] = await Promise.all([
      rawSearch(q, 'tr-TR', signal),
      rawSearch(q, 'en-US', signal),
    ])
    return rankSearchResults(mergeSearchResults(tr, en), query)
  }

  let items = await attempt(query)
  if (items.length > 0) return { items, correctedFrom: null }

  for (const variant of typoVariants(query)) {
    const alt = await attempt(variant)
    if (alt.length > 0) return { items: alt, correctedFrom: variant }
  }
  return { items: [], correctedFrom: null }
}

// İki dil zaten istenmiş olduğundan okunmaz başlığın İngilizcesi elde hazırdır.
const okunurBaslik = (tr, en) => (okunmazBaslik(tr) && en && !okunmazBaslik(en) ? en : tr)

function toMiniItem(r) {
  const isMovie = r.media_type === 'movie' || r.title !== undefined
  return {
    tmdbId: r.id,
    mediaType: isMovie ? 'movie' : 'tv',
    title: r.title || r.name,
    year: (r.release_date || r.first_air_date || '').slice(0, 4),
    posterPath: r.poster_path,
  }
}

function tmdbToCard(tmdb, mediaType) {
  const isMovie = mediaType === 'movie'
  const voteAvg = tmdb.vote_average || 0
  const trailer = (tmdb.videos?.results || []).find(
    v => v.type === 'Trailer' && v.site === 'YouTube'
  ) || (tmdb.videos?.results || []).find(v => v.site === 'YouTube')

  const dirEntry = (tmdb.credits?.crew || []).find(p => p.job === 'Director')
    || tmdb.created_by?.[0]
    || null

  return {
    title: isMovie ? tmdb.title : tmdb.name,
    originalTitle: isMovie ? tmdb.original_title : tmdb.original_name,
    year: (isMovie ? tmdb.release_date : tmdb.first_air_date)?.slice(0, 4),
    imdbScore: voteAvg ? Number(voteAvg.toFixed(1)) : null,
    genres: (tmdb.genres || []).map(g => GENRE_MAP[g.id] || g.name),
    platforms: [],
    posterPath: tmdb.poster_path,
    description: tmdb.overview,
    cast: (tmdb.credits?.cast || []).slice(0, 8).map(c => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profilePath: c.profile_path,
    })),
    reviews: (tmdb.reviews?.results || []).slice(0, 3).map(r => ({
      source: 'TMDB',
      author: r.author,
      quote: (r.content || '').slice(0, 220) + ((r.content?.length || 0) > 220 ? '…' : ''),
    })),
    duration: isMovie ? tmdb.runtime : null,
    type: isMovie ? 'film' : 'dizi',
    _tmdbId: tmdb.id,
    _mediaType: mediaType,
    trailerKey: trailer?.key || null,
    director: dirEntry ? { id: dirEntry.id, name: dirEntry.name } : null,
    similarItems: (tmdb.recommendations?.results || []).slice(0, 12).map(toMiniItem),
  }
}

export function useSearch() {
  const [query,         setQuery]         = useState('')
  const [suggestions,   setSuggestions]   = useState([])
  const [suggesting,    setSuggesting]    = useState(false)
  const [selectedItem,  setSelectedItem]  = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError,   setDetailError]   = useState(null)
  // Yazım hatası kurtarma devreye girdiyse hangi kısaltılmış sorgunun sonuç
  // verdiğini tutar — kullanıcıya "şunu aradım" diye dürüstçe söylemek için.
  const [correctedFrom, setCorrectedFrom] = useState(null)

  const debounceRef    = useRef(null)
  const abortSearchRef = useRef(null)
  const abortDetailRef = useRef(null)
  const lastPickRef    = useRef(null)

  // ── Yazarken TMDB'den öneri getir ────────────────────────────────────────────
  // Yeni yazım, yüklenmekte olan ayrıntıdan vazgeçmektir; geç gelen yanıt
  // yazılanı silip pencere açmasın.
  const ayrintidanVazgec = useCallback(() => {
    abortDetailRef.current?.abort()
    abortDetailRef.current = null
    setDetailLoading(false)
  }, [])

  const handleQueryChange = useCallback((val) => {
    ayrintidanVazgec()
    setQuery(val)
    setSelectedItem(null)
    setDetailError(null)

    clearTimeout(debounceRef.current)
    abortSearchRef.current?.abort()

    setCorrectedFrom(null)

    if (!val.trim() || val.length < 2) {
      setSuggestions([])
      return
    }

    debounceRef.current = setTimeout(async () => {
      if (!API_KEY) {
        setSuggestions([])
        return
      }

      setSuggesting(true)
      const controller = new AbortController()
      abortSearchRef.current = controller

      try {
        const safeQuery = val.trim().slice(0, 200)
        const { items, correctedFrom } = await smartSearch(safeQuery, controller.signal)
        setSuggestions(items.slice(0, 8))
        setCorrectedFrom(correctedFrom)
      } catch (e) {
        if (e.name !== 'AbortError') { setSuggestions([]); setCorrectedFrom(null) }
      } finally {
        setSuggesting(false)
      }
    }, 300)
  }, [ayrintidanVazgec])

  // ── Öneri seçilince TMDB'den detay getir ─────────────────────────────────────
  const selectSuggestion = useCallback(async (suggestion) => {
    const title = suggestion.title
    lastPickRef.current = suggestion

    setQuery(title)
    setSuggestions([])
    setDetailLoading(true)
    setDetailError(null)
    setSelectedItem(null)

    abortDetailRef.current?.abort()

    if (!API_KEY) {
      setDetailError('TMDB API anahtarı eksik. .env dosyasına VITE_TMDB_KEY ekleyin.')
      setDetailLoading(false)
      return
    }

    const controller = new AbortController()
    abortDetailRef.current = controller

    try {
      const { id, mediaType } = suggestion
      if (!isValidTmdbRef(id, mediaType)) throw new Error('Geçersiz TMDB kimliği')
      // tr-TR: Türkçe özet + oyuncular + benzer yapımlar.
      // en-US: fragman ve yorumlar (TMDB'de tr-TR çoğunlukla boş döner).
      const [main, extra] = await Promise.all([
        fetch(
          `${TMDB_BASE}/${mediaType}/${id}?language=tr-TR&append_to_response=credits,recommendations&api_key=${API_KEY}`,
          { signal: controller.signal }
        ).then(r => { if (!r.ok) throw new Error(`TMDB ${r.status}`); return r.json() }),
        fetch(
          `${TMDB_BASE}/${mediaType}/${id}?language=en-US&append_to_response=videos,reviews&api_key=${API_KEY}`,
          { signal: controller.signal }
        ).then(r => (r.ok ? r.json() : {})).catch(() => ({})),
      ])
      if (controller.signal.aborted) return
      const merged = { ...main, videos: extra.videos || main.videos, reviews: extra.reviews || main.reviews }
      const kart = tmdbToCard(merged, mediaType)
      setSelectedItem({ ...kart, title: okunurBaslik(kart.title, extra.title || extra.name) })
    } catch (e) {
      if (e.name !== 'AbortError') {
        setDetailError(`"${title}" için bilgi yüklenemedi. Lütfen tekrar deneyin.`)
      }
    } finally {
      if (abortDetailRef.current === controller) setDetailLoading(false)
    }
  }, [])

  const retryDetail = useCallback(() => {
    if (lastPickRef.current) selectSuggestion(lastPickRef.current)
  }, [selectSuggestion])

  const clearSearch = useCallback(() => {
    ayrintidanVazgec()
    setQuery('')
    setSuggestions([])
    setSelectedItem(null)
    setDetailError(null)
    setCorrectedFrom(null)
    lastPickRef.current = null
  }, [ayrintidanVazgec])

  const clearSuggestions = useCallback(() => {
    clearTimeout(debounceRef.current)
    abortSearchRef.current?.abort()
    setSuggestions([])
  }, [])

  return {
    query,
    suggestions,
    suggesting,
    correctedFrom,
    selectedItem,
    detailLoading,
    detailError,
    handleQueryChange,
    selectSuggestion,
    retryDetail,
    clearSearch,
    clearSuggestions,
    noApiKey: !API_KEY,
  }
}
