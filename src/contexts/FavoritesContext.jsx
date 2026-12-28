import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase.js'
import { useAuth } from './AuthContext.jsx'
import { favKey, kayitDizini } from '../lib/kayit.js'
import { hafizayiSil } from '../lib/hafiza.js'
import {
  bekleyeneEkle, bekleyenleriOku, bekleyenleriYaz, halaBekleyenler, KESIN, oturumluIstemci, sureli,
  tasinanOku, tasinanYaz, tasinmayiUnut,
} from '../lib/favoriEsitleme.js'

export { favKey }

const FavoritesContext = createContext(null)

// Depolama anahtarı BİLEREK değişmedi: kullanıcıların mevcut kayıtları burada
// ve göç okuma anında yapılıyor. Anahtarı değiştirmek herkesin listesini
// görünmez kılardı.
const STORAGE_KEY = 'streamtr-favorites'

// ── Tek durum ────────────────────────────────────────────────────────────────
// Bir yapımın kullanıcıya göre TEK bir durumu vardır ve dördü birbirini dışlar:
//   Beğendim, Bayıldım, İzleyeceğim, Bana göre değil
//
// Neden dışlayıcı: puan vermek "izledim" demektir, dolayısıyla kayıt izleme
// kuyruğundan düşmelidir. Aksi halde İzleyeceklerim zamanla çoktan izlenmiş
// yapımlarla dolar ve işe yaramaz hale gelir — kimse elle temizlemez.
// (Letterboxd/IMDb/Trakt de puanlamayı izleme listesinden otomatik düşürür.)
//
// Bedeli bilinerek kabul edildi: "izledim, bayıldım, tekrar izleyeceğim"
// durumu ifade edilemez. VizyonRadar bir film günlüğü değil keşif uygulaması,
// kuyruk/geçmiş ayrımının karşılığı burada zayıf.
//
// DEPOLAMA iki alanda kalır (like + watchlist): şema değişmesin, göç
// gerekmesin. Değişmez kural: ikisi AYNI ANDA dolu olamaz — okuma anında
// normalize edilir, yazma tek kapıdan geçer.
//
// "Bana göre değil" aynı jsonb'de üçüncü bir alandır (gizli: true, like: 0,
// watchlist: false); tablo şeması değişmez. Eski istemci bu kaydı hiçbir listede
// göstermez, yalnız önerilerden dışlar. Aynı kaydı beğeniye çevirirse `gizli`
// alanı üzerinde kalır; okurken beğeni ya da izleme kazanır.
export const LIKE_NONE = 0
export const LIKE_YES  = 1
export const LIKE_LOVE = 2

// Tek durum kodları (okuma/yazma arayüzü)
export const DURUM_YOK    = 0
export const DURUM_BEGENI = 1
export const DURUM_BAYILMA = 2
export const DURUM_IZLEME = 3
export const DURUM_GIZLI = 4

export const durumOf = (kayit) => {
  if (!kayit) return DURUM_YOK
  // Puan varsa o kazanır: puanlamak izlemeyi ima eder, tersi ima etmez.
  if (kayit.like === LIKE_YES)  return DURUM_BEGENI
  if (kayit.like === LIKE_LOVE) return DURUM_BAYILMA
  if (kayit.watchlist) return DURUM_IZLEME
  return kayit.gizli === true ? DURUM_GIZLI : DURUM_YOK
}

// ── Snapshot (yeniden render + öneri için yeterli alanlar) ────────────────────
function toSnapshot(item) {
  return {
    key:                 favKey(item),
    title:               item.title,
    originalTitle:       item.originalTitle,
    year:                item.year,
    type:                item.type,
    genres:              item.genres || [],
    posterPath:          item.posterPath,
    backdropPath:        item.backdropPath ?? null,
    imdbScore:           item.imdbScore ?? null,
    description:         item.description ?? '',
    tmdbId:              item._tmdbId    ?? item.tmdbId    ?? null,
    mediaType:           item._mediaType ?? item.mediaType ?? null,
    // Ayrıntı açılabilsin diye _tmdbId/_mediaType de saklanır
    _tmdbId:             item._tmdbId    ?? item.tmdbId    ?? null,
    _mediaType:          item._mediaType ?? item.mediaType ?? null,
    like:                LIKE_NONE,
    watchlist:           false,
    gizli:               false,
  }
}

