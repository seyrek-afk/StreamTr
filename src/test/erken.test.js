import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { baslat, erkenUrller } from '../erken.js'
import { ilkCumle, neYaz } from '../lib/cumle.js'
import { havuzSayfasiYaz } from '../lib/hafiza.js'
import { readShowAnimation, saveShowAnimation } from '../lib/listLogic.js'
import { gununHavuzu } from '../lib/akis.js'
import { gunNo } from '../lib/program.js'
import { kaynaklar } from '../lib/sorgu.js'
import { istekOnbelleginiTemizle, tmdbJson } from '../lib/tmdbIstek.js'

// Erken betik modül import edemediği için sayfa seçimini ve sorguyu KOPYALAR.
// Bu dosyanın asıl işi: kopya ile uygulamanın gerçekten istediği URL'ler aynı mı?

const KEY = 'test-anahtar'
const yanit = (json) => ({ ok: true, status: 200, json: async () => json })

// Uygulamanın açılışta attığı istekler, gerçek modüllerden.
async function uygulamaninUrlleri(simdi) {
  const istenen = []
  vi.stubGlobal('fetch', vi.fn(async (url) => { istenen.push(url); return yanit({ results: [], total_pages: 500 }) }))
  const kaynakListesi = kaynaklar(ilkCumle(), { animasyon: readShowAnimation(), simdi })
  await Promise.all(kaynakListesi.map(k => gununHavuzu(k, gunNo(simdi), { apiKey: KEY })))
  return istenen
}

beforeEach(() => {
  localStorage.clear()
  istekOnbelleginiTemizle()
  delete globalThis.__streamtrErken
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete globalThis.__streamtrErken
})

describe('erken veri — uygulamayla aynı URL', () => {
  const OGLEN = new Date(2026, 11, 27, 12, 0)
  const GECE_0459 = new Date(2026, 11, 28, 4, 59)
  const SABAH_0500 = new Date(2026, 11, 28, 5, 0)

  const havuzuDoldur = () => {
    for (const anim of [0, 1]) {
      havuzSayfasiYaz(`tv|-|-|-|-|-|${anim}|0`, 41)
      havuzSayfasiYaz(`movie|-|-|-|-|-|${anim}|0`, 57)
    }
  }
  const kucukHavuz = () => havuzSayfasiYaz('tv|-|-|-|-|-|0|0', 3)
  const bozukHavuz = () => localStorage.setItem('streamtr-havuz', '{bozuk')

  const durumlar = []
  for (const ne of [null, 'film', 'ikisi']) {
    for (const animasyon of [false, true]) {
      for (const [havuzAdi, havuz] of [['bilinmiyor', () => {}], ['biliniyor', havuzuDoldur]]) {
        for (const [saat, simdi] of [['öğlen', OGLEN], ['04.59', GECE_0459], ['05.00', SABAH_0500]]) {
          durumlar.push([`ne=${ne ?? 'varsayılan'}, animasyon=${animasyon}, sayfa sayısı ${havuzAdi}, ${saat}`, { ne, animasyon, havuz, simdi }])
        }
      }
    }
  }
  durumlar.push(['5 sayfadan küçük havuz', { ne: null, animasyon: false, havuz: kucukHavuz, simdi: OGLEN }])
  durumlar.push(['bozuk havuz kaydı', { ne: null, animasyon: false, havuz: bozukHavuz, simdi: OGLEN }])

  it.each(durumlar)('%s', async (_ad, { ne, animasyon, havuz, simdi }) => {
    if (ne) neYaz(ne)
    saveShowAnimation(animasyon)
    havuz()
    const erken = erkenUrller(KEY, simdi)
    expect(erken).toEqual(await uygulamaninUrlleri(simdi))
    expect(new Set(erken).size).toBe(erken.length)
  })

  it('gün 05.00\'te döner: 04.59 dünle aynı, 05.00 farklı sayfalar', () => {
    const dun = erkenUrller(KEY, OGLEN)
    expect(erkenUrller(KEY, GECE_0459)).toEqual(dun)
    expect(erkenUrller(KEY, SABAH_0500)).not.toEqual(dun)
  })

  it('localStorage kapalıyken de varsayılan cümlenin sayfalarını ister', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('kapalı') })
    expect(erkenUrller(KEY, OGLEN)).toEqual(await uygulamaninUrlleri(OGLEN))
  })
})

describe('erken veri — havuz', () => {
  it('anahtar yoksa hiçbir istek atmaz', () => {
    const fetcher = vi.fn()
    expect(baslat({ key: '', fetcher })).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('beş sayfayı ister ve havuza koyar; görsel ön yüklemesi yapmaz', async () => {
    const fetcher = vi.fn(async () => yanit({ results: [] }))
    const havuz = baslat({ key: KEY, fetcher })
    expect(fetcher).toHaveBeenCalledTimes(5)
    expect(havuz.size).toBe(5)
    await Promise.all(havuz.values())
    expect(document.head.querySelector('link[rel=preload]')).toBeNull()
  })

  it('uygulama bekleyen yanıtı alır, aynı URL\'yi yeniden istemez', async () => {
    const fetcher = vi.fn(async (url) => yanit({ results: [{ id: 1, name: url }] }))
    const [ilk] = baslat({ key: KEY, fetcher }).keys()
    vi.stubGlobal('fetch', vi.fn())
    const json = await tmdbJson(ilk)
    expect(json.results[0].name).toBe(ilk)
    expect(fetch).not.toHaveBeenCalled()
    expect(globalThis.__streamtrErken.has(ilk)).toBe(false)
  })

  it('erken istek düştüyse uygulama aynı URL\'yi kendisi ister', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const [ilk] = baslat({ key: KEY, fetcher: () => Promise.reject(new Error('ağ yok')) }).keys()
    vi.stubGlobal('fetch', vi.fn(async () => yanit({ results: ['taze'] })))
    expect((await tmdbJson(ilk)).results).toEqual(['taze'])
  })
})
