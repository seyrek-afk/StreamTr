// ── Izgarayı besleyen akışlar ────────────────────────────────────────────────
// İki akış aynı arayüzü verir: al(adet, signal) → { kartlar, hata }, bittiMi(),
// toplam(). Sayfalama, birleştirme ve kısmi hata burada; kanca yalnız ister.

import { tmdbToListCard } from './cards.js'
import { poolMean, sortByWeightedScore } from './discover.js'
import { kelimeGerekirMi } from './his.js'
import { havuzSayfasiOku, havuzSayfasiYaz } from './hafiza.js'
import { favKey } from './kayit.js'
import { fillFromCache, hasPlatformData, loadPlatforms, platformKey, providerCache } from './platforms.js'
import { gununSayfalari, OLCULEN_SAYFA, programPenceresi } from './program.js'
import { kaynaklar, kaynakUrl, kunyedenAnlasilir, TABAN, yerelUyar } from './sorgu.js'
import { tmdbJson } from './tmdbIstek.js'
import { appleYapimlari, cogunluguGeldiMi, filmKelimeleriniGetir, kelimeleriOku, trendYukleyici } from './trend.js'

export const IZGARA_ADIMI = 30
const SAYFA_BOYU = 20
const EN_FAZLA_SAYFA = 500 // TMDB daha ötesini vermez
const HAVUZ_ORNEGI = 40
// Art arda bu kadar sayfa yeni yapım getirmezse akış bitmiş sayılır.
const EN_FAZLA_BOS_SAYFA = 25

const sayfaSayisi = (json) => Math.min(json.total_pages || 0, EN_FAZLA_SAYFA)

const iptalse = (signal) => {
  if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError')
}

const kartlariYap = (hamlar, kaynak, ortalama) =>
  hamlar.map(r => tmdbToListCard(r, kaynak.medya, kaynak.ulke, ortalama))

// ── Günün havuzu ──────────────────────────────────────────────────────────────
// Toplam sayfa ilk istekte bilinmez: cihazdaki son sayı, yoksa ölçülen sabit,
// o da yoksa önce ilk sayfa. Tahmin büyük çıktıysa günün sayfaları düzeltilir.
export async function gununHavuzu(kaynak, gun, { apiKey, signal }) {
  const al = (sayfa) => tmdbJson(kaynakUrl(kaynak, sayfa, apiKey), { signal })
  const gelen = new Map()
  let hata = null
  const cek = async (sayfalar) => {
    const yeni = sayfalar.filter(s => !gelen.has(s))
    const sonuclar = await Promise.allSettled(yeni.map(al))
    iptalse(signal)
    sonuclar.forEach((s, i) => {
      if (s.status === 'fulfilled') { gelen.set(yeni[i], s.value); return }
      hata = s.reason
      console.warn('Program sayfası alınamadı:', s.reason?.message || s.reason)
    })
  }
  const sec = (sayi) => gununSayfalari(programPenceresi(sayi, kaynak.dusukEsik), gun, kaynak.anahtar)

  const bilinen = havuzSayfasiOku(kaynak.anahtar)
  const tahmin = bilinen ?? (kaynak.varsayilan ? OLCULEN_SAYFA[kaynak.medya] : sayfaSayisi(await al(1)))
  let secilen = sec(tahmin)
  await cek(secilen)
  let gercek = tahmin
  if (gelen.size > 0) {
    gercek = sayfaSayisi(gelen.values().next().value)
    if (gercek > 0 && gercek !== bilinen) havuzSayfasiYaz(kaynak.anahtar, gercek)
    if (gercek < tahmin) {
      secilen = sec(gercek)
      await cek(secilen)
    }
  }

  const sayfalar = secilen.filter(s => gelen.has(s))
  const toplam = sayfalar.length ? gelen.get(sayfalar[0]).total_results || 0 : 0
  if (secilen.length > 0 && sayfalar.length === 0) throw hata ?? new Error('Program havuzu alınamadı')
  const hamlar = sayfalar.sort((a, b) => a - b).flatMap(s => gelen.get(s).results || [])
  const ortalama = kaynak.dusukEsik ? poolMean(hamlar, HAVUZ_ORNEGI) : null
  return {
    kaynak,
    sayfalar,
    ortalama,
    sayfaSayisi: gercek,
    kartlar: kartlariYap(hamlar, kaynak, ortalama),
    toplam,
    // Programın gerçekten seçebildiği yapım sayısı; dinlenme buna göre kısalır.
    secilebilir: Math.min(toplam, programPenceresi(gercek, kaynak.dusukEsik) * SAYFA_BOYU),
    // Yarıdan azı geldiyse program o gün için sabitlenmez.
    yeterli: sayfalar.length * 2 > secilen.length,
  }
}