// ── Göç ──────────────────────────────────────────────────────────────────────
// Eski kayıtlarda like/watchlist alanı yok. Hepsi "Beğendim" (1. kademe) kabul
// edilir — kullanıcı bir şeyi favorilemişse en azından beğenmiştir; hangisinin
// "izleyeceğim" olduğunu tahmin etmek veri uydurmak olurdu.
//
// İdempotent: yeni şemadaki kayda dokunmaz, bu yüzden her okumada güvenle
// çalışır ve ayrı bir "göç yapıldı" bayrağı tutmak gerekmez.
export function migrateSaved(list) {
  return (Array.isArray(list) ? list : [])
    .filter(Boolean)
    .map(f => {
      const t = typeof f.like === 'number' ? f : { ...f, like: LIKE_YES, watchlist: false }
      // Dışlayıcılık okuma anında da uygulanır: iki eksen bağımsızken kaydedilmiş
      // kayıtlarda ikisi birden dolu olabilir. Puan kazanır, izleme işareti düşer
      // — yoksa aynı yapım hem Bayıldıklarım hem İzleyeceklerim rafında görünürdü.
      const tek = (t.like > LIKE_NONE && t.watchlist) ? { ...t, watchlist: false } : t
      return (tek.gizli && (tek.like > LIKE_NONE || tek.watchlist)) ? { ...tek, gizli: false } : tek
    })
}

// Kaydın var olma nedeni kalmadıysa silinir.
const bosMu = (s) => durumOf(s) === DURUM_YOK

// Çift kayıtlar farklı durumdaysa en güçlüsü geçerlidir.
const GUC = { [DURUM_BAYILMA]: 4, [DURUM_BEGENI]: 3, [DURUM_IZLEME]: 2, [DURUM_GIZLI]: 1, [DURUM_YOK]: 0 }

// Eşlerin görüntüdeki tek kaydı: durumu en güçlü eşten, kimliği TMDB'li olandan
// (yalnız başlıkla duran kaydın afişi ve platformu çoğu zaman eksiktir).
function gorunenKayit(grup) {
  if (grup.length === 1) return grup[0]
  const guclu = grup.reduce((a, b) => (GUC[durumOf(b)] > GUC[durumOf(a)] ? b : a))
  const kimlikli = grup.find(k => k.tmdbId) ?? guclu
  return { ...kimlikli, like: guclu.like, watchlist: guclu.watchlist, gizli: guclu.gizli }
}

function readLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return migrateSaved(JSON.parse(raw || '[]'))
  } catch {
    return []
  }
}

const alanlar = (hedef) => ({
  like:      hedef === DURUM_BEGENI ? LIKE_YES
           : hedef === DURUM_BAYILMA ? LIKE_LOVE
           : LIKE_NONE,
  watchlist: hedef === DURUM_IZLEME,
  gizli:     hedef === DURUM_GIZLI,
})

// Yeni kayıt başa (geri almada eski yerine) girer, mevcut kayıt yerinde kalır:
// kademe değiştirmek listedeki sırayı bozmasın. kayit: null silmek demektir.
function listeyeYaz(liste, islemler) {
  const sonuc = [...liste]
  for (const { key, kayit, sira = 0 } of islemler) {
    const i = sonuc.findIndex(f => f.key === key)
    if (kayit === null) { if (i >= 0) sonuc.splice(i, 1) }
    else if (i >= 0) sonuc[i] = kayit
    else sonuc.splice(Math.min(sira, sonuc.length), 0, kayit)
  }
  return sonuc
}

