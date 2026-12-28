// ── TMDB ham sonuç → kart şeması ─────────────────────────────────────────────
// Bu eşleyiciler keşif, gündem, raflar, öneriler ve AI araması tarafından
// ORTAK kullanılır. Kart şeması tek yerde tanımlı olmalı: kart ve ayrıntının
// bölümleri (oyuncular, yorumlar, platformlar) aynı alanlara dayanır,
// iki ayrı kopya zamanla birbirinden kayar.

import { weightedScore } from './discover.js'

// ── Tür ID → Türkçe ──────────────────────────────────────────────────────────
export const GENRE_MAP = {
  28: 'Aksiyon',  12: 'Macera',    16: 'Animasyon', 35: 'Komedi',      80: 'Suç',
  99: 'Belgesel', 18: 'Dram',      10751: 'Aile',   14: 'Fantezi',     36: 'Tarih',
  27: 'Korku',    10402: 'Müzik',  9648: 'Gizem',   10749: 'Romantik', 878: 'Bilim Kurgu',
  53: 'Gerilim',  10752: 'Savaş',  37: 'Western',
  10759: 'Aksiyon & Macera', 10762: 'Çocuk',   10763: 'Haber',
  10764: 'Gerçeklik',        10765: 'Bilim Kurgu & Fantezi',
  10766: 'Pembe Dizi',       10767: 'Talk Show', 10768: 'Savaş & Politika',
}

// Platform rozetinin mürekkebi — markanın renginin parlaklığına göre siyah ya
// da beyaz. Hepsine beyaz vermek Prime'ın siyanında (#00A8E0) 2.7:1'e düşüyordu;
// logotip olsa da okunmuyordu. WCAG'ın göreli parlaklık formülü, eşik 0.42
// (bu eşikte her iki yön de ≥4.5:1 kalıyor).
export function badgeInk(hex) {
  const h = String(hex || '').replace('#', '')
  if (h.length !== 6) return '#ffffff'
  const lin = [0, 2, 4].map(i => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
  return L > 0.18 ? '#101014' : '#ffffff'
}

// ── Sayı formatla ────────────────────────────────────────────────────────────
export function fmtCount(n) {
  if (!n) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}k`
  return String(n)
}

// Türkçe ondalık: 8,5. Puanı olmayan yapımda boş döner.
export function puanMetni(puan) {
  const sayi = Number(puan)
  if (!sayi) return ''
  return sayi.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

// ── Neden trend? → otomatik oluştur ──────────────────────────────────────────
export function buildTrendReason(item, rank, isMovie, now = Date.now()) {
  const dateStr = isMovie ? item.release_date : item.first_air_date
  const parts   = []

  if (dateStr) {
    const days = (now - new Date(dateStr)) / 86_400_000
    if (days < 7)        parts.push('Bu hafta yayınlandı')
    else if (days < 30)  parts.push('Bu ay çıktı')
    else if (days < 90)  parts.push('Son 3 ayın gözde yapımı')
  }

  if      (rank <= 3)  parts.push('TMDB haftalık trendin zirvesi')
  else if (rank <= 10) parts.push('Bu haftanın top 10 yapımı')
  else if (rank <= 25) parts.push('Bu hafta yoğun ilgi gören yapım')

  if (item.vote_count  > 5_000) parts.push(`${fmtCount(item.vote_count)} oy topladı`)
  if (item.popularity  > 1_000) parts.push("TMDB'de en çok bakılanlardan")

  return parts.slice(0, 3).join(', ') || `TMDB haftalık trendinde ${rank}. sırada`
}

// Süzgeç ve seçim yuvarlanmamış puana, ham tür id'sine ve tam tarihe bakar;
// kartın görünen alanları (imdbScore, genres, year) bunları taşımaz.
const hamAlanlar = (item, tarih) => ({
  _voteAvg:     item.vote_average || 0,
  _voteCount:   item.vote_count || 0,
  _genreIds:    item.genre_ids || [],
  _releaseDate: tarih || null,
})

// ── TMDB trend öğesi → kart ──────────────────────────────────────────────────
export function tmdbToTrendCard(item, rank) {
  const isMovie = item.media_type === 'movie'

  const dateStr   = isMovie ? item.release_date : item.first_air_date

  return {
    title:         isMovie ? item.title : item.name,
    originalTitle: isMovie ? item.original_title : item.original_name,
    type:          isMovie ? 'film' : 'dizi',
    year:          dateStr?.slice(0, 4),
    imdbScore:     item.vote_average ? Number(item.vote_average.toFixed(1)) : null,
    genres:        (item.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean),
    platforms:     [],
    posterPath:    item.poster_path,
    backdropPath:  item.backdrop_path || null,
    description:   item.overview || '',
    cast:          [],
    reviews:       [],
    duration:      null,

    trendRank:     rank,
    trendReason:   buildTrendReason(item, rank, isMovie),
    releaseDate:   dateStr,
    _tmdbId:       item.id,
    _mediaType:    item.media_type,
    ...hamAlanlar(item, dateStr),
    _weightedScore: weightedScore(item.vote_average, item.vote_count, item.media_type),
  }
}

// ── TMDB liste/discover öğesi → kart ─────────────────────────────────────────
// country: ülke kodu (ör. 'TR', 'KR') — verilirse kartta köken etiketi gösterilir.
// poolC:   havuz ortalaması; ağırlıklı puanı besler. Ülke havuzları birbirinden
//          farklı olduğu için (TR dizi 7.61 / film 6.25) çağıran taraf yüklenen
//          kümenin gerçek ortalamasını geçer, yoksa yedek sabit kullanılır.
export function tmdbToListCard(item, mediaType, country = null, poolC = null) {
  const isMovie = mediaType === 'movie'
  const voteAvg = item.vote_average || 0
  const dateStr = isMovie ? item.release_date : item.first_air_date
  return {
    title:         isMovie ? item.title : item.name,
    originalTitle: isMovie ? item.original_title : item.original_name,
    type:          isMovie ? 'film' : 'dizi',
    year:          dateStr?.slice(0, 4),
    imdbScore:     voteAvg ? Number(voteAvg.toFixed(1)) : null,
    genres:        (item.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean),
    platforms:     [],
    posterPath:    item.poster_path,
    backdropPath:  item.backdrop_path || null,
    description:   item.overview || '',
    cast:          [],
    reviews:       [],
    duration:      null,
    _tmdbId:        item.id,
    _mediaType:     mediaType,
    ...hamAlanlar(item, dateStr),
    _weightedScore: weightedScore(voteAvg, item.vote_count, mediaType, poolC),
    originCountry:  country || null,
  }
}