// Tümden düşen kaynağın yeri: kartı yok, sayfaları baştan istenebilir.
export const bosHavuz = (kaynak) => ({
  kaynak, sayfalar: [], ortalama: null, sayfaSayisi: null, kartlar: [], toplam: null, secilebilir: 0, yeterli: false,
})

// ── Sunucu sıralı akış ────────────────────────────────────────────────────────
// Dizi ve film oyları aynı ölçekte değil; varsayılan sırada oy, medyanın kendi
// tabanına bölünür. Aksi halde "dizi ya da film" listesi filmlerle açılırdı.
const SIRA_DEGERI = {
  puan: k => k._voteAvg,
  yeni: k => k._releaseDate ?? '',
  program: (k, kaynak) => (kaynak.dusukEsik ? k._voteAvg : k._voteCount / TABAN[k._mediaType].oy),
}

function birlestir(kollar, sirala) {
  const deger = SIRA_DEGERI[sirala] ?? SIRA_DEGERI.program
  let enIyi = null
  for (const kol of kollar) {
    if (kol.tampon.length === 0) continue
    const d = deger(kol.tampon[0], kol.kaynak)
    if (!enIyi || d > enIyi.d) enIyi = { kol, d }
  }
  return enIyi?.kol.tampon.shift()
}

// havuzlar: gununHavuzu sonuçları (varsayılan sıra). Kartları önce verilir,
// sonra kalan sayfalar baştan gelir. Verilmezse her kaynak 1. sayfadan başlar.
export function kesifAkisi(cumle, { animasyon, apiKey, havuzlar = null }) {
  const liste = havuzlar ? havuzlar.map(h => h.kaynak) : kaynaklar(cumle, { animasyon })
  const kollar = liste.map((kaynak, i) => {
    const havuz = havuzlar?.[i]
    return {
      kaynak,
      tampon: [],
      ortalama: havuz?.ortalama ?? null,
      sonraki: 1,
      atla: new Set(havuz?.sayfalar ?? []),
      sonSayfa: havuz?.sayfaSayisi ?? null,
      toplam: havuz?.toplam ?? null,
    }
  })
  // Sayfa sayısı doğru söylenip içi boş gelebilir; dolu sayfa sayacı sıfırlar.
  const gelen = new Set((havuzlar ?? []).flatMap(h => h.kartlar.map(favKey)))
  let bosSayfa = 0
  const verilen = new Set()
  const yeniMi = (kart) => !verilen.has(favKey(kart)) && Boolean(verilen.add(favKey(kart)))
  const sirala = (kartlar) => (kollar.some(k => k.kaynak.dusukEsik) && cumle.sirala !== 'yeni'
    ? sortByWeightedScore(kartlar) : kartlar)

  function sonrakiSayfalar(kol, adet) {
    const sayfalar = []
    for (let s = kol.sonraki; sayfalar.length < adet && s <= (kol.sonSayfa ?? s); s++) {
      if (!kol.atla.has(s)) sayfalar.push(s)
    }
    return sayfalar
  }
  const kolBitti = (kol) => bosSayfa >= EN_FAZLA_BOS_SAYFA || sonrakiSayfalar(kol, 1).length === 0

  async function doldur(kol, adet, signal) {
    const sayfalar = sonrakiSayfalar(kol, adet)
    const sonuclar = await Promise.allSettled(sayfalar.map(s => tmdbJson(kaynakUrl(kol.kaynak, s, apiKey), { signal })))
    iptalse(signal)
    // İlk düşen sayfada durulur: sonraki istek oradan sürer, araya boşluk girmez.
    for (let i = 0; i < sonuclar.length; i++) {
      if (sonuclar[i].status === 'rejected') return sonuclar[i].reason
      const json = sonuclar[i].value
      kol.sonSayfa = sayfaSayisi(json)
      kol.toplam = json.total_results || 0
      if (kol.kaynak.dusukEsik) kol.ortalama ??= poolMean(json.results)
      const kartlar = kartlariYap(json.results || [], kol.kaynak, kol.ortalama)
      const oncekiSayi = gelen.size
      kartlar.forEach(k => gelen.add(favKey(k)))
      bosSayfa = gelen.size > oncekiSayi ? 0 : bosSayfa + 1
      kol.tampon.push(...kartlar)
      kol.sonraki = sayfalar[i] + 1
    }
    return null
  }

  return {
    // Havuzdan kalanlar; sayfa sırasıyla, yani en tanınandan başlayarak.
    havuzKartlari() {
      const gecici = havuzlar.map(h => ({ kaynak: h.kaynak, tampon: [...h.kartlar] }))
      const kartlar = []
      for (let k = birlestir(gecici, 'program'); k; k = birlestir(gecici, 'program')) if (yeniMi(k)) kartlar.push(k)
      return sirala(kartlar)
    },
    bittiMi: () => kollar.every(kol => kol.tampon.length === 0 && kolBitti(kol)),
    toplam: () => kollar.reduce((t, kol) => t + (kol.toplam ?? 0), 0),
    async al(adet, signal) {
      const kartlar = []
      let hata = null
      while (kartlar.length < adet) {
        // Bir kol düştüyse yeni istek atılmaz ama gelmiş kartlar yine verilir.
        const acKollar = hata ? [] : kollar.filter(kol => kol.tampon.length === 0 && !kolBitti(kol))
        if (acKollar.length > 0) {
          const sayfaAdedi = Math.max(1, Math.min(
            Math.ceil((adet - kartlar.length) / SAYFA_BOYU / kollar.length), EN_FAZLA_BOS_SAYFA - bosSayfa))
          const hatalar = await Promise.all(acKollar.map(kol => doldur(kol, sayfaAdedi, signal)))
          hata = hatalar.find(Boolean) ?? null
          continue
        }
        const kart = birlestir(kollar, cumle.sirala)
        if (!kart) break
        if (yeniMi(kart)) kartlar.push(kart)
      }
      return { kartlar: sirala(kartlar), hata }
    },
  }
}

