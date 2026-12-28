// ── Günün programı: hangi sayfalar, hangi 10 yapım ───────────────────────────
// Saf modül: ağ, depo ve saat yok; hepsi parametreyle gelir. Aynı gün ve aynı
// girdiyle hep aynı sonucu verir.
//
// gunNo ve sayfa seçimi src/erken.js'te KOPYALANMIŞTIR (o betik modül import
// edemez). Buradaki değişiklik orayı da ister; eşitlik testle zorlanır.

import { favKey } from './kayit.js'
import { genreAffinity, genreKeysOf, qualityScore, seriKoku } from './recommend.js'

export const GUN_DONUMU_SAATI = 5
export const PROGRAM_BOYU = 10
export const DILIM_SAYISI = 5
export const EN_UZUN_DINLENME = 14

// Bilinen sayfa sayısı yokken varsayılan cümlenin havuzu (ölçüm 27.12.2026).
export const OLCULEN_SAYFA = { tv: 39, movie: 54 }

// ── Gün ───────────────────────────────────────────────────────────────────────
// Yerel takvim günü; 05.00'ten önce hâlâ dünkü program. Numara UTC gün sayısıdır
// ki 23 ve 25 saatlik (yaz/kış saati) günlerde atlamasın.
const GUN_MS = 86_400_000

export function gunNo(simdi = new Date()) {
  const gun = Date.UTC(simdi.getFullYear(), simdi.getMonth(), simdi.getDate()) / GUN_MS
  return simdi.getHours() < GUN_DONUMU_SAATI ? gun - 1 : gun
}

export function gunBasligi(gun) {
  const tarih = new Date(gun * GUN_MS)
    .toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' })
  return `${tarih} programı`
}

// ── Tohumlu rastgelelik (fnv1a + mulberry32) ─────────────────────────────────
export function tohum(metin) {
  let h = 2166136261
  for (let i = 0; i < metin.length; i++) h = Math.imul(h ^ metin.charCodeAt(i), 16777619)
  return h >>> 0
}

