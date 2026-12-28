// ── Cümle: seçimlerin tek kaynağı ────────────────────────────────────────────
// "Bu akşam bir dizi istiyorum, beni gersin, Netflix'te olsun."
// Her yuva TAM bir yan cümledir ve bu tablolardan okunur; ek üretilmez
// ("Mısır'dan" / "Hindistan'dan" ayrımını kural değil tablo bilir).
//
// Cümle nesnesi: { ne, his, platform, ulke, yil, tur, gundem, sirala }

import { GENRES, GENRE_KEYS, genresUnsupportedFor } from './genres.js'

export const NE_ANAHTARI = 'streamtr-ne'

export const CUMLE_BASI = 'Bu akşam'
export const CUMLE_FIILI = 'istiyorum'
export const BIR_KOSUL_DAHA = 'bir koşul daha'

const NELER = [
  { deger: 'dizi',  metin: 'bir dizi' },
  { deger: 'film',  metin: 'bir film' },
  { deger: 'ikisi', metin: 'dizi ya da film' },
]

const HISSIZ_METIN = 'ne hissettirirse hissettirsin'
const HIS_SECENEKLERI = [
  { deger: 'guldur',   metin: 'beni güldürsün' },
  { deger: 'isit',     metin: 'içimi ısıtsın' },
  { deger: 'aglat',    metin: 'beni ağlatsın' },
  { deger: 'eski',     metin: 'beni eskiye götürsün' },
  { deger: 'dusundur', metin: 'beni düşündürsün' },
  { deger: 'buyule',   metin: 'beni büyülesin' },
  { deger: 'sars',     metin: 'beni sarssın' },
  { deger: 'ger',      metin: 'beni gersin' },
]

// `deger`, ALL_PLATFORMS id'sidir.
const PLATFORM_SECENEKLERI = [
  { deger: 'Netflix',      metin: "Netflix'te olsun" },
  { deger: 'Amazon Prime', metin: "Prime Video'da olsun" },
  { deger: 'Disney+',      metin: "Disney+'ta olsun" },
  { deger: 'Apple TV+',    metin: "Apple TV+'ta olsun" },
  { deger: 'HBO Max',      metin: "Max'te olsun" },
  { deger: 'Mubi',         metin: "Mubi'de olsun" },
  { deger: 'TOD',          metin: "TOD'da olsun" },
  { deger: 'TV+',          metin: "Turkcell TV+'ta olsun" },
  { deger: 'Exxen',        metin: "Exxen'de olsun" },
  { deger: 'tabii',        metin: "tabii'de olsun" },
  { deger: 'puhutv',       metin: "puhutv'de olsun" },
]

const ULKE_SECENEKLERI = [
  { deger: 'TR', metin: 'yerli olsun' },
  { deger: 'DE', metin: "Almanya'dan olsun" },
  { deger: 'US', metin: "ABD'den olsun" },
  { deger: 'AR', metin: "Arjantin'den olsun" },
  { deger: 'AU', metin: "Avustralya'dan olsun" },
  { deger: 'BE', metin: "Belçika'dan olsun" },
  { deger: 'BR', metin: "Brezilya'dan olsun" },
  { deger: 'CZ', metin: "Çekya'dan olsun" },
  { deger: 'CN', metin: "Çin'den olsun" },
  { deger: 'DK', metin: "Danimarka'dan olsun" },
  { deger: 'ID', metin: "Endonezya'dan olsun" },
  { deger: 'FR', metin: "Fransa'dan olsun" },
  { deger: 'KR', metin: "Kore'den olsun" },
  { deger: 'IN', metin: "Hindistan'dan olsun" },
  { deger: 'NL', metin: "Hollanda'dan olsun" },
  { deger: 'HK', metin: "Hong Kong'dan olsun" },
  { deger: 'GB', metin: "İngiltere'den olsun" },
  { deger: 'IR', metin: "İran'dan olsun" },
  { deger: 'IE', metin: "İrlanda'dan olsun" },
  { deger: 'ES', metin: "İspanya'dan olsun" },
  { deger: 'SE', metin: "İsveç'ten olsun" },
  { deger: 'IT', metin: "İtalya'dan olsun" },
  { deger: 'CA', metin: "Kanada'dan olsun" },
  { deger: 'MX', metin: "Meksika'dan olsun" },
  { deger: 'EG', metin: "Mısır'dan olsun" },
  { deger: 'NO', metin: "Norveç'ten olsun" },
  { deger: 'PL', metin: "Polonya'dan olsun" },
  { deger: 'RU', metin: "Rusya'dan olsun" },
  { deger: 'TW', metin: "Tayvan'dan olsun" },
  { deger: 'TH', metin: "Tayland'dan olsun" },
  { deger: 'JP', metin: "Japonya'dan olsun" },
]

const YIL_SECENEKLERI = [
  { deger: 'son',  metin: 'son yıllardan olsun' },
  { deger: '2010', metin: "2010'lardan olsun" },
  { deger: '1990', metin: "90'lar ya da 2000'lerden olsun" },
  { deger: 'eski', metin: "90'lardan önce olsun" },
]