// Bir yapımın durumunu değiştirmenin listedeki karşılığı; değişen yoksa null.
// Yapımın bütün kayıtlarına aynı durum yazılır; biri kalsa listeye geri gelirdi.
function durumDegisikligi(liste, item, hedef) {
  const grup = kayitDizini(liste).bul(item)
  const onceki = grup ? durumOf(gorunenKayit(grup)) : DURUM_YOK
  if (onceki === hedef) return null
  const kayitlar = grup ?? [toSnapshot(item)]
  return {
    onceki,
    yeni: hedef,
    islemler: kayitlar.map(kayit => {
      const yeni = { ...kayit, ...alanlar(hedef) }
      return { key: kayit.key, kayit: bosMu(yeni) ? null : yeni }
    }),
    // Durumlar dışlayıcı olduğu için HER dokunuş öncekini siler; geri almak
    // isteyen kullanıcının kayıtlarını eski hâliyle bilen tek yer burası.
    geri: kayitlar.map(kayit => ({
      key: kayit.key, kayit: grup ? kayit : null, sira: grup ? liste.indexOf(kayit) : 0,
    })),
  }
}

// Yapımı `asil` listedeki kayıtlarına döndürür.
function asilaDonus(liste, asil, item) {
  const asilGrup = kayitDizini(asil).bul(item) ?? []
  const simdiki = kayitDizini(liste).bul(item) ?? []
  const durumu = (grup) => (grup.length ? durumOf(gorunenKayit(grup)) : DURUM_YOK)
  const birlesik = [...new Set([...simdiki, ...asilGrup].map(k => k.key))]
  const yaz = (grup, kaynak) => birlesik.map(key => {
    const kayit = grup.find(k => k.key === key) ?? null
    return { key, kayit, sira: Math.max(0, kaynak.indexOf(kayit)) }
  })
  return { onceki: durumu(simdiki), yeni: durumu(asilGrup), islemler: yaz(asilGrup, asil), geri: yaz(simdiki, liste) }
}

// Liste gelmeden yapılmış işaretlemeleri gerçek listeye uygular. Kullanıcı ilk
// gördüğü duruma geri döndüyse bir şey istememiştir: gerçek kayıt olduğu gibi kalır.
function bekleyenleriUygula(asil, bekleyenler) {
  let liste = asil
  const degisiklikler = new Map()
  for (const { id, item, hedef, taban } of bekleyenler) {
    const asilda = kayitDizini(asil).bul(item) !== null
    const degisiklik = hedef === taban && (asilda || hedef === DURUM_YOK)
      ? asilaDonus(liste, asil, item)
      : durumDegisikligi(liste, item, hedef)
    if (!degisiklik) continue
    liste = listeyeYaz(liste, degisiklik.islemler)
    degisiklikler.set(id, degisiklik)
  }
  return { liste, degisiklikler }
}

function farkIslemleri(once, sonra) {
  const eski = new Map(once.map(k => [k.key, k]))
  const yeni = new Map(sonra.map(k => [k.key, k]))
  return [...new Set([...eski.keys(), ...yeni.keys()])]
    .filter(key => eski.get(key) !== yeni.get(key))
    .map(key => ({ key, kayit: yeni.get(key) ?? null }))
}

const YENILEME_ARASI_MS = 60_000