export function rastgele(baslangic) {
  let a = baslangic
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Sayfa seçimi ──────────────────────────────────────────────────────────────
// Havuz beş dilime bölünür, her gün her dilimden bir sayfa gelir: programda hem
// herkesin bildiği hem az bilinen yapımlar olur. Dilim içindeki sıra anahtarla
// sabitlenmiş bir karışımdır; dilim bitmeden sayfa tekrarlanmaz.
export function gununSayfalari(sayfaSayisi, gun, anahtar) {
  if (sayfaSayisi <= DILIM_SAYISI) return Array.from({ length: Math.max(0, sayfaSayisi) }, (_, i) => i + 1)
  const sayfalar = []
  for (let d = 0; d < DILIM_SAYISI; d++) {
    const bas = Math.floor((d * sayfaSayisi) / DILIM_SAYISI)
    const boy = Math.floor(((d + 1) * sayfaSayisi) / DILIM_SAYISI) - bas
    const sira = Array.from({ length: boy }, (_, i) => i)
    const r = rastgele(tohum(`${anahtar}#${d}`))
    for (let i = boy - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [sira[i], sira[j]] = [sira[j], sira[i]]
    }
    sayfalar.push(bas + sira[gun % boy] + 1)
  }
  return sayfalar
}

// Ülke havuzu puana göre dizilidir: son sayfalar o ülkenin en zayıf yapımları.
// Program yalnız üst yarıdan, büyük kataloglarda ilk 25 sayfadan seçilir.
export function programPenceresi(sayfaSayisi, dusukEsik) {
  return dusukEsik ? Math.min(sayfaSayisi, Math.max(DILIM_SAYISI, Math.ceil(sayfaSayisi / 2)), 25) : sayfaSayisi
}

// ── Dinlenme ──────────────────────────────────────────────────────────────────
export function dinlenmeSuresi(havuz) {
  return Math.max(0, Math.min(EN_UZUN_DINLENME, Math.floor(havuz / PROGRAM_BOYU) - 1))
}

// gosterim: { anahtar: [öncekiGün|null, sonGün] }. Bugünkü gösterim sayılmaz:
// aynı gün başka cümlede çıkmış olmak yapımı dinlendirmez.
function gecenGun(gosterim, anahtar, gun) {
  const kayit = gosterim[anahtar]
  if (!kayit) return Infinity
  const [onceki, son] = kayit
  const gosterildi = son < gun ? son : onceki
  return gosterildi === null || gosterildi >= gun ? Infinity : gun - gosterildi
}

// ── Yakınlık bandı ────────────────────────────────────────────────────────────
export const NEDENLER = { yakin: 'Zevkine yakın', komsu: 'Komşu tür', surpriz: 'Sürpriz' }
const YAKIN_ESIGI = 0.5
const KOMSU_ESIGI = 0.2
// Yalnız "dram" ya da türsüz yapım zevk hakkında bir şey söylemez;
// genreAffinity ona 0,5 verir ama "Zevkine yakın" demek yalan olur.
const BELIRSIZ_YAKINLIK = 0.35

export function yakinlik(kart, profil) {
  const belirleyici = genreKeysOf(kart.genres).some(k => k !== 'dram')
  return belirleyici ? genreAffinity(kart.genres, profil) : BELIRSIZ_YAKINLIK
}

export function bant(deger) {
  if (deger >= YAKIN_ESIGI) return 'yakin'
  return deger >= KOMSU_ESIGI ? 'komsu' : 'surpriz'
}

// ── Seçim ─────────────────────────────────────────────────────────────────────
const KOTA = { yakin: 6, komsu: 3, surpriz: 1 }
const YEDEK_BANT = { yakin: ['komsu', 'surpriz'], komsu: ['yakin', 'surpriz'], surpriz: ['komsu', 'yakin'] }

const KALITE_AGIRLIGI = 0.75
const SICAKLIK = 0.07
// "Dizi ya da film" cümlesinde tek medya programı doldurmasın.
const MEDYA_SINIRI = 6
// Bir serinin filmleri aynı sayfada yan yana gelir; programa yalnız biri girer.
const seriAdi = (kart) => seriKoku(kart.title) || favKey(kart)

function kalite(kart, dusukEsik) {
  // Ülke havuzunda oy azdır; qualityScore'un 300 oyluk eşiği hepsini ortalamaya ezerdi.
  if (dusukEsik) return Math.max(0, Math.min(1, ((kart._weightedScore || 0) - 6) / 2.5))
  return qualityScore(kart)
}

// kartlar  : günün havuzu
// havuz    : cümleye uyan yapımların toplam sayısı (dinlenme buna göre kısalır)
// haricMi  : listelerdeki ve "bana göre değil" yapımlar
// Dönen kartlar seçim gücüne göre dizilidir; profil varsa `neden` taşır.
export function programSec({ kartlar, profil = null, gun, anahtar, gosterim = {}, havuz, haricMi = () => false, dusukEsik = false }) {
  const dinlenme = dinlenmeSuresi(havuz)
  const adaylar = []
  const dinlenenler = []
  const gorulen = new Set()
  for (const kart of kartlar) {
    const k = favKey(kart)
    // Aynı yapım iki kaynakta ya da iki sayfada birden gelebilir.
    if (gorulen.has(k) || haricMi(kart)) continue
    gorulen.add(k)
    const y = profil ? yakinlik(kart, profil) : 0
    const puan = profil
      ? (1 - KALITE_AGIRLIGI) * y + KALITE_AGIRLIGI * kalite(kart, dusukEsik)
      : kalite(kart, dusukEsik)
    // Gürültü yapıma bağlı: bir sayfa eksik gelse de kalanların sırası değişmez.
    const gumbel = -Math.log(-Math.log(rastgele(tohum(`${anahtar}|${gun}|${k}`))()))
    const aday = { kart, bant: profil ? bant(y) : null, guc: puan / SICAKLIK + gumbel }
    const gecen = gecenGun(gosterim, k, gun)
    if (gecen <= dinlenme) dinlenenler.push({ ...aday, gecen })
    else adaylar.push(aday)
  }
  adaylar.sort((a, b) => b.guc - a.guc)
  dinlenenler.sort((a, b) => b.gecen - a.gecen || b.guc - a.guc)

  const secilen = []
  const medyaSayisi = {}
  const seriler = new Set()
  const karisik = new Set(kartlar.map(k => k._mediaType)).size > 1
  const al = (liste, adet, sinirli) => {
    let alinan = 0
    for (const aday of liste) {
      if (alinan >= adet) break
      const medya = aday.kart._mediaType
      const seri = seriAdi(aday.kart)
      if (secilen.includes(aday)) continue
      if (sinirli && (seriler.has(seri) || (karisik && (medyaSayisi[medya] ?? 0) >= MEDYA_SINIRI))) continue
      seriler.add(seri)
      medyaSayisi[medya] = (medyaSayisi[medya] ?? 0) + 1
      secilen.push(aday)
      alinan++
    }
    return adet - alinan
  }

  if (profil) {
    const bantlar = { yakin: [], komsu: [], surpriz: [] }
    for (const aday of adaylar) bantlar[aday.bant].push(aday)
    const eksikler = Object.entries(KOTA).map(([b, adet]) => [b, al(bantlar[b], adet, true)])
    for (const [b, eksik] of eksikler) {
      let kalan = eksik
      for (const yedek of YEDEK_BANT[b]) kalan = al(bantlar[yedek], kalan, true)
    }
  } else {
    al(adaylar, PROGRAM_BOYU, true)
  }
  // Havuz dar: önce seri ve medya sınırı gevşer, sonra en uzun süredir dinlenen geri gelir.
  al(adaylar, PROGRAM_BOYU - secilen.length, false)
  al(dinlenenler, PROGRAM_BOYU - secilen.length, false)

  return secilen
    .sort((a, b) => b.guc - a.guc)
    .map(({ kart, bant: b }) => (b ? { ...kart, neden: NEDENLER[b] } : kart))
}
