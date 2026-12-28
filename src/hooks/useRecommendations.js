import { useState, useEffect, useMemo, useRef } from 'react'
import { ALL_CONTENT } from '../data/mockData.js'
import { GENRE_MAP } from '../lib/cards.js'
import { favKey, kayitDizini } from '../lib/kayit.js'
import { isValidTmdbId, isValidTmdbRef } from '../lib/tmdb.js'
import { genreIdsFor } from '../lib/genres.js'
import {
  MAX_RESULTS, seedProfile, bannedGenres, discoveryGenres, rankRecommendations, titleKeys,
  devamlariSeyrelt, seriKoku,
} from '../lib/recommend.js'
import { isAnimation } from '../lib/listLogic.js'
import { sirayla, tmdbJson } from '../lib/tmdbIstek.js'
import { useLatinBaslik } from './useLatinBaslik.js'

const TMDB_BASE = 'https://api.themoviedb.org/3'
const API_KEY   = import.meta.env.VITE_TMDB_KEY

// Öneri hattının toplam süre sınırı: çözümleme → komşuluk → keşif aynı sinyali
// taşır. Aşılırsa eldeki kısmi sonuç, o da yoksa yerel yedek gösterilir.
export const REC_TIMEOUT_MS = 20_000

// Tohum çözümü ve tohum komşuları animasyon tercihinden bağımsızdır; kanca
// örneği boyunca saklanır ki aç/kapa yalnız keşif isteklerini yenilesin.
// Yalnız başarılı ve iptal edilmemiş yanıtlar yazılır.
export const REC_CACHE_LIMIT = 500

function cacheGet(cache, key) {
  return cache && cache.has(key) ? cache.get(key) : undefined
}

function cacheSet(cache, key, value, signal) {
  if (!cache || signal?.aborted) return
  if (cache.size >= REC_CACHE_LIMIT && !cache.has(key)) cache.delete(cache.keys().next().value)
  cache.set(key, value)
}

// TMDB ham sonucu → kart-uyumlu şekil (kartta çizilir, ayrıntısı açılır)
function tmdbToRecCard(r) {
  const isMovie = r.media_type === 'movie' || (r.media_type !== 'tv' && r.title !== undefined)
  const mediaType = isMovie ? 'movie' : 'tv'
  const voteAvg = r.vote_average || 0
  return {
    title:      r.title || r.name,
    originalTitle: isMovie ? r.original_title : r.original_name,
    year:       (r.release_date || r.first_air_date || '').slice(0, 4),
    type:       isMovie ? 'film' : 'dizi',
    genres:     (r.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean),
    imdbScore:  voteAvg ? Number(voteAvg.toFixed(1)) : null,
    posterPath: r.poster_path,
    backdropPath: r.backdrop_path || null,
    description: r.overview || '',
    // Diğer listelerle aynı kart şeması: ayrıntı bütün bölümleri açabilsin
    platforms:  [],
    cast:       [],
    reviews:    [],
    duration:   null,
    _tmdbId:    r.id,
    _mediaType: mediaType,
    _voteAvg:   voteAvg,
    // Kalite tabanı oy sayısına bakar (bkz. lib/recommend.js); yoksa taban uygulanmaz.
    _voteCount: typeof r.vote_count === 'number' ? r.vote_count : undefined,
  }
}

// ── Yerel fallback: favorilerin tür frekansına göre ALL_CONTENT'i puanla ───────
export function localRecommendations(favorites, excludeKeys = [], { hideAnimation = false, excludeTitles = [] } = {}) {
  const favKeys = new Set([...favorites.map(f => f.key), ...excludeKeys])
  const favTitles = new Set([...favorites.flatMap(titleKeys), ...excludeTitles])

  // Favorilerin tür ağırlıkları
  const genreWeight = {}
  favorites.forEach(f => {
    (f.genres || []).forEach(g => { genreWeight[g] = (genreWeight[g] || 0) + 1 })
  })
  if (Object.keys(genreWeight).length === 0) return []

  return ALL_CONTENT
    .filter(item => !favKeys.has(favKey(item)) && !titleKeys(item).some(b => favTitles.has(b)))
    .filter(item => !hideAnimation || !isAnimation(item))
    .map(item => {
      const score = (item.genres || []).reduce((s, g) => s + (genreWeight[g] || 0), 0)
      return { item, score }
    })
    .filter(x => x.score > 0)
    .sort((a, b) =>
      b.score - a.score || (b.item.imdbScore || 0) - (a.item.imdbScore || 0)
    )
    .slice(0, MAX_RESULTS)
    .map(x => x.item)
}