const TUR_SECENEKLERI = GENRE_KEYS.map(k => ({ deger: k, metin: `türü ${GENRES[k].label} olsun` }))

const GUNDEM_SECENEKLERI = [{ deger: true, metin: 'bu hafta konuşulsun' }]

export const FARK_ETMEZ = 'fark etmez'

export const SIRALAMALAR = [
  { deger: 'program', metin: 'Günün programı' },
  { deger: 'puan',    metin: 'En yüksek puan' },
  { deger: 'yeni',    metin: 'En yeni' },
]

// `ad`: "bir koşul daha" tepsisindeki grup adı. `uzun`: ikinci adımda açılır.
export const YUVALAR = {
  ne:       { ad: 'Dizi mi, film mi', secenekler: NELER },
  his:      { ad: 'His',      secenekler: HIS_SECENEKLERI },
  platform: { ad: 'Platform', secenekler: PLATFORM_SECENEKLERI },
  ulke:     { ad: 'Ülke',     secenekler: ULKE_SECENEKLERI, uzun: true },
  yil:      { ad: 'Yıl',      secenekler: YIL_SECENEKLERI },
  tur:      { ad: 'Tür',      secenekler: TUR_SECENEKLERI, uzun: true },
  gundem:   { ad: 'Gündem',   secenekler: GUNDEM_SECENEKLERI },
}

// `ne` koşul değildir: her cümlede bir değeri vardır, "fark etmez" ile kalkmaz.
export const KOSUL_YUVALARI = ['his', 'platform', 'ulke', 'yil', 'tur', 'gundem']

export const VARSAYILAN_CUMLE = Object.freeze({
  ne: 'dizi', his: null, platform: null, ulke: null, yil: null, tur: null, gundem: false, sirala: 'program',
})

const bosDeger = (yuva) => VARSAYILAN_CUMLE[yuva]

// `ne`ye göre sunulabilecek seçenekler: TMDB'de dizi karşılığı olmayan türler
// (korku, gerilim…) dizi cümlesinde önerilmez.
export function secenekler(yuva, cumle = VARSAYILAN_CUMLE) {
  const hepsi = YUVALAR[yuva]?.secenekler ?? []
  if (yuva !== 'tur' || cumle.ne !== 'dizi') return hepsi
  return hepsi.filter(s => !genresUnsupportedFor([s.deger], 'tv'))
}

export function yuvaMetni(yuva, deger) {
  const bulunan = YUVALAR[yuva]?.secenekler.find(s => s.deger === deger)
  if (bulunan) return bulunan.metin
  return yuva === 'his' ? HISSIZ_METIN : ''
}

export const kosulVarMi = (cumle, yuva) => cumle[yuva] !== bosDeger(yuva)

export function etkinKosullar(cumle) {
  return KOSUL_YUVALARI
    .filter(yuva => kosulVarMi(cumle, yuva))
    .map(yuva => ({ yuva, deger: cumle[yuva], metin: yuvaMetni(yuva, cumle[yuva]) }))
}

export const kalanYuvalar = (cumle) => KOSUL_YUVALARI.filter(yuva => !kosulVarMi(cumle, yuva))

// yuva: KOSUL_YUVALARI'ndan biri ya da 'hepsi'. `ne` ve `sirala` korunur.
export function kosulCikar(cumle, yuva) {
  if (yuva === 'hepsi') return { ...VARSAYILAN_CUMLE, ne: cumle.ne, sirala: cumle.sirala }
  return KOSUL_YUVALARI.includes(yuva) ? { ...cumle, [yuva]: bosDeger(yuva) } : cumle
}

// Boş durum düğmesinin metni. `kacis`: useKesif'in { kosul, sayi, enAz? } alanı.
export function kacisMetni(cumle, kacis) {
  if (!kacis) return ''
  const sayi = `${kacis.enAz ? 'en az ' : ''}${kacis.sayi.toLocaleString('tr-TR')}`
  return kacis.kosul === 'hepsi'
    ? `Koşulların hepsini çıkar, ${sayi} yapım gelsin`
    : `"${yuvaMetni(kacis.kosul, cumle[kacis.kosul])}" koşulunu çıkar, ${sayi} yapım gelsin`
}

// Aynı programı paylaşan cümlelerin kimliği; sıralama programı değiştirmez.
export function cumleAnahtari(cumle, { animasyon = false } = {}) {
  return ['ne', ...KOSUL_YUVALARI].map(y => String(cumle[y] || '-')).join('|') + (animasyon ? '|a' : '')
}

export function neOku() {
  try {
    const kayit = localStorage.getItem(NE_ANAHTARI)
    return NELER.some(n => n.deger === kayit) ? kayit : VARSAYILAN_CUMLE.ne
  } catch {
    return VARSAYILAN_CUMLE.ne
  }
}

export function neYaz(ne) {
  try {
    localStorage.setItem(NE_ANAHTARI, ne)
  } catch (e) {
    console.warn('Dizi/film seçimi saklanamadı:', e?.message || e)
  }
}

// Açılış cümlesi: yalnız son seçilen `ne` hatırlanır, koşullar sıfırdan başlar.
export const ilkCumle = () => ({ ...VARSAYILAN_CUMLE, ne: neOku() })
