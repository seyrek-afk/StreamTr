// ── TMDB'ye giden ortak okuma yolu ───────────────────────────────────────────
// Keşif, gündem ve ad düzeltme aynı URL'yi isteyebilir; istek bir kez atılır,
// yanıt oturum boyunca saklanır. İstek çağıranın sinyaliyle KESİLMEZ, yalnız
// sonucu beklenmez olur: hızlı cümle değişiminde yarım kalan sayfa önbelleğe
// yine düşer, geri dönünce ikinci kez istenmez.

const SURE_SINIRI_MS = 10_000
const ONBELLEK_SINIRI = 150
const EN_UZUN_BEKLEME_MS = 5_000

const onbellek = new Map()
const yolda = new Map()

export function istekOnbelleginiTemizle() {
  onbellek.clear()
  yolda.clear()
}

const bekle = (ms) => new Promise(coz => setTimeout(coz, ms))

function iptalHatasi() {
  return new DOMException('İptal edildi', 'AbortError')
}

function sinyalleYaris(soz, signal) {
  if (!signal) return soz
  if (signal.aborted) return Promise.reject(iptalHatasi())
  return new Promise((coz, reddet) => {
    const dur = () => reddet(iptalHatasi())
    signal.addEventListener('abort', dur, { once: true })
    soz.then(coz, reddet).finally(() => signal.removeEventListener('abort', dur))
  })
}

function yenidenDenemeBeklemesi(res) {
  const saniye = Number(res.headers?.get?.('retry-after'))
  return Math.min(EN_UZUN_BEKLEME_MS, Number.isFinite(saniye) && saniye > 0 ? saniye * 1000 : 1000)
}

// index.html'deki küçük betiğin (src/erken.js) başlattığı istek; tek kullanımlık.
async function erkenYanit(url) {
  const havuz = globalThis.__streamtrErken
  const bekleyen = havuz?.get(url)
  if (!bekleyen) return null
  havuz.delete(url)
  try {
    const res = await bekleyen
    return res?.ok ? await res.json() : null
  } catch (e) {
    console.warn('Erken istek kullanılamadı, yeniden isteniyor:', e?.message || e)
    return null
  }
}

async function agdanAl(url) {
  const erken = await erkenYanit(url)
  if (erken) return erken
  for (let deneme = 0; ; deneme++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(SURE_SINIRI_MS) })
    if (res.ok) return res.json()
    if (res.status !== 429 || deneme > 0) throw new Error(`TMDB ${res.status}`)
    await bekle(yenidenDenemeBeklemesi(res))
  }
}

export function tmdbJson(url, { signal } = {}) {
  if (onbellek.has(url)) return sinyalleYaris(Promise.resolve(onbellek.get(url)), signal)
  let soz = yolda.get(url)
  if (!soz) {
    soz = agdanAl(url)
      .then(json => {
        if (yolda.get(url) === soz) {
          if (onbellek.size >= ONBELLEK_SINIRI) onbellek.delete(onbellek.keys().next().value)
          onbellek.set(url, json)
        }
        return json
      })
      .finally(() => { if (yolda.get(url) === soz) yolda.delete(url) })
    yolda.set(url, soz)
    // Bekleyen herkes vazgeçmiş olabilir; hata yine de "yakalanmamış" sayılmasın.
    soz.catch(() => {})
  }
  return sinyalleYaris(soz, signal)
}

// Sınırlı eşzamanlı iş kuyruğu: her öğe için `isle` çağrılır, hata turu durdurmaz.
export async function sirayla(ogeler, isle, { signal, eszaman = 6 } = {}) {
  let sira = 0
  const isci = async () => {
    while (sira < ogeler.length) {
      if (signal?.aborted) return
      const oge = ogeler[sira++]
      try {
        await isle(oge)
      } catch (e) {
        if (e?.name !== 'AbortError') console.warn('TMDB isteği başarısız:', e?.message || e)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(eszaman, ogeler.length) }, isci))
}