// ── TMDB tabanlı öneriler ─────────────────────────────────────────────────────
// Getirme burada, karar src/lib/recommend.js'te (kümeleme, profil, kalite,
// çeşitlilik — gerekçeleriyle birlikte orada).
// seeds : öneri ÜRETEN kayıtlar (Beğendim/Bayıldım). Her biri `_w` ağırlığı
//         taşır — Bayıldım daha güçlü bir sinyaldir.
// excludeKeys : sonuçtan ÇIKARILACAK kayıtlar. Tohum kümesinden farklıdır:
//         İzleyeceklerim öneri üretmez (henüz izlenmedi, beğeni sinyali değil)
//         ama zaten listede olduğu için öneri olarak da gösterilmemeli.
// excludeTitles : aynı kayıtların başlık+yıl anahtarları (lib/recommend titleKeys).
//         Mock veriden kaydedilen bir yapım başlıkla anahtarlanır (title:…);
//         TMDB'den aynı film gelince anahtar tutmaz ama başlık tutar
//         ("Dövüş Kulübü" ikinci kez önerilmesin).
async function tmdbRecommendations(seeds, signal, excludeKeys = [], excludeTitles = [], { hideAnimation = false, cache = null } = {}) {
  const favorites = seeds

  // 1) Her favori için tmdbId/mediaType belirle (yoksa search/multi ile çöz)
  const resolvedRaw = await Promise.all(
    favorites.map(async (f) => {
      // Saklanan favoriden gelen tmdbId/mediaType doğrudan TMDB URL'sine girer →
      // path-injection'ı önlemek için katı doğrula. Geçersizse search/multi ile çöz.
      const base = { w: f._w || 1, title: f.title, genres: f.genres || [] }
      if (isValidTmdbRef(f.tmdbId, f.mediaType)) return { ...base, id: f.tmdbId, mediaType: f.mediaType }
      const searchKey = `search:${(f.title || '').slice(0, 200)}`
      const cachedHit = cacheGet(cache, searchKey)
      if (cachedHit !== undefined) return cachedHit ? { ...base, ...cachedHit } : null
      try {
        const res = await fetch(
          `${TMDB_BASE}/search/multi?query=${encodeURIComponent((f.title || '').slice(0, 200))}` +
          `&language=tr-TR&page=1&include_adult=false&api_key=${API_KEY}`,
          { signal }
        )
        if (!res.ok) return null
        const json = await res.json()
        const hit = (json.results || []).find(r => r.media_type === 'movie' || r.media_type === 'tv')
        const resolvedRef = hit ? { id: hit.id, mediaType: hit.media_type } : null
        cacheSet(cache, searchKey, resolvedRef, signal)
        return resolvedRef ? { ...base, ...resolvedRef } : null
      } catch {
        return null
      }
    })
  )

  // Aynı yapım listede iki kez olabilir (mock kaydı + TMDB kaydı; "Breaking
  // Bad" iki kez). Çözümlenmiş kimlikte birleştir, güçlü ağırlık kalsın —
  // yoksa çift kayıt sessizce çift oy olur.
  const byId = new Map()
  for (const r of resolvedRaw.filter(s => s && isValidTmdbRef(s.id, s.mediaType))) {
    const k = `tmdb:${r.mediaType}:${r.id}`
    const prev = byId.get(k)
    if (!prev || r.w > prev.w) byId.set(k, { ...r, key: k })
  }
  const resolved = [...byId.values()]

  // 2) Her tohum için recommendations getir
  const cardsByKey = new Map()
  const seedsWithRecs = await Promise.all(
    resolved.map(async (s) => {
      try {
        const recsKey = `recs:${s.mediaType}:${s.id}`
        let results = cacheGet(cache, recsKey)
        if (results === undefined) {
          const res = await fetch(
            `${TMDB_BASE}/${s.mediaType}/${s.id}/recommendations?language=tr-TR&page=1&api_key=${API_KEY}`,
            { signal }
          )
          if (!res.ok) return { ...s, recKeys: [] }
          const json = await res.json()
          results = Array.isArray(json?.results) ? json.results : []
          cacheSet(cache, recsKey, results, signal)
        }
        const recKeys = []
        results.forEach(r => {
          const card = withKey(tmdbToRecCard(r))
          if (!cardsByKey.has(card.key)) cardsByKey.set(card.key, card)
          recKeys.push(card.key)
        })
        return { ...s, recKeys }
      } catch {
        /* tek favori başarısız olsa da diğerleri devam etsin */
        return { ...s, recKeys: [] }
      }
    })
  )

  // 3) Keşif: profildeki en güçlü türlerde, yüksek oylu ve yüksek puanlı
  //    yapımlar. Komşuluk grafiğinin göremediği iyi yapımları yakalar.
  const profile = seedProfile(seedsWithRecs)
  const discovered = await discoverByProfile(profile, signal, { hideAnimation })

  const sirali = rankRecommendations({
    hideAnimation,
    seeds: seedsWithRecs,
    cardsByKey,
    discovered,
    profile,
    excludeKeys: new Set([...favorites.map(f => f.key), ...resolved.map(r => r.key), ...excludeKeys]),
    excludeTitles: new Set([...favorites.flatMap(titleKeys), ...excludeTitles]),
  })
  const devamlar = await devamFilmleri(sirali, resolved, signal)
  return devamlariSeyrelt(sirali, card => devamlar.has(card.key))
}

