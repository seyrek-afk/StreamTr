import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFavorites } from '../contexts/FavoritesContext.jsx'
import { bosHavuz, gundemAkisi, gununHavuzu, IZGARA_ADIMI, kesifAkisi, yapimSayisi } from '../lib/akis.js'
import { cumleAnahtari, etkinKosullar, kosulCikar } from '../lib/cumle.js'
import { gosterimOku, gosterimYaz, programOku, programYaz, zevkOku, zevkYaz } from '../lib/hafiza.js'
import { favKey, kayitSuzgeci } from '../lib/kayit.js'
import { gunBasligi, gunNo, programSec } from '../lib/program.js'
import { genreProfile } from '../lib/recommend.js'
import { kaynaklar } from '../lib/sorgu.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'
import { useLatinBaslik } from './useLatinBaslik.js'
import { usePlatforms } from './usePlatforms.js'

const API_KEY = import.meta.env.VITE_TMDB_KEY

const YUKLENIYOR = { kartlar: [], toplam: 0, bitti: false, hata: null, yukleniyor: true, adet: IZGARA_ADIMI }
const GUNDEM_BASLIGI = 'Bu hafta konuşulanlar'
const HATA_METNI = 'Yapımlar yüklenemedi.'

const yerelSirala = (kartlar, sirala) => {
  if (sirala === 'puan') return [...kartlar].sort((a, b) => b._weightedScore - a._weightedScore)
  if (sirala === 'yeni') return [...kartlar].sort((a, b) => (b._releaseDate ?? '').localeCompare(a._releaseDate ?? ''))
  return kartlar
}