// ── Gündem akışı ──────────────────────────────────────────────────────────────
// Trend ucu parametre almaz; bütün koşullar yerelde uygulanır.
export function gundemAkisi(cumle, { animasyon, apiKey }) {
  const yukleyici = trendYukleyici(cumle.ulke, apiKey)
  const secenek = { animasyon }
  const kelimeli = Boolean(cumle.his) && kelimeGerekirMi(cumle.his, 'movie')
  let sayi = 0
  // Süzülemeden kalan tur: sonraki deneme onu atlamaz.
  let yarimTur = null

  async function suz(kartlar, signal) {
    // Ucuz koşullar önce: kelime ve platform isteği yalnız kalan kartlar için.
    const kaba = { ...cumle, his: kelimeli ? null : cumle.his, platform: null }
    let kalan = kartlar.filter(k => yerelUyar(k, kaba, secenek))
    if (kelimeli) {
      await filmKelimeleriniGetir(kalan, apiKey, signal)
      kalan = kalan.filter(k => yerelUyar(k, { ...cumle, platform: null }, { ...secenek, kelimeler: kelimeleriOku(k) }))
    }
    if (kunyedenAnlasilir(cumle.platform)) {
      kalan = await appleYapimlari(kalan, apiKey, signal)
    } else if (cumle.platform) {
      await loadPlatforms(kalan, signal)
      iptalse(signal)
      const bilinmeyen = kalan.filter(k => hasPlatformData(k) && !providerCache.has(platformKey(k)))
      cogunluguGeldiMi(kalan.length - bilinmeyen.length, kalan.length)
      kalan = fillFromCache(kalan).filter(k => (k.platforms ?? []).includes(cumle.platform))
    }
    iptalse(signal)
    return kalan
  }

  const bittiMi = () => !yarimTur && yukleyici.bittiMi()

  return {
    bittiMi,
    toplam: () => sayi,
    async al(adet, signal) {
      const kartlar = []
      let hata = null
      while (kartlar.length < adet && !bittiMi()) {
        try {
          yarimTur ??= await yukleyici.sonrakiTur(signal)
          kartlar.push(...await suz(yarimTur, signal))
          yarimTur = null
        } catch (e) {
          if (e?.name === 'AbortError') throw e
          hata = e
          break
        }
      }
      sayi += kartlar.length
      return { kartlar, hata }
    },
  }
}

// Cümleye kaç yapım uyuyor? (Boş durum düğmesi için.) Gündem sonuna dek
// gezilmez; orada sayı kesin değilse enAz işaretlenir.
export async function yapimSayisi(cumle, { animasyon, apiKey, signal }) {
  if (cumle.gundem) {
    const akis = gundemAkisi(cumle, { animasyon, apiKey })
    const { kartlar } = await akis.al(IZGARA_ADIMI, signal)
    return { sayi: kartlar.length, ...(akis.bittiMi() ? {} : { enAz: true }) }
  }
  const yanitlar = await Promise.all(kaynaklar({ ...cumle, sirala: 'program' }, { animasyon })
    .map(k => tmdbJson(kaynakUrl(k, 1, apiKey), { signal })))
  return { sayi: yanitlar.reduce((t, json) => t + (json.total_results || 0), 0) }
}