// Beğenilen bir filmin serisinden olan öneriler. Yalnız sonuçtaki filmler ve
// onların serileri sorulur (en fazla 20 + seri sayısı istek, ortak önbellekte);
// yanıt alınamazsa başlık köküne bakılır.
async function devamFilmleri(cards, resolvedSeeds, signal) {
  const begenilen = resolvedSeeds.filter(s => s.mediaType === 'movie')
  const devamlar = new Set()
  if (!begenilen.length) return devamlar
  const idler = new Set(begenilen.map(s => Number(s.id)))
  const kokler = new Set(begenilen.map(s => seriKoku(s.title)).filter(Boolean))
  await sirayla(cards.filter(c => c._mediaType === 'movie' && isValidTmdbId(c._tmdbId)), async (card) => {
    try {
      const film = await tmdbJson(`${TMDB_BASE}/movie/${card._tmdbId}?language=tr-TR&api_key=${API_KEY}`, { signal })
      const seriId = film?.belongs_to_collection?.id
      if (!isValidTmdbId(seriId)) return
      const seri = await tmdbJson(`${TMDB_BASE}/collection/${seriId}?language=tr-TR&api_key=${API_KEY}`, { signal })
      if ((seri?.parts || []).some(p => idler.has(p.id))) devamlar.add(card.key)
    } catch (e) {
      if (e?.name !== 'AbortError') console.warn('Seri bilgisi alınamadı, başlığa bakılıyor:', e?.message || e)
      if (kokler.has(seriKoku(card.title))) devamlar.add(card.key)
    }
  }, { signal })
  return devamlar
}

function withKey(card) {
  return { ...card, key: favKey(card) }
}

// Keşif eşikleri: komşuluk sinyali olmadığı için tek güvence kalitedir.
const DISCOVER_FLOOR = {
  movie: { votes: 2000, avg: 7.4 },
  tv:    { votes: 400,  avg: 7.6 },
}