// Cümle → günün programı + ızgara. Arayüz veri için yalnız bunu kullanır.
export function useKesif(cumle, { animasyon = false } = {}) {
  const { saved, tohum, hazir, cikisNo } = useFavorites()
  const { gundem, sirala } = cumle

  // ── Gün ─────────────────────────────────────────────────────────────────────
  // Sayfa 05.00'i açık geçtiyse yeni program sekmeye dönülünce gelir; kullanıcı
  // bakarken liste değişmez.
  const [gun, setGun] = useState(() => gunNo())
  useEffect(() => {
    const bak = () => {
      if (document.visibilityState !== 'visible' || gunNo() === gun) return
      istekOnbelleginiTemizle()
      setGun(gunNo())
    }
    document.addEventListener('visibilitychange', bak)
    return () => document.removeEventListener('visibilitychange', bak)
  }, [gun])

  // ── Zevk ────────────────────────────────────────────────────────────────────
  // Listeler buluttan gelene dek cihazda saklanan son profil geçerlidir; o da
  // yoksa zevk belirsizdir. Eldeki listenin kayıtları her durumda sayılır: bulut
  // hiç gelmese de "bana göre değil" denen kart ekrandan kalkmalı.
  const zevk = useMemo(() => {
    const eldekiProfil = tohum.length ? genreProfile(tohum) : null
    if (hazir) return { profil: eldekiProfil, kayitlar: saved, belirsiz: false }
    const sakli = zevkOku()
    const belirsiz = !sakli.profil && sakli.kayitlar.length === 0
    const eldeVar = kayitSuzgeci(saved)
    return {
      profil: belirsiz ? eldekiProfil : sakli.profil,
      kayitlar: [...saved, ...sakli.kayitlar.filter(k => !eldeVar(k))],
      belirsiz,
    }
    // cikisNo: çıkışta saklı profil silinir, yeniden okunmalı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazir, tohum, saved, cikisNo])
  useEffect(() => { if (hazir) zevkYaz(zevk) }, [hazir, zevk])
  const zevkRef = useRef(zevk)
  zevkRef.current = zevk

  // ── Kimlikler ───────────────────────────────────────────────────────────────
  const [yenileNo, setYenileNo] = useState(0)
  const anahtar = cumleAnahtari(cumle, { animasyon })
  const programKimligi = [gun, anahtar, cikisNo].join('#')
  const listeKimligi = [programKimligi, sirala, yenileNo].join('#')

  const kayitliProgram = useMemo(
    () => (gundem ? null : programOku(gun, anahtar)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [programKimligi]
  )
  const [secilenProgram, setSecilenProgram] = useState({ kimlik: null, kartlar: [], kesin: false })
  // Zevk belirsizken kurulan programlar: { kartlar, kesin, havuzlar }. Cihaza
  // yazılmaz ama oturum boyunca sabittir; liste gelince bir kez kesinleşir.
  const geciciRef = useRef(new Map())
  const [listeDurumu, setListeDurumu] = useState({ kimlik: null })
  // Kimliği tutmayan durum önceki cümlenindir: hiç gösterilmez.
  const liste = listeDurumu.kimlik === listeKimligi ? listeDurumu : YUKLENIYOR
  const buProgram = secilenProgram.kimlik === programKimligi ? secilenProgram : geciciRef.current.get(programKimligi) ?? null
  const hamProgram = kayitliProgram ?? buProgram?.kartlar ?? null
  // Yarım havuzdan çıkan program gösterilir ama "yeniden dene" onu tazeler.
  const programHazir = Boolean(kayitliProgram || buProgram?.kesin)

  const akisRef = useRef(null)
  const mesgulRef = useRef(null)
  const [dahaYukleniyor, setDahaYukleniyor] = useState(false)

  const kartlariSec = (havuzlar) => programSec({
    kartlar: havuzlar.flatMap(h => h.kartlar),
    havuz: havuzlar.reduce((t, h) => t + h.secilebilir, 0),
    dusukEsik: havuzlar.some(h => h.kaynak.dusukEsik),
    profil: zevkRef.current.profil,
    haricMi: kayitSuzgeci(zevkRef.current.kayitlar),
    gosterim: gosterimOku(),
    gun, anahtar,
  })

  const sabitle = (kartlar, kesin) => {
    setSecilenProgram({ kimlik: programKimligi, kartlar, kesin })
    if (kartlar.length === 0) return
    gosterimYaz(kartlar.map(favKey), gun)
    if (kesin) programYaz(gun, anahtar, kartlar)
  }

  // ── Geçici programın kesinleşmesi ───────────────────────────────────────────
  // Liste yeni bir kayıt getirmediyse (boş geldi, ya da yalnız ekrandaki yerel
  // kayıtlar ve az önceki işaretlemeler var) kartlar hiç yer değiştirmez.
  const belirsizKayitlarRef = useRef([])
  if (zevk.belirsiz) belirsizKayitlarRef.current = zevk.kayitlar
  useEffect(() => {
    if (zevk.belirsiz) return
    const gecici = geciciRef.current.get(programKimligi)
    geciciRef.current.clear()
    if (!gecici) return
    const biliniyordu = kayitSuzgeci(belirsizKayitlarRef.current)
    const yeniVar = zevk.kayitlar.some(k => !biliniyordu(k))
    sabitle(yeniVar ? kartlariSec(gecici.havuzlar) : gecici.kartlar, gecici.kesin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zevk.belirsiz, programKimligi])

  // ── Yükleme ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const ctrl = new AbortController()
    const { signal } = ctrl
    const secenek = { animasyon, apiKey: API_KEY }
    mesgulRef.current = null
    setDahaYukleniyor(false)

    const bitir = (akis, kartlar, hata = null) => {
      if (signal.aborted) return
      akisRef.current = { akis, signal }
      setListeDurumu({
        ...YUKLENIYOR, kimlik: listeKimligi, yukleniyor: false,
        kartlar, toplam: akis.toplam(), bitti: akis.bittiMi(),
        hata: hata && kartlar.length === 0 ? HATA_METNI : null,
      })
    }

    const programiKur = (havuzlar) => {
      const kesin = havuzlar.every(h => h.yeterli)
      const kartlar = kartlariSec(havuzlar)
      if (zevkRef.current.belirsiz) {
        geciciRef.current.set(programKimligi, { kartlar, kesin, havuzlar })
        setSecilenProgram({ kimlik: programKimligi, kartlar, kesin })
        return
      }
      sabitle(kartlar, kesin)
    }

    const havuzlariGetir = async () => {
      const istenenler = kaynaklar({ ...cumle, sirala: 'program' }, { animasyon })
      const sonuclar = await Promise.allSettled(istenenler.map(k => gununHavuzu(k, gun, { apiKey: API_KEY, signal })))
      if (signal.aborted) throw new DOMException('İptal edildi', 'AbortError')
      if (sonuclar.length > 0 && sonuclar.every(s => s.status === 'rejected')) throw sonuclar[0].reason
      // Düşen kaynak listeden silinmez: program o gün için sabitlenmesin, ızgara
      // onu "daha fazla"da yeniden istesin.
      return sonuclar.map((s, i) => s.value ?? bosHavuz(istenenler[i]))
    }

    const yukle = async () => {
      if (!API_KEY) throw new Error('VITE_TMDB_KEY tanımlı değil')
      if (gundem) {
        const akis = gundemAkisi(cumle, secenek)
        const { kartlar, hata } = await akis.al(IZGARA_ADIMI, signal)
        bitir(akis, kartlar, hata)
        return
      }
      if (sirala === 'program') {
        const havuzlar = await havuzlariGetir()
        if (!programHazir) programiKur(havuzlar)
        const akis = kesifAkisi(cumle, { ...secenek, havuzlar })
        bitir(akis, akis.havuzKartlari())
        return
      }
      const akis = kesifAkisi(cumle, secenek)
      // Kendi hatasını kendi yakalar: ızgara beklenirken sahipsiz kalmasın.
      const programIsi = programHazir ? null : havuzlariGetir().then(programiKur).catch(e => {
        if (!signal.aborted) console.warn('Program kurulamadı:', e?.message || e)
      })
      const { kartlar, hata } = await akis.al(IZGARA_ADIMI, signal)
      bitir(akis, kartlar, hata)
      await programIsi
    }

    yukle().catch(e => {
      if (signal.aborted) return
      console.warn('Keşif yüklenemedi:', e?.message || e)
      setListeDurumu(onceki => (onceki.kimlik === listeKimligi ? onceki
        : { ...YUKLENIYOR, kimlik: listeKimligi, yukleniyor: false, bitti: true, hata: HATA_METNI }))
    })
    return () => ctrl.abort()
    // cumle nesnesi her render'da yeni olabilir; içeriği listeKimligi'nde.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listeKimligi])

  // ── Görünen kartlar ─────────────────────────────────────────────────────────
  const { izgaraTum, programGorunen, gizliSayisi } = useMemo(() => {
    const gizliMi = kayitSuzgeci(zevk.kayitlar.filter(k => k.gizli))
    const program = (hamProgram ?? []).filter(k => !gizliMi(k))
    const gorulen = liste.kartlar.filter(k => !gizliMi(k))
    const programda = new Set((hamProgram ?? []).map(favKey))
    return {
      programGorunen: program,
      izgaraTum: sirala === 'program' && !gundem
        ? gorulen.filter(k => !programda.has(favKey(k)))
        : gundem ? yerelSirala(gorulen, sirala) : gorulen,
      gizliSayisi: liste.kartlar.length - gorulen.length,
    }
  }, [hamProgram, liste.kartlar, zevk, sirala, gundem])

  const gorunenIzgara = izgaraTum.slice(0, liste.adet)
  // Tek liste: rozet ve ad istekleri yalnız ekrandaki kartlar için, bir kez atılır.
  const zengin = useLatinBaslik(usePlatforms([...programGorunen, ...gorunenIzgara]))
  const program = zengin.slice(0, programGorunen.length)
  const izgara = zengin.slice(programGorunen.length)

  // ── Daha fazla ──────────────────────────────────────────────────────────────
  const dahaGoster = useCallback(async () => {
    const kaynak = akisRef.current
    if (!kaynak || kaynak.signal.aborted || mesgulRef.current) return
    const { akis, signal } = kaynak
    const hedef = liste.adet + IZGARA_ADIMI
    let eksik = hedef - izgaraTum.length
    if (eksik <= 0 || akis.bittiMi()) {
      setListeDurumu(p => (p.kimlik === listeKimligi ? { ...p, adet: hedef } : p))
      return
    }
    const is = (mesgulRef.current = {})
    setDahaYukleniyor(true)
    const yeni = []
    const programda = new Set((hamProgram ?? []).map(favKey))
    const gizliMi = kayitSuzgeci(zevkRef.current.kayitlar.filter(k => k.gizli))
    try {
      while (eksik > 0 && !akis.bittiMi()) {
        const { kartlar, hata } = await akis.al(eksik, signal)
        yeni.push(...kartlar)
        eksik -= kartlar.filter(k => !gizliMi(k) && !(sirala === 'program' && programda.has(favKey(k)))).length
        if (hata) { console.warn('Devamı alınamadı, gelenler korunuyor:', hata.message || hata); break }
      }
    } catch (e) {
      if (e?.name !== 'AbortError') console.warn('Devamı alınamadı:', e?.message || e)
    } finally {
      if (mesgulRef.current === is) {
        mesgulRef.current = null
        setDahaYukleniyor(false)
      }
    }
    if (signal.aborted) return
    setListeDurumu(p => (p.kimlik === listeKimligi
      ? { ...p, kartlar: [...p.kartlar, ...yeni], toplam: akis.toplam(), bitti: akis.bittiMi(), adet: yeni.length || izgaraTum.length > p.adet ? hedef : p.adet }
      : p))
  }, [listeKimligi, liste.adet, izgaraTum.length, hamProgram, sirala])

  const yenile = useCallback(() => {
    istekOnbelleginiTemizle()
    setYenileNo(n => n + 1)
  }, [])

  // ── Sonuç yoksa kaçış ───────────────────────────────────────────────────────
  const bos = !liste.yukleniyor && !liste.hata && liste.bitti && program.length === 0 && izgara.length === 0
  const kacisKimligi = bos ? listeKimligi : null
  const [kacisDurumu, setKacisDurumu] = useState({ kimlik: null, kacis: null })
  useEffect(() => {
    if (!kacisKimligi) return
    const ctrl = new AbortController()
    const { signal } = ctrl
    const sec = async () => {
      const yuvalar = etkinKosullar(cumle).map(k => k.yuva)
      const say = (yuva) => yapimSayisi(kosulCikar(cumle, yuva), { animasyon, apiKey: API_KEY, signal })
      const sayilar = await Promise.allSettled(yuvalar.map(say))
      const secenekler = yuvalar.map((kosul, i) => ({ kosul, ...sayilar[i].value })).filter(s => s.sayi > 0)
      if (secenekler.length > 0) return secenekler.reduce((a, b) => (b.sayi > a.sayi ? b : a))
      if (yuvalar.length < 2) return null
      const hepsi = await say('hepsi')
      return hepsi.sayi > 0 ? { kosul: 'hepsi', ...hepsi } : null
    }
    sec()
      .then(kacis => { if (!signal.aborted) setKacisDurumu({ kimlik: kacisKimligi, kacis }) })
      .catch(e => { if (!signal.aborted) console.warn('Kaçış önerisi hesaplanamadı:', e?.message || e) })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kacisKimligi])

  const gunBaslik = useMemo(
    () => (gundem ? GUNDEM_BASLIGI : gunBasligi(gun)), [gundem, gun]
  )

  return {
    program,
    izgara,
    toplam: Math.max(0, liste.toplam - gizliSayisi),
    yukleniyor: liste.yukleniyor,
    dahaYukleniyor,
    dahaVar: !liste.yukleniyor && !liste.hata && (izgaraTum.length > liste.adet || !liste.bitti),
    dahaGoster,
    hata: liste.hata,
    yenile,
    gunBasligi: gunBaslik,
    kacis: kacisDurumu.kimlik === kacisKimligi ? kacisDurumu.kacis : null,
  }
}