const bekleyenKimligi = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`

export function FavoritesProvider({ children }) {
  const { user, loading: oturumBakiliyor, yenilemeNo } = useAuth()
  const kimlik = user?.id ?? null
  // Henüz buluta yazılmamış işaretlemeler. Sayfa kapansa da kaybolmaz.
  const bekleyenlerRef = useRef(null)
  if (bekleyenlerRef.current === null) bekleyenlerRef.current = isSupabaseConfigured ? bekleyenleriOku() : []
  const bekleyenleriDegistir = useCallback((yeni) => {
    bekleyenleriYaz(yeni, bekleyenlerRef.current)
    bekleyenlerRef.current = yeni
  }, [])
  const yerelGorunum = useCallback((k) =>
    bekleyenleriUygula(readLocal(), bekleyenlerRef.current.filter(b => b.kimlik === k)).liste, [])

  const [saved, setSaved] = useState(() => yerelGorunum(null))
  const [syncing, setSyncing] = useState(false)
  // Listesi eldeki kullanıcı (null: oturumsuz). undefined: henüz hiçbiri.
  const [yuklenenKimlik, setYuklenenKimlik] = useState(isSupabaseConfigured ? undefined : null)
  const [sonIslem, setSonIslem] = useState(null)
  const sonIslemRef = useRef(null)
  const bildir = useCallback((islem) => { sonIslemRef.current = islem; setSonIslem(islem) }, [])
  const temizle = useCallback(() => bildir(null), [bildir])

  // Aynı anda gelen iki yazma birbirinin sonucunu görsün diye taze liste ref'te.
  const savedRef = useRef(saved)
  const listele = useCallback((liste) => { savedRef.current = liste; setSaved(liste) }, [])

  const hazir = !isSupabaseConfigured || (!oturumBakiliyor && yuklenenKimlik === kimlik)
  // Liste gelip de React yeniden çizmeden yapılan dokunuş da doğru yola girsin.
  const yuklenenRef = useRef(yuklenenKimlik)
  const oturumRef = useRef(null)
  oturumRef.current = { kimlik, oturumBakiliyor }
  const listeHazirMi = useCallback(() => !isSupabaseConfigured
    || (!oturumRef.current.oturumBakiliyor && yuklenenRef.current === oturumRef.current.kimlik), [])

  // ── Gerçek çıkış ────────────────────────────────────────────────────────────
  // Cihazdaki zevk profili, program ve gösterim günlüğü kullanıcıya aittir. Sayfa
  // açılışında oturum yüklenene dek de "kullanıcı yok"tur; o çıkış değildir, bu
  // yüzden yalnız bilinen bir kullanıcının gitmesi sayılır.
  const [cikisNo, setCikisNo] = useState(0)
  const oncekiKimlikRef = useRef(null)
  useEffect(() => {
    const onceki = oncekiKimlikRef.current
    oncekiKimlikRef.current = kimlik
    if (!onceki || onceki === kimlik) return
    hafizayiSil()
    bildir(null)
    setCikisNo(n => n + 1)
  }, [kimlik, bildir])

  // ── Buluta yazma ────────────────────────────────────────────────────────────
  // Aynı kaydın yazmaları sıraya girer: "geri al" silme isteğini geçip kaydı
  // buluttan düşürmesin. Farklı kayıtlar birbirini beklemez, birinin hatası
  // ötekini atlatmaz. Dönen söz: hepsi yazıldı mı?
  const yazmaSiralariRef = useRef(new Map())
  const bulutaYaz = useCallback(async (sahip, islemler) => {
    const siralar = yazmaSiralariRef.current
    const sonuclar = await Promise.all(islemler.map(({ key, kayit }) => {
      const siraAdi = `${sahip}|${key}`
      const is = (siralar.get(siraAdi) ?? Promise.resolve()).then(async () => {
        try {
          const sb = await oturumluIstemci(getSupabase, sahip)
          const { error } = await sureli(kayit === null
            ? sb.from('favorites').delete().eq('user_id', sahip).eq('key', key)
            : sb.from('favorites').upsert({ user_id: sahip, key, item: kayit }, { onConflict: 'user_id,key' }))
          if (error) throw error
          return true
        } catch (e) {
          console.warn('Liste değişikliği buluta yazılamadı:', e?.message || e)
          return false
        }
      })
      siralar.set(siraAdi, is)
      return is.finally(() => { if (siralar.get(siraAdi) === is) siralar.delete(siraAdi) })
    }))
    return sonuclar.every(Boolean)
  }, [])

  // Karar, buluta yazılana dek defterde durur: ağ koparsa ya da sekme yarıda
  // kapanırsa sonraki açılışta uygulanır.
  const gidemeyenRef = useRef([])
  const gonder = useCallback(async (sahip, idler, islemler) => {
    if (await bulutaYaz(sahip, islemler)) {
      bekleyenleriDegistir(bekleyenlerRef.current.filter(b => !idler.includes(b.id)))
    } else {
      gidemeyenRef.current.push({ sahip, idler, anahtarlar: islemler.map(i => i.key) })
    }
  }, [bekleyenleriDegistir, bulutaYaz])

  // ── Liste geldi ─────────────────────────────────────────────────────────────
  // Bekleyen işaretlemeler gerçek listenin üstüne uygulanır; "geri al" da artık
  // o yapımın gerçek önceki durumunu bilir.
  const yerlestir = useCallback((sahip, asil) => {
    bekleyenlerRef.current = halaBekleyenler(bekleyenlerRef.current)
    const bekleyenler = bekleyenlerRef.current.filter(b => b.kimlik === sahip)
    const { liste, degisiklikler } = bekleyenleriUygula(asil, bekleyenler)
    const farklar = farkIslemleri(asil, liste)
    yuklenenRef.current = sahip
    listele(liste)
    setYuklenenKimlik(sahip)

    let tasinmayiGeriAl
    if (bekleyenler.length > 0) {
      if (sahip === null) {
        tasinmayiGeriAl = tasinmayiUnut(farklar.filter(f => f.kayit).map(f => f.key))
        bekleyenleriDegistir(bekleyenlerRef.current.filter(b => !bekleyenler.includes(b)))
      } else {
        // Yapım başına ayrı gider: biri başka sekmede geçersiz kalırsa öteki yine gönderilebilsin.
        for (const key of new Set(bekleyenler.map(b => b.key))) {
          const idler = bekleyenler.filter(b => b.key === key).map(b => b.id)
          const dokunulan = new Set(idler.flatMap(id => degisiklikler.get(id)?.islemler.map(i => i.key) ?? []))
          gonder(sahip, idler, farklar.filter(f => dokunulan.has(f.key)))
        }
      }
    }
    const son = sonIslemRef.current
    if (son) {
      const gercek = degisiklikler.get(son.id)
      bildir(gercek && gercek.onceki !== gercek.yeni
        ? { ...son, onceki: gercek.onceki, yeni: gercek.yeni, geri: gercek.geri, tasinmayiGeriAl }
        : null)
    }
  }, [bildir, gonder, bekleyenleriDegistir, listele])

  // ── Oturum değiştikçe kaynak değiştir ───────────────────────────────────────
  // Supabase yapılandırılmamışsa bu efekt hiçbir şey yapmaz → eski davranış.
  const [denemeNo, setDenemeNo] = useState(0)
  const aliniyorRef = useRef(false)
  useEffect(() => {
    if (!isSupabaseConfigured || oturumBakiliyor) return
    if (!kimlik) { yerlestir(null, readLocal()); return }  // çıkış → yerel listeye dön

    if (bekleyenlerRef.current.some(b => b.kimlik === null)) {
      bekleyenleriDegistir(bekleyenlerRef.current.map(b => (b.kimlik === null ? { ...b, kimlik } : b)))
    }
    // Oturumsuz listede yapılmış işlemin "geri al"ı hesabın kaydını silmesin.
    if (!bekleyenlerRef.current.some(b => b.id === sonIslemRef.current?.id)) bildir(null)
    listele(yerelGorunum(kimlik))

    let alive = true
    aliniyorRef.current = true
    setSyncing(true)
    ;(async () => {
      try {
        const sb = await oturumluIstemci(getSupabase, kimlik)
        const { data: rows, error } = await sureli(sb
          .from('favorites').select('key,item').eq('user_id', kimlik))
        if (error) throw error
        const dbKeys = new Set((rows || []).map(r => r.key))

        // Girişten önce yerelde biriken kayıtları DB'ye taşı (kayıpsız birleştirme)
        const local = readLocal().filter(f => f.key)
        const tasinan = tasinanOku(kimlik)
        const toPush = local.filter(f => !dbKeys.has(f.key) && !tasinan.has(f.key))
        let itildi = true
        if (toPush.length) {
          const { error: itmeHatasi } = await sureli(sb.from('favorites').upsert(
            toPush.map(f => ({ user_id: kimlik, key: f.key, item: f })),
            { onConflict: 'user_id,key' }
          )).catch(hata => ({ error: hata }))
          if (itmeHatasi) {
            itildi = false
            console.warn('Yerel liste hesaba taşınamadı, sonraki girişte yeniden denenecek:', itmeHatasi.message || itmeHatasi)
          }
        }
        if (local.length) tasinanYaz(kimlik, local.filter(f => itildi || !toPush.includes(f)).map(f => f.key))

        const { data: merged, error: okumaHatasi } = await sureli(sb
          .from('favorites').select('item').eq('user_id', kimlik)
          .order('created_at', { ascending: false }))
        if (okumaHatasi) throw okumaHatasi
        // DB'deki eski kayıtlar da aynı göçten geçer; şema jsonb olduğu için
        // veritabanı tarafında migration gerekmiyor.
        if (alive) yerlestir(kimlik, migrateSaved((merged || []).map(r => r.item)))
      } catch (e) {
        // Ekranda yerel liste ve bekleyen işaretlemeler kalır; ikisi de liste
        // alınabildiğinde hesaba gider.
        console.warn('Listeler buluttan alınamadı:', e?.message || e)
      } finally {
        if (alive) { aliniyorRef.current = false; setSyncing(false) }
      }
    })()

    return () => { alive = false; aliniyorRef.current = false }
  }, [kimlik, oturumBakiliyor, denemeNo, bildir, bekleyenleriDegistir, listele, yerelGorunum, yerlestir])

  // ── Ağ dönünce ──────────────────────────────────────────────────────────────
  // Telefonda sayfa günlerce kapanmaz: gelmemiş liste ve gidememiş karar yeniden
  // açılışı beklemesin. Olay başına tek deneme; kayıtların o anki hâli yazılır.
  const dene = useCallback(() => {
    const { kimlik: sahip } = oturumRef.current
    if (!sahip || aliniyorRef.current || document.visibilityState !== 'visible') return
    if (yuklenenRef.current !== sahip) { setDenemeNo(n => n + 1); return }
    bekleyenlerRef.current = halaBekleyenler(bekleyenlerRef.current)
    const bekleyen = new Set(bekleyenlerRef.current.map(b => b.id))
    const gidemeyenler = gidemeyenRef.current.filter(g => g.sahip === sahip && g.idler.some(id => bekleyen.has(id)))
    gidemeyenRef.current = []
    for (const { idler, anahtarlar } of gidemeyenler) {
      gonder(sahip, idler, anahtarlar.map(key => ({ key, kayit: savedRef.current.find(k => k.key === key) ?? null })))
    }
  }, [gonder])
  useEffect(() => {
    if (!isSupabaseConfigured) return
    window.addEventListener('online', dene)
    document.addEventListener('visibilitychange', dene)
    return () => {
      window.removeEventListener('online', dene)
      document.removeEventListener('visibilitychange', dene)
    }
  }, [dene])

  // Ağ döndüğü anki deneme boşa gidebilir: kitaplık düşen yenilemeyi 60 sn yeniden
  // sormaz. Oturum yenilenince bir kez daha denenir. Saati ileri cihazda her deneme
  // yeni bir yenileme doğurur; ara konmazsa deneme kendini tetiklerdi.
  const sonYenilemeRef = useRef(-Infinity)
  useEffect(() => {
    if (!yenilemeNo || Date.now() - sonYenilemeRef.current < YENILEME_ARASI_MS) return
    sonYenilemeRef.current = Date.now()
    dene()
  }, [yenilemeNo, dene])

  // ── Yerel kalıcılık ──────────────────────────────────────────────────────────
  // Giriş yapıldığında DB tek doğru kaynaktır; localStorage'ı ezme. Oturum henüz
  // sorgulanırken de yazılmaz: o işaretlemeler bekleyenlerde durur.
  useEffect(() => {
    if (!hazir || kimlik) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
    } catch {
      /* sessiz geç: quota/private mode */
    }
  }, [saved, hazir, kimlik])

  // Oturumsuz liste sekmeler arasında ortaktır: başka sekmenin yazdığı alınmazsa
  // buradaki ilk işaretleme onu kendi eski listesiyle ezerdi.
  useEffect(() => {
    const al = (e) => {
      if (e.key === STORAGE_KEY && e.newValue && !oturumRef.current.kimlik && listeHazirMi()) listele(readLocal())
    }
    window.addEventListener('storage', al)
    return () => window.removeEventListener('storage', al)
  }, [listeHazirMi, listele])

  // ── Tek yazma yolu (liste hazırken) ─────────────────────────────────────────
  const uygula = useCallback((islemler, { id, item, hedef }) => {
    listele(listeyeYaz(savedRef.current, islemler))
    const sahip = oturumRef.current.kimlik
    if (!isSupabaseConfigured || !sahip) return
    // Buluta daha önce yazılamamış eski işaretleme bu kararı sonradan ezmesin.
    const key = favKey(item)
    const ezilen = new Set([key, ...islemler.map(i => i.key)])
    bekleyenleriDegistir([
      ...bekleyenlerRef.current.filter(b => b.kimlik !== sahip || !ezilen.has(b.key)),
      { id, kimlik: sahip, key, item: toSnapshot(item), hedef, taban: KESIN },
    ])
    gonder(sahip, [id], islemler)
  }, [bekleyenleriDegistir, gonder, listele])

  // ── Görüntü: çift kayıtlar tek yapım ─────────────────────────────────────────
  const dizin = useMemo(() => kayitDizini(saved), [saved])
  const durum = useCallback((item) => {
    const grup = dizin.bul(item)
    return grup ? durumOf(gorunenKayit(grup)) : DURUM_YOK
  }, [dizin])

  // TEK yazma kapısı. Dışlayıcılık burada, çağıranda değil: düğmelerin her
  // biri "diğerlerini de sıfırla" demeyi unutabilirdi, kural tek yerde durur.
  const setDurum = useCallback((item, hedef) => {
    const k = favKey(item)
    if (!k) return
    const degisiklik = durumDegisikligi(savedRef.current, item, hedef)
    if (!degisiklik) return
    const { onceki, islemler, geri } = degisiklik
    const id = bekleyenKimligi()
    const { kimlik: sahip } = oturumRef.current
    let tasinmayiGeriAl
    if (listeHazirMi()) {
      if (isSupabaseConfigured && !sahip && hedef !== DURUM_YOK) tasinmayiGeriAl = tasinmayiUnut(islemler.map(i => i.key))
      uygula(islemler, { id, item, hedef })
    } else {
      listele(listeyeYaz(savedRef.current, islemler))
      bekleyenleriDegistir(bekleyeneEkle(bekleyenlerRef.current, {
        id, kimlik: sahip, key: k, item: toSnapshot(item), hedef, taban: onceki,
      }))
    }
    bildir({ id, key: k, item, onceki, yeni: hedef, at: Date.now(), geri, tasinmayiGeriAl })
  }, [bekleyenleriDegistir, bildir, listeHazirMi, listele, uygula])

  // Geri alma kayıtların KENDİSİNİ geri yazar; yeni bir "son işlem" üretmez, yoksa
  // bildirim kendi kendini doğurur ve kullanıcı döngüden çıkamaz.
  const geriAl = useCallback(() => {
    const son = sonIslemRef.current
    if (!son) return
    if (bekleyenlerRef.current.some(b => b.id === son.id)) {
      bekleyenleriDegistir(bekleyenlerRef.current.filter(b => b.id !== son.id))
    }
    if (listeHazirMi()) {
      son.tasinmayiGeriAl?.()
      uygula(son.geri, { id: bekleyenKimligi(), item: son.item, hedef: son.onceki })
    } else {
      listele(listeyeYaz(savedRef.current, son.geri))
    }
    bildir(null)
  }, [bekleyenleriDegistir, bildir, listeHazirMi, listele, uygula])

  const gorunum = useMemo(() => {
    const gruplu = { [DURUM_BEGENI]: [], [DURUM_BAYILMA]: [], [DURUM_IZLEME]: [], [DURUM_GIZLI]: [], [DURUM_YOK]: [] }
    for (const grup of dizin.gruplar) {
      const kayit = gorunenKayit(grup)
      gruplu[durumOf(kayit)].push(kayit)
    }
    const liked = gruplu[DURUM_BEGENI], loved = gruplu[DURUM_BAYILMA], watchlist = gruplu[DURUM_IZLEME]
    return {
      liked, loved, watchlist,
      gizliler: gruplu[DURUM_GIZLI],
      // Öneri tohumu: yalnız beğeni, Bayıldım iki kat. İzleyeceğim henüz
      // izlenmedi, "bana göre değil" beğeni değil; ikisi de girmez.
      tohum: [...loved.map(f => ({ ...f, _w: 2 })), ...liked.map(f => ({ ...f, _w: 1 }))],
      count: liked.length + loved.length + watchlist.length,
    }
  }, [dizin])

  return (
    <FavoritesContext.Provider
      value={{
        ...gorunum, saved,
        durum, setDurum, sonIslem, geriAl, sonIslemiTemizle: temizle,
        syncing, hazir, cikisNo,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  )
}

export const useFavorites = () => useContext(FavoritesContext)
