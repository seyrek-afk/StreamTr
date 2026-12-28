// Erken veri — index.html'den ana paketten BAĞIMSIZ, küçük bir giriş betiği.
//
// Ana JS inip React çalışana kadar TMDB'ye tek bayt gitmiyordu. Bu betik HTML
// ayrıştırılır ayrıştırılmaz çalışır, açılış cümlesinin (hatırlanan dizi/film
// seçimi, koşulsuz) bugünkü program sayfalarını ister ve bekleyen yanıtları
// globalThis.__streamtrErken'e bırakır; lib/tmdbIstek.js aynı URL'yi isteyince
// bekleyen yanıtı alır.
//
// Bilinçli olarak hiçbir modül import etmez: paylaşılan bir parça olsaydı
// Vite onu ayrı dosyaya ayırır, bu betik de bir gidiş-dönüş daha beklerdi.
// Bu yüzden gün, tohum ve sayfa seçimi lib/program.js'ten, sorgu lib/sorgu.js'ten,
// anahtarlar lib/cumle.js, lib/hafiza.js ve lib/listLogic.js'ten KOPYADIR.
// Aynı URL'yi ürettikleri src/test/erken.test.js ile zorlanır.
//
// Afiş ön yüklemesi yok: hangi yapımın ilk sırada çıkacağını yanıtlar gelip
// zevk profiliyle seçim yapılmadan bu betik bilemez.
const BASE = 'https://api.themoviedb.org/3'
const DILIM = 5
const OLCULEN_SAYFA = { tv: 39, movie: 54 }
const ESIK = { tv: [150, 7.4], movie: [400, 7] }

function oku(anahtar) {
  try {
    return localStorage.getItem(anahtar)
  } catch {
    return null
  }
}

function gunNo(simdi) {
  const gun = Date.UTC(simdi.getFullYear(), simdi.getMonth(), simdi.getDate()) / 86_400_000
  return simdi.getHours() < 5 ? gun - 1 : gun
}

function rastgele(metin) {
  let a = 2166136261
  for (let i = 0; i < metin.length; i++) a = Math.imul(a ^ metin.charCodeAt(i), 16777619)
  a >>>= 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gununSayfalari(sayi, gun, anahtar) {
  if (sayi <= DILIM) return Array.from({ length: sayi }, (_, i) => i + 1)
  return Array.from({ length: DILIM }, (_, d) => {
    const bas = Math.floor((d * sayi) / DILIM)
    const sira = Array.from({ length: Math.floor(((d + 1) * sayi) / DILIM) - bas }, (_, i) => i)
    const r = rastgele(`${anahtar}#${d}`)
    for (let i = sira.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [sira[i], sira[j]] = [sira[j], sira[i]]
    }
    return bas + sira[gun % sira.length] + 1
  })
}

function bilinenSayfa(anahtar) {
  try {
    const sayfa = JSON.parse(oku('streamtr-havuz'))[anahtar]
    return Number.isInteger(sayfa) && sayfa > 0 && sayfa <= 500 ? sayfa : null
  } catch {
    return null
  }
}

export function erkenUrller(key, simdi = new Date()) {
  const ne = oku('streamtr-ne')
  const medyalar = ne === 'ikisi' ? ['tv', 'movie'] : [ne === 'film' ? 'movie' : 'tv']
  const animasyon = oku('streamtr-animasyon') === '1'
  return medyalar.flatMap(medya => {
    const anahtar = `${medya}|-|-|-|-|-|${animasyon ? 1 : 0}|0`
    const haric = [...(animasyon ? [] : [16]), ...(medya === 'tv' ? [10762] : [])].join(',')
    const [oy, puan] = ESIK[medya]
    return gununSayfalari(bilinenSayfa(anahtar) ?? OLCULEN_SAYFA[medya], gunNo(simdi), anahtar).map(sayfa =>
      `${BASE}/discover/${medya}?` + new URLSearchParams({
        language: 'tr-TR',
        page: sayfa,
        watch_region: 'TR',
        with_watch_monetization_types: 'flatrate',
        ...(haric && { without_genres: haric }),
        'vote_count.gte': oy,
        'vote_average.gte': puan,
        sort_by: 'vote_count.desc',
        api_key: key,
      }))
  })
}

export function baslat({ key, fetcher = fetch, simdi } = {}) {
  if (!key) return null
  const havuz = (globalThis.__streamtrErken ||= new Map())
  for (const url of erkenUrller(key, simdi)) {
    const istek = fetcher(url, { signal: AbortSignal.timeout(10_000) })
    // Yanıtı kimse istemezse hata "yakalanmamış" sayılmasın; isteyen yine görür.
    istek.catch(() => {})
    havuz.set(url, istek)
  }
  return havuz
}

// Test ortamında (vitest, MODE=test) yan etki yok; tarayıcıda hemen başlar.
if (import.meta.env.MODE !== 'test' && typeof document !== 'undefined') {
  baslat({ key: import.meta.env.VITE_TMDB_KEY })
}
