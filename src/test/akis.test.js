import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { gundemAkisi, gununHavuzu, kesifAkisi, yapimSayisi } from '../lib/akis.js'
import { VARSAYILAN_CUMLE } from '../lib/cumle.js'
import { havuzSayfasiOku, havuzSayfasiYaz } from '../lib/hafiza.js'
import { providerCache } from '../lib/platforms.js'
import { kaynaklar } from '../lib/sorgu.js'
import { istekOnbelleginiTemizle } from '../lib/tmdbIstek.js'

const GUN = 20_814
const apiKey = 'k'
let duzen // URL → { sayfaSayisi, toplam } ya da hata

const ham = (medya, i) => ({
  id: (medya === 'tv' ? 1 : 2) * 100_000 + i, vote_count: 10_000 - i, vote_average: 8, genre_ids: [80],
  ...(medya === 'tv' ? { name: `Dizi ${i}`, first_air_date: '2020-01-01' } : { title: `Film ${i}`, release_date: '2020-01-01' }),
})

function sahteTmdb({ sayfa = 39, dus = () => false } = {}) {
  duzen = []
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const u = new URL(url)
    const no = Number(u.searchParams.get('page'))
    const medya = u.pathname.split('/').at(-1)
    duzen.push(`${medya}:${no}`)
    if (dus(no, medya)) return { ok: false, status: 500, headers: new Headers() }
    const kalan = no <= sayfa ? 20 : 0
    return { ok: true, status: 200, json: async () => ({
      total_pages: sayfa, total_results: sayfa * 20, results: Array.from({ length: kalan }, (_, i) => ham(medya, (no - 1) * 20 + i)),
    }) }
  }))
}
const cumle = (ek) => ({ ...VARSAYILAN_CUMLE, ...ek })
const varsayilan = () => kaynaklar(cumle({}), { animasyon: false })[0]
const idler = (kartlar) => kartlar.map(k => k._tmdbId)

beforeEach(() => { localStorage.clear(); istekOnbelleginiTemizle(); providerCache.clear() })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('günün havuzu', () => {
  it('varsayılan cümlede ölçülen sayfa sayısıyla tek turda beş sayfa; gerçek sayı saklanır', async () => {
    sahteTmdb({ sayfa: 41 })
    const h = await gununHavuzu(varsayilan(), GUN, { apiKey })
    expect(duzen).toHaveLength(5)
    expect(h).toMatchObject({ toplam: 820, secilebilir: 820, sayfaSayisi: 41, yeterli: true })
    expect(h.kartlar).toHaveLength(100)
    expect(havuzSayfasiOku(varsayilan().anahtar)).toBe(41)
  })

  it('havuz tahminden küçük çıkarsa günün sayfaları düzeltilir', async () => {
    sahteTmdb({ sayfa: 3 })
    havuzSayfasiYaz(varsayilan().anahtar, 39)
    const h = await gununHavuzu(varsayilan(), GUN, { apiKey })
    expect(h.sayfalar).toEqual([1, 2, 3])
    expect(h.kartlar).toHaveLength(60)
  })

  it('bilinmeyen cümlede önce ilk sayfa sorulur; ülkede yalnız üst yarı seçilebilir', async () => {
    sahteTmdb({ sayfa: 10 })
    const [kaynak] = kaynaklar(cumle({ ulke: 'TR' }), { animasyon: false })
    const h = await gununHavuzu(kaynak, GUN, { apiKey })
    expect(duzen[0]).toBe('tv:1')
    expect(h.sayfalar).toEqual([1, 2, 3, 4, 5])
    expect(h).toMatchObject({ toplam: 200, secilebilir: 100 })
  })

  it('kısmi hata havuzu düşürmez; yarıdan azı geldiyse yeterli sayılmaz', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    sahteTmdb()
    const { sayfalar } = await gununHavuzu(varsayilan(), GUN, { apiKey })
    istekOnbelleginiTemizle()
    sahteTmdb({ dus: no => no === sayfalar[1] })
    expect(await gununHavuzu(varsayilan(), GUN, { apiKey })).toMatchObject({ yeterli: true, sayfalar: sayfalar.filter((_, i) => i !== 1) })
    istekOnbelleginiTemizle()
    sahteTmdb({ dus: no => no !== sayfalar[0] })
    expect((await gununHavuzu(varsayilan(), GUN, { apiKey })).yeterli).toBe(false)
    istekOnbelleginiTemizle()
    sahteTmdb({ dus: () => true })
    await expect(gununHavuzu(varsayilan(), GUN, { apiKey })).rejects.toThrow('TMDB 500')
  })
})

