// ── Cümle → TMDB sorgusu ─────────────────────────────────────────────────────
// Bir cümle bir ya da daha çok KAYNAK üretir (kaynak = tek discover sorgusu):
// "dizi ya da film" iki medya türüdür, his + tür birleşimi dallara bölünebilir
// (bkz. his.js turDallari). Kaynaklar kesişmez; toplam sayıları toplanır.

import { discoverUrl, VOTE_MIN } from './discover.js'
import { genreIdsFor } from './genres.js'
import { hisKurali, hisUyar, turDallari } from './his.js'
import { ANIMATION_GENRE_ID } from './listLogic.js'
import { PROVIDER_MAP } from './tmdb.js'

const COCUK_DIZISI = 10762

// Dünya kataloğunun tabanı. Ülke havuzları çok daha az oy alır, orada VOTE_MIN geçerli.
export const TABAN = {
  movie: { oy: 400, puan: 7.0 },
  tv:    { oy: 150, puan: 7.4 },
}

// Kataloğu yerli olan servisler dünya tabanını hiç geçemiyor (ölçüldü: Exxen 0,
// tabii 0, puhutv 3 dizi); ülke seçilmiş gibi düşük eşikle sorgulanırlar.
const YERLI_KATALOG = new Set(['Exxen', 'tabii', 'puhutv'])

const TARIH_ALANI = { movie: 'primary_release_date', tv: 'first_air_date' }

// TMDB, TR'de Apple TV+ için ayrı sağlayıcı tutmuyor: 350 boş, 2 numara kiralama
// mağazası ("abonelik" süzgeci onun kiralıklarını da geçiriyor). Apple TV+
// kataloğu zaten kendi yapımlarıdır; ağ ve stüdyo kimliğiyle sorgulanır.
const APPLE = { tv: { with_networks: 2552 }, movie: { with_companies: 194232 } }

// Sağlayıcı verisinden anlaşılamayan platform: gündemde yapımın künyesine bakılır.
export const kunyedenAnlasilir = (platform) => platform === 'Apple TV+'

export const appleYapimiMi = (kunye) =>
  (kunye.networks ?? []).some(n => n.id === APPLE.tv.with_networks) ||
  (kunye.production_companies ?? []).some(c => c.id === APPLE.movie.with_companies)

function platformParametreleri(platform, medya) {
  if (platform === 'Apple TV+') return APPLE[medya]
  const idler = Object.keys(PROVIDER_MAP).filter(id => PROVIDER_MAP[id] === platform)
  return {
    watch_region: 'TR',
    // puhutv reklamlı yayındır; yalnız "flatrate" 116 dizisini 9'a indiriyor.
    with_watch_monetization_types: platform === 'puhutv' ? 'flatrate|free|ads' : 'flatrate',
    with_watch_providers: idler.join('|'),
  }
}

export function yilAraligi(yil, simdi = new Date()) {
  if (yil === 'son')  return { enErken: `${simdi.getFullYear() - 5}-01-01`, enGec: null }
  if (yil === '2010') return { enErken: '2010-01-01', enGec: '2020-12-31' }
  if (yil === '1990') return { enErken: '1990-01-01', enGec: '2009-12-31' }
  if (yil === 'eski') return { enErken: null, enGec: '1989-12-31' }
  return { enErken: null, enGec: null }
}

const SIRALAMA = {
  puan: () => 'vote_average.desc',
  yeni: (medya) => `${TARIH_ALANI[medya]}.desc`,
}

const medyalar = (ne) => (ne === 'ikisi' ? ['tv', 'movie'] : [ne === 'film' ? 'movie' : 'tv'])

// "türü animasyon olsun" açık niyettir, gizleme tercihini ezer.
const animasyonGizli = (cumle, animasyon) => !animasyon && cumle.tur !== 'animasyon'

export function kaynaklar(cumle, { animasyon = false, simdi = new Date() } = {}) {
  const { his, platform, ulke, yil, tur, sirala } = cumle
  const dusukEsik = Boolean(ulke) || YERLI_KATALOG.has(platform)
  const sonuc = []

  for (const medya of medyalar(cumle.ne)) {
    const turIdleri = tur ? genreIdsFor([tur], medya) : []
    if (tur && turIdleri.length === 0) continue // TMDB'de "korku dizisi" türü yok

    const kural = hisKurali(his, medya)
    const aralik = yilAraligi(yil, simdi)
    const enGec = [aralik.enGec, kural.enGec].filter(Boolean).sort()[0] ?? null
    if (enGec && aralik.enErken && aralik.enErken > enGec) continue

    const temelHaric = [
      ...(animasyonGizli(cumle, animasyon) ? [ANIMATION_GENRE_ID] : []),
      ...(medya === 'tv' ? [COCUK_DIZISI] : []),
    ]
    const platformsuz = ulke ? {} : { watch_region: 'TR', with_watch_monetization_types: 'flatrate' }

    turDallari(kural, turIdleri[0] ?? null).forEach((dal, dalNo) => {
      const birlikte = dal.veya.length ? dal.veya.join('|') : dal.ve.join(',')
      sonuc.push({
        medya,
        ulke,
        dusukEsik,
        // Ülke ve sıralama dışındaki her koşul havuzu belirler; "ikisi" ile "dizi"
        // aynı dizi havuzunu paylaşır, bilinen sayfa sayısı da ortaktır.
        anahtar: [medya, his, platform, ulke, yil, tur, animasyon ? 1 : 0, dalNo].map(v => v ?? '-').join('|'),
        varsayilan: !his && !platform && !ulke && !yil && !tur,
        parametreler: {
          ...(platform ? platformParametreleri(platform, medya) : platformsuz),
          with_genres: birlikte,
          without_genres: [...temelHaric, ...dal.haric].join(','),
          with_keywords: kural.kelime?.join('|'),
          without_keywords: kural.haricKelime?.join(','),
          [`${TARIH_ALANI[medya]}.gte`]: aralik.enErken,
          [`${TARIH_ALANI[medya]}.lte`]: enGec,
          'vote_count.gte': dusukEsik ? VOTE_MIN : TABAN[medya].oy,
          'vote_average.gte': dusukEsik ? null : TABAN[medya].puan,
          sort_by: SIRALAMA[sirala]?.(medya) ?? (dusukEsik ? 'vote_average.desc' : 'vote_count.desc'),
        },
      })
    })
  }
  return sonuc
}

export function kaynakUrl(kaynak, sayfa, apiKey) {
  return discoverUrl(kaynak.medya, { country: kaynak.ulke, page: sayfa, apiKey, ...kaynak.parametreler })
}

// Koşulların yerel karşılığı (gündem). Ülke burada yok: yükleyici zaten o ülkeyi ister.
export function yerelUyar(kart, cumle, { animasyon = false, kelimeler = null, simdi = new Date() } = {}) {
  const turler = kart._genreIds ?? []
  if (!medyalar(cumle.ne).includes(kart._mediaType)) return false
  if (animasyonGizli(cumle, animasyon) && turler.includes(ANIMATION_GENRE_ID)) return false
  if (turler.includes(COCUK_DIZISI)) return false
  if (cumle.tur && !genreIdsFor([cumle.tur], kart._mediaType).some(t => turler.includes(t))) return false
  if (cumle.platform && !(kart.platforms ?? []).includes(cumle.platform)) return false
  if (cumle.yil) {
    const { enErken, enGec } = yilAraligi(cumle.yil, simdi)
    const tarih = kart._releaseDate
    if (!tarih || (enErken && tarih < enErken) || (enGec && tarih > enGec)) return false
  }
  return hisUyar(kart, cumle.his, kelimeler)
}