async function discoverByProfile(profile, signal, { hideAnimation = false } = {}) {
  const top = discoveryGenres(profile, { hideAnimation })
  if (!top.length) return []
  const without = [...bannedGenres(profile, { hideAnimation })]
  const calls = []
  for (const mediaType of ['movie', 'tv']) {
    const withoutIds = genreIdsFor(without, mediaType)
      .concat(without.includes('cocuk') && mediaType === 'tv' ? [10762] : [])
    for (const g of top) {
      const ids = genreIdsFor([g], mediaType)
      if (!ids.length) continue // korku/gerilim gibi türlerin dizi karşılığı yok
      const f = DISCOVER_FLOOR[mediaType]
      calls.push(
        fetch(
          `${TMDB_BASE}/discover/${mediaType}?with_genres=${ids.join('|')}` +
          (withoutIds.length ? `&without_genres=${withoutIds.join(',')}` : '') +
          `&vote_count.gte=${f.votes}&vote_average.gte=${f.avg}` +
          `&sort_by=popularity.desc&language=tr-TR&page=1&include_adult=false&api_key=${API_KEY}`,
          { signal }
        )
          .then(res => (res && res.ok ? res.json() : null))
          .then(json => (json?.results || []).map(r => withKey(tmdbToRecCard({ ...r, media_type: mediaType }))))
          .catch(() => [])
      )
    }
  }
  return (await Promise.all(calls)).flat()
}

export function useRecommendations(seedRecords, excludeKeys = [], excludeTitles = [], { hideAnimation = false } = {}) {
  // Çift kaydedilmiş yapım tek oy kullanır; ikisinden güçlü ağırlık geçerlidir.
  const favorites = kayitDizini(seedRecords).gruplar
    .map(grup => grup.reduce((a, b) => ((b._w || 1) > (a._w || 1) ? b : a)))

  const [recommendations, setRecommendations] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const cacheRef = useRef(null)
  if (cacheRef.current === null) cacheRef.current = new Map()

  // Yalnızca tohum kümesi (kayıt + ağırlık) veya hariç tutulanlar değişince
  // yeniden hesapla. Ağırlık imzaya dahil: Beğendim'i Bayıldım'a yükseltmek
  // öneri kümesini gerçekten değiştirmeli.
  const favSignature = favorites.map(f => `${f.key}:${f._w || 1}`).join('|') +
    '#' + [...excludeKeys].join('|') +
    '#anim' + (hideAnimation ? 0 : 1)

  useEffect(() => {
    if (!favorites.length) {
      setRecommendations([])
      setError(null)
      setLoading(false)
      return
    }

    // API anahtarı yoksa doğrudan yerel öneriler
    if (!API_KEY) {
      setRecommendations(localRecommendations(favorites, excludeKeys, { hideAnimation, excludeTitles }))
      setLoading(false)
      setError(null)
      return
    }

    const controller = new AbortController()
    let cancelled = false
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; controller.abort() }, REC_TIMEOUT_MS)

    setLoading(true)
    setError(null)

    tmdbRecommendations(favorites, controller.signal, excludeKeys, excludeTitles, { hideAnimation, cache: cacheRef.current })
      .then(recs => {
        if (cancelled) return
        if (timedOut) setError('Öneriler yüklenemedi.')
        // TMDB hiç sonuç vermezse yerel fallback
        setRecommendations(recs.length ? recs : localRecommendations(favorites, excludeKeys, { hideAnimation, excludeTitles }))
      })
      .catch(e => {
        if (cancelled || (e.name === 'AbortError' && !timedOut)) return
        setError('Öneriler yüklenemedi.')
        setRecommendations(localRecommendations(favorites, excludeKeys, { hideAnimation, excludeTitles }))
      })
      .finally(() => {
        clearTimeout(timer)
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true; clearTimeout(timer); controller.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favSignature])

  // Listeye eklenen ya da "bana göre değil" denen öneri, yeni liste gelene dek
  // ekranda kalmasın.
  const gorunen = useMemo(() => {
    const disarida = new Set(excludeKeys)
    const basliklar = new Set(excludeTitles)
    return disarida.size
      ? recommendations.filter(r => !disarida.has(favKey(r)) && !titleKeys(r).some(b => basliklar.has(b)))
      : recommendations
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recommendations, favSignature])

  return { recommendations: useLatinBaslik(gorunen), loading, error }
}
