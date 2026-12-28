// ── Gündem kaynağı: TMDB'nin haftalık trendi ─────────────────────────────────
// trending/all/week küreseldir; yerel yapım oraya istisnaen girer. Ülke
// seçiliyken o ülkenin dizileri ve filmleri discover'dan popülerlik sırasıyla
// alınıp birleştirilir.

import { discoverUrl } from './discover.js'
import { tmdbToTrendCard } from './cards.js'
import { appleYapimiMi } from './sorgu.js'
import { isValidTmdbRef } from './tmdb.js'
import { sirayla, tmdbJson } from './tmdbIstek.js'

const TMDB_BASE = 'https://api.themoviedb.org/3'

// Tur başına sayfa ve toplam tavan. Ülkede her sayfa iki istektir (dizi + film).
const DUNYA = { tur: 5, tavan: 15 }
const ULKE = { tur: 3, tavan: 7 }

function sayfaIstekleri(sayfa, ulke, apiKey) {
  if (!ulke) return [{ url: `${TMDB_BASE}/trending/all/week?language=tr-TR&page=${sayfa}&api_key=${apiKey}` }]
  return ['tv', 'movie'].map(medya => ({
    medya,
    url: discoverUrl(medya, { country: ulke, page: sayfa, apiKey, sort_by: 'popularity.desc' }),
  }))
}

// Her çağrı sıradaki sayfa turunu getirir; kartlar gerçek trend sırasını taşır.
export function trendYukleyici(ulke, apiKey) {
  const { tur, tavan } = ulke ? ULKE : DUNYA
  const gorulen = new Set()
  let sonrakiSayfa = 1
  let sonSayfa = tavan

  return {
    bittiMi: () => sonrakiSayfa > sonSayfa,
    async sonrakiTur(signal) {
      const sayfalar = []
      for (let s = sonrakiSayfa; s < sonrakiSayfa + tur && s <= sonSayfa; s++) sayfalar.push(s)
      const istekler = sayfalar.flatMap(s => sayfaIstekleri(s, ulke, apiKey))
      const sonuclar = await Promise.allSettled(istekler.map(i => tmdbJson(i.url, { signal })))
      if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError')

      const ham = []
      let enCokSayfa = 0
      sonuclar.forEach((sonuc, i) => {
        if (sonuc.status === 'rejected') {
          console.warn('Gündem sayfası alınamadı:', sonuc.reason?.message || sonuc.reason)
          return
        }
        enCokSayfa = Math.max(enCokSayfa, sonuc.value.total_pages || 1)
        for (const r of sonuc.value.results || []) {
          const kayit = istekler[i].medya ? { ...r, media_type: istekler[i].medya } : r
          const anahtar = `${kayit.media_type}:${kayit.id}`
          if ((kayit.media_type !== 'movie' && kayit.media_type !== 'tv') || gorulen.has(anahtar)) continue
          gorulen.add(anahtar)
          ham.push(kayit)
        }
      })
      if (sonuclar.every(s => s.status === 'rejected')) throw new Error('TMDB trend verisi alınamadı')

      sonSayfa = Math.min(tavan, enCokSayfa)
      sonrakiSayfa += tur
      if (ulke) ham.sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      const oncekiler = gorulen.size - ham.length
      return ham.map((r, i) => tmdbToTrendCard(r, oncekiler + i + 1))
    },
  }
}

// Kart kimliği yanıttan gelir ve URL yoluna girer; geçersizi hiç sorulmaz.
const sorulabilir = (kart) => isValidTmdbRef(kart._tmdbId, kart._mediaType)

// Yanıtların çoğu gelmediyse "uyan yapım yok" denemez.
export function cogunluguGeldiMi(gelen, sorulan) {
  if (gelen * 2 < sorulan) throw new Error('Platform bilgisi alınamadı')
}

export async function appleYapimlari(kartlar, apiKey, signal) {
  const uyan = new Set()
  const sorulan = kartlar.filter(sorulabilir)
  let gelen = 0
  await sirayla(sorulan, async (kart) => {
    const url = `${TMDB_BASE}/${kart._mediaType}/${kart._tmdbId}?language=en-US&api_key=${apiKey}`
    const kunye = await tmdbJson(url, { signal })
    gelen++
    if (appleYapimiMi(kunye)) uyan.add(kart)
  }, { signal })
  if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError')
  cogunluguGeldiMi(gelen, sorulan.length)
  return kartlar.filter(k => uyan.has(k))
}

// Film anahtar kelimeleri: yalnız his kuralı kelimeye bakıyorsa istenir.
const kelimeOnbellegi = new Map()

export const kelimeleriOku = (kart) => kelimeOnbellegi.get(kart._tmdbId) ?? null

export async function filmKelimeleriniGetir(kartlar, apiKey, signal) {
  const eksik = kartlar.filter(k => k._mediaType === 'movie' && sorulabilir(k) && !kelimeOnbellegi.has(k._tmdbId))
  await sirayla(eksik, async (kart) => {
    const json = await tmdbJson(`${TMDB_BASE}/movie/${kart._tmdbId}/keywords?api_key=${apiKey}`, { signal })
    kelimeOnbellegi.set(kart._tmdbId, (json.keywords || []).map(k => k.id))
  }, { signal })
}