describe('ızgara akışı', () => {
  it('havuzdan sonra kalan sayfalar baştan gelir; hiçbir yapım iki kez verilmez', async () => {
    sahteTmdb({ sayfa: 12 })
    const h = await gununHavuzu(varsayilan(), GUN, { apiKey })
    const akis = kesifAkisi(cumle({}), { animasyon: false, apiKey, havuzlar: [h] })
    const hepsi = [...idler(akis.havuzKartlari())]
    expect(hepsi).toHaveLength(100)
    while (!akis.bittiMi()) hepsi.push(...idler((await akis.al(30)).kartlar))
    expect(hepsi).toHaveLength(240)
    expect(new Set(hepsi).size).toBe(240)
    expect(new Set(duzen).size).toBe(duzen.length)
    expect(akis.toplam()).toBe(240)
  })

  it('düşen sayfada durur, boşluk bırakmadan oradan sürer', async () => {
    let bozuk = true
    sahteTmdb({ sayfa: 5, dus: no => bozuk && no === 2 })
    const akis = kesifAkisi(cumle({ sirala: 'puan' }), { animasyon: false, apiKey })
    const ilk = await akis.al(60)
    expect(ilk.hata).toBeTruthy()
    expect(ilk.kartlar).toHaveLength(20)
    bozuk = false
    const sonra = await akis.al(80)
    expect(idler([...ilk.kartlar, ...sonra.kartlar])).toEqual(Array.from({ length: 100 }, (_, i) => 100_000 + i))
  })

  it('dizi ya da film: oy, medyanın tabanına bölünerek karışır', async () => {
    sahteTmdb()
    const akis = kesifAkisi(cumle({ ne: 'ikisi', sirala: 'puan' }), { animasyon: false, apiKey })
    const { kartlar } = await akis.al(30)
    expect(kartlar).toHaveLength(30)
    const havuzlar = await Promise.all(kaynaklar(cumle({ ne: 'ikisi' }), { animasyon: false }).map(k => gununHavuzu(k, GUN, { apiKey })))
    const [ilk] = kesifAkisi(cumle({ ne: 'ikisi' }), { animasyon: false, apiKey, havuzlar }).havuzKartlari()
    expect(ilk._mediaType).toBe('tv')
  })

  it('çelişen cümlede hiç istek yok, akış baştan bitmiş', async () => {
    sahteTmdb()
    const akis = kesifAkisi(cumle({ his: 'guldur', tur: 'dram' }), { animasyon: false, apiKey })
    expect(akis.bittiMi()).toBe(true)
    expect(await yapimSayisi(cumle({ his: 'guldur', tur: 'dram' }), { animasyon: false, apiKey })).toEqual({ sayi: 0 })
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('gündem akışı', () => {
  const trend = (kayitlar, ek = () => null) => vi.stubGlobal('fetch', vi.fn(async (url) => {
    const ozel = ek(url)
    if (ozel) return { ok: true, status: 200, json: async () => ozel }
    const no = Number(new URL(url).searchParams.get('page'))
    return { ok: true, status: 200, json: async () => ({ total_pages: 1, results: no === 1 ? kayitlar : [] }) }
  }))
  const film = (id, ek) => ({ id, media_type: 'movie', title: `F${id}`, genre_ids: [80], release_date: '2024-01-01', vote_average: 7, vote_count: 500, ...ek })
  const dizi = (id, ek) => ({ id, media_type: 'tv', name: `D${id}`, genre_ids: [80], first_air_date: '2024-01-01', vote_average: 7, vote_count: 500, ...ek })
  const al = async (ek) => (await gundemAkisi(cumle({ gundem: true, ne: 'ikisi', ...ek }), { animasyon: false, apiKey }).al(30)).kartlar.map(k => k.title)

  it('kişiler atılır, sıra korunur, koşullar yerelde uygulanır', async () => {
    trend([dizi(1), { id: 9, media_type: 'person', name: 'Kişi' }, film(2), dizi(3, { genre_ids: [16] })])
    expect(await al()).toEqual(['D1', 'F2'])
    istekOnbelleginiTemizle()
    expect(await al({ ne: 'film' })).toEqual(['F2'])
  })

  it('ülkede popülerlikle dizi ve film karışır', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => ({ ok: true, status: 200, json: async () => ({
      total_pages: 1, results: url.includes('/discover/tv') ? [{ ...dizi(1), popularity: 5 }] : [{ ...film(2), popularity: 9 }],
    }) })))
    expect(await al({ ulke: 'TR' })).toEqual(['F2', 'D1'])
    expect(fetch.mock.calls.every(([u]) => u.includes('with_origin_country=TR'))).toBe(true)
  })

  it('kelimeye bakan his: yalnız türü tutan filmlerin kelimeleri sorulur', async () => {
    trend([film(11, { genre_ids: [878] }), film(12, { genre_ids: [878] }), film(13, { genre_ids: [35] })],
      url => (url.includes('/movie/11/keywords') ? { keywords: [{ id: 4565 }] } : url.includes('/keywords') ? { keywords: [] } : null))
    expect(await al({ his: 'dusundur', ne: 'film' })).toEqual(['F11'])
  })

  it('platform koşulu sağlayıcı bilgisiyle süzülür', async () => {
    trend([dizi(21), dizi(22)], url => (url.includes('/watch/providers')
      ? { results: { TR: { flatrate: url.includes('/21/') ? [{ provider_id: 8, provider_name: 'Netflix' }] : [] } } } : null))
    expect(await al({ platform: 'Netflix' })).toEqual(['D21'])
  })

  it('Apple TV+ sağlayıcıda görünmez; ağ ya da stüdyo kimliğinden anlaşılır', async () => {
    trend([dizi(31), dizi(32), film(33)], url => (url.includes('/tv/31?') ? { networks: [{ id: 2552 }] }
      : url.includes('/movie/33?') ? { production_companies: [{ id: 194232 }] } : url.includes('/tv/32?') ? { networks: [{ id: 213 }] } : null))
    expect(await al({ platform: 'Apple TV+' })).toEqual(['D31', 'F33'])
  })

  it('kaçış sayısı: liste sonuna gelinmediyse "en az" işaretlenir', async () => {
    const say = () => yapimSayisi(cumle({ gundem: true, ne: 'dizi' }), { animasyon: false, apiKey })
    const sayfali = (sayfa) => vi.stubGlobal('fetch', vi.fn(async (url) => {
      const no = Number(new URL(url).searchParams.get('page'))
      return { ok: true, status: 200, json: async () => ({ total_pages: sayfa, results: Array.from({ length: 20 }, (_, i) => dizi(no * 100 + i)) }) }
    }))
    sayfali(15)
    expect(await say()).toEqual({ sayi: 100, enAz: true })
    istekOnbelleginiTemizle()
    sayfali(2)
    const { sayi, enAz } = await say()
    expect(sayi).toBeGreaterThanOrEqual(40)
    expect(enAz).toBeUndefined()
  })

  it('hiçbir sayfa gelmezse hata döner', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, headers: new Headers() })))
    const { kartlar, hata } = await gundemAkisi(cumle({ gundem: true }), { animasyon: false, apiKey }).al(30)
    expect(kartlar).toEqual([])
    expect(hata).toBeTruthy()
  })
})
