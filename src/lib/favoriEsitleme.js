// ── Liste eşitlemesinin cihazdaki defteri ────────────────────────────────────
// İki küçük kayıt: hesaba taşınmış yerel anahtarlar ve henüz buluta
// yazılmamış işaretlemeler. Depo kapalıysa site yine çalışır; yalnız bu ikisi
// oturumla birlikte unutulur.

const TASINAN_ANAHTARI = 'streamtr-favori-tasinan'
const BEKLEYEN_ANAHTARI = 'streamtr-favori-bekleyen'
const SURE_SINIRI_MS = 10_000

function oku(anahtar) {
  try {
    return JSON.parse(localStorage.getItem(anahtar))
  } catch {
    return null
  }
}

function yaz(anahtar, deger) {
  try {
    localStorage.setItem(anahtar, JSON.stringify(deger))
    return true
  } catch (e) {
    console.warn('Liste eşitleme kaydı yazılamadı:', e?.message || e)
    return false
  }
}

// ── Taşınanlar: { kullanıcı: [anahtar] } ─────────────────────────────────────
// Yerel liste girişten sonra da silinmez (çıkışta ona dönülür). Taşınmış anahtar
// ikinci kez itilmez; yoksa bulutta silinen kayıt sonraki açılışta geri gelirdi.
function tasinanlar() {
  const kayit = oku(TASINAN_ANAHTARI)
  if (!kayit || typeof kayit !== 'object' || Array.isArray(kayit)) return {}
  return Object.fromEntries(Object.entries(kayit).filter(([, anahtarlar]) => Array.isArray(anahtarlar)))
}

export const tasinanOku = (kimlik) => new Set(tasinanlar()[kimlik] ?? [])

export function tasinanYaz(kimlik, anahtarlar) {
  yaz(TASINAN_ANAHTARI, { ...tasinanlar(), [kimlik]: [...anahtarlar] })
}

// Oturum kapalıyken yeniden işaretlenen yapım bütün hesaplar için yeniden
// itilebilir olur. Dönen işlev bunu geri alır.
export function tasinmayiUnut(anahtarlar) {
  const onceki = tasinanlar()
  const silinen = new Set(anahtarlar)
  const sonraki = Object.fromEntries(
    Object.entries(onceki).map(([kimlik, liste]) => [kimlik, liste.filter(a => !silinen.has(a))]))
  if (Object.keys(onceki).every(k => onceki[k].length === sonraki[k].length)) return () => {}
  yaz(TASINAN_ANAHTARI, sonraki)
  return () => yaz(TASINAN_ANAHTARI, onceki)
}

// ── Bekleyenler: [{ id, kimlik|null, key, item, hedef, taban }] ───────────────
// kimlik null: oturum henüz sorgulanırken yapılmış. taban: yapımın ekranda ilk
// görünen durumu; ona dönmek "karar değişmedi" demektir. Gerçek liste eldeyken
// verilen karar koşulsuzdur (KESIN): eski duruma dönmek de bir karardır.
export const KESIN = -1

const gecerliBekleyen = (b) =>
  Boolean(b && typeof b.id === 'string' && typeof b.key === 'string' && typeof b.item?.title === 'string'
    && Number.isInteger(b.hedef) && Number.isInteger(b.taban))

// Defterde olduğu bilinen işaretlemeler.
const defterde = new WeakSet()

export function bekleyenleriOku() {
  const kayit = oku(BEKLEYEN_ANAHTARI)
  const bekleyenler = Array.isArray(kayit) ? kayit.filter(gecerliBekleyen) : []
  bekleyenler.forEach(b => defterde.add(b))
  return bekleyenler
}

// Defterden düşmüş işaretlemeyi başka sekme buluta yazmış ya da geçersiz kılmıştır.
// Deftere hiç yazılamamış olan (depo dolu, kapalı) yalnız bellektedir, geçerlidir.
export function halaBekleyenler(bekleyenler) {
  const idler = new Set(bekleyenleriOku().map(b => b.id))
  return bekleyenler.filter(b => idler.has(b.id) || !defterde.has(b))
}

// Defter sekmeler arasında ortaktır: yalnız bu sekmenin farkı yazılır, başka
// sekmenin bekleyeni silinmez. Kesin karar aynı yapımın oradaki eskisini de düşürür.
export function bekleyenleriYaz(yeni, eski = []) {
  const eklenen = yeni.filter(b => !eski.includes(b))
  const dusen = new Set([...eski.filter(b => !yeni.includes(b)), ...eklenen].map(b => b.id))
  const gecersiz = (b) => dusen.has(b.id)
    || eklenen.some(e => e.taban === KESIN && e.key === b.key && e.kimlik === b.kimlik)
  const yazildi = yaz(BEKLEYEN_ANAHTARI, [...bekleyenleriOku().filter(b => !gecersiz(b)), ...eklenen])
  if (yazildi) eklenen.forEach(b => defterde.add(b))
}

// Yapım başına son iki işlem yeter: sonuncusu geçerli olan, bir öncesi geri alınınca dönülecek olan.
export function bekleyeneEkle(bekleyenler, yeni) {
  const ayni = bekleyenler.filter(b => b.key === yeni.key && b.kimlik === yeni.kimlik)
  const son = ayni.at(-1)
  return [
    ...bekleyenler.filter(b => !ayni.includes(b) || b === son),
    { ...yeni, taban: son ? son.taban : yeni.taban },
  ]
}

// ── Buluta giden isteğin süre sınırı ─────────────────────────────────────────
// Yanıtsız istek ardındakileri bekletmesin. Kesilen istek geç ulaşıp sonraki
// yazmayı ezmesin diye ağda da iptal edilir.
export async function sureli(istek) {
  const ctrl = new AbortController()
  let sayac
  const sure = new Promise((_, reddet) => {
    sayac = setTimeout(() => {
      ctrl.abort()
      reddet(new Error('süre sınırı aşıldı'))
    }, SURE_SINIRI_MS)
  })
  try {
    return await Promise.race([istek.abortSignal?.(ctrl.signal) ?? istek, sure])
  } finally {
    clearTimeout(sayac)
  }
}

// Süresi dolan oturum kopuk ağda yenilenemezse istemci istekleri bir süre anonim
// anahtarla yollar. RLS onlara hata değil BOŞ sonuç döner: silme "başarılı",
// liste "boş" görünür. Bu yüzden her işten önce oturumun sahibi sorulur.
export async function oturumluIstemci(getSupabase, kimlik) {
  const sb = await sureli(getSupabase())
  if (!sb) throw new Error('Supabase istemcisi yok')
  const { data } = await sureli(sb.auth.getSession())
  if (data?.session?.user?.id !== kimlik) throw new Error('oturum doğrulanamadı')
  return sb
}
