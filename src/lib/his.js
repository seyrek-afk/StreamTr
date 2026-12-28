// ── His → TMDB kuralı ────────────────────────────────────────────────────────
// Kurallar ölçülerek seçildi (27.12.2026, TR'de abonelikle izlenenler).
//   ve     : hepsi gerekli türler      veya  : en az biri gerekli türler
//   haric  : bulunmaması gereken türler
//   kelime : en az biri gerekli anahtar kelimeler   haricKelime: bulunmaması gerekenler
//   enGec  : bu tarihten sonra çıkmamış olmalı
//
// düşündür/büyüle filmlerinde süper kahramanlar aksiyon türüyle (28) değil
// anahtar kelimeyle elenir. 28'i elemek düşündürü 66'dan 32'ye, büyüleyi
// 155'ten 64'e indiriyor ve Matrix, Başlangıç, Yüzüklerin Efendisi'ni de
// götürüyordu; kelimeyle 61 ve 119 kalıyor, Yenilmezler ve Deadpool gidiyor.

const SUPER_KAHRAMAN = [9715, 9717] // superhero, based on comic

export const HIS_KURALLARI = {
  guldur: {
    movie: { ve: [35], haric: [18, 27, 53, 80, 10752] },
    tv:    { ve: [35], haric: [18, 80, 9648] },
  },
  isit: {
    movie: { ve: [35, 18], haric: [27, 53, 80, 28, 10752, 9648] },
    tv:    { ve: [35, 18], haric: [80, 9648, 10765, 10759] },
  },
  aglat: {
    movie: { ve: [18, 10749], haric: [35, 27, 28, 53, 80] },
    tv:    { ve: [18], haric: [35, 80, 10759, 10765, 9648, 10768] },
  },
  eski: {
    movie: { enGec: '1999-12-31' },
    tv:    { enGec: '2004-12-31' },
  },
  dusundur: {
    movie: {
      veya: [878, 9648, 18], haric: [27, 35, 10751], haricKelime: SUPER_KAHRAMAN,
      // felsefe, varoluşçuluk, distopya, yapay zekâ, zaman döngüsü/yolculuğu, bellek, kimlik…
      kelime: [490, 181324, 4565, 310, 10854, 4379, 10937, 1284, 362567, 9887],
    },
    tv: { ve: [10765, 18], haric: [35, 10759] },
  },
  buyule: {
    movie: { veya: [14, 12], haric: [27, 53, 80, 18], haricKelime: SUPER_KAHRAMAN },
    tv:    { ve: [10765], haric: [80, 35] },
  },
  sars: {
    movie: { veya: [10752, 36], haric: [35, 10751, 12] },
    tv:    { veya: [10768, 99], haric: [35] },
  },
  ger: {
    movie: { veya: [53, 27], haric: [35, 10751, 10749] },
    tv:    { veya: [80, 9648], haric: [35, 10751] },
  },
}

const BOS_KURAL = {}

export function hisKurali(his, medya) {
  return HIS_KURALLARI[his]?.[medya] ?? BOS_KURAL
}

// Hissi bir türle birleştirir; sonuç sorgu DALLARIDIR (boş dizi: birleşim imkânsız).
//
// TMDB `with_genres` içinde virgül ile dikey çizgiyi birlikte desteklemiyor ve
// hata da vermiyor: "53|27,80" yalnız "53,80" gibi çalışıyor (ölçüldü: 86,
// doğrusu 89). Bu yüzden "veya" ayrı dallara bölünür. Her dal öncekilerin
// türünü hariç tutar; dallar kesişmez, sayılar doğrudan toplanır.
export function turDallari(kural, turId = null) {
  const haric = kural.haric ?? []
  const ve = kural.ve ?? []
  const veya = kural.veya ?? []
  if (turId === null) return [{ ve, veya, haric }]
  if (haric.includes(turId)) return []
  if (veya.length === 0) return [{ ve: [...new Set([...ve, turId])], veya: [], haric }]
  if (veya.includes(turId)) return [{ ve: [turId], veya: [], haric }]
  return veya.map((v, i) => ({ ve: [turId, v], veya: [], haric: [...haric, ...veya.slice(0, i)] }))
}

export function kelimeGerekirMi(his, medya) {
  const kural = hisKurali(his, medya)
  return Boolean(kural.kelime || kural.haricKelime)
}

// Aynı kuralın yerel uygulaması: gündem ucu (trending) parametre almaz.
// kelimeler: yapımın anahtar kelime id'leri; bilinmiyorsa null. Bilinmeyen
// kelime "gerekli" koşulu sağlamaz, "hariç" koşulunu da çiğnemez.
export function hisUyar(kart, his, kelimeler = null) {
  if (!his) return true
  const kural = hisKurali(his, kart._mediaType)
  const turler = kart._genreIds ?? []
  if (kural.ve?.some(t => !turler.includes(t))) return false
  if (kural.veya && !kural.veya.some(t => turler.includes(t))) return false
  if (kural.haric?.some(t => turler.includes(t))) return false
  if (kural.enGec && !(kart._releaseDate && kart._releaseDate <= kural.enGec)) return false
  if (kural.kelime && !kural.kelime.some(k => kelimeler?.includes(k))) return false
  return !kural.haricKelime?.some(k => kelimeler?.includes(k))
}
