import { describe, it, expect, afterEach } from 'vitest'
import {
  bant, dinlenmeSuresi, gunBasligi, gunNo, gununSayfalari, NEDENLER, programPenceresi, programSec, yakinlik,
} from '../lib/program.js'
import { favKey } from '../lib/kayit.js'

describe('gün', () => {
  const TZ = process.env.TZ
  afterEach(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ })

  it('05.00\'te döner', () => {
    const dun = gunNo(new Date(2026, 11, 27, 23, 0))
    expect(gunNo(new Date(2026, 11, 28, 0, 30))).toBe(dun)
    expect(gunNo(new Date(2026, 11, 28, 4, 59, 59))).toBe(dun)
    expect(gunNo(new Date(2026, 11, 28, 5, 0))).toBe(dun + 1)
  })

  it('yıl sonunda bir gün ilerler, başlık yeni yılı gösterir', () => {
    const son = gunNo(new Date(2026, 11, 31, 12))
    expect(gunNo(new Date(2027, 0, 1, 4, 0))).toBe(son)
    expect(gunNo(new Date(2027, 0, 1, 5, 0))).toBe(son + 1)
    expect(gunBasligi(son)).toBe('31 Aralık Perşembe programı')
    expect(gunBasligi(son + 1)).toBe('1 Ocak Cuma programı')
  })

  it('başlık programın günüdür: gece 03.00\'te hâlâ dün', () => {
    expect(gunBasligi(gunNo(new Date(2026, 11, 28, 3, 0)))).toBe('27 Aralık Pazar programı')
  })

  it('yaz ve kış saati geçişinde gün atlamaz, tekrarlanmaz', () => {
    process.env.TZ = 'Europe/Berlin'
    // Saat gerçekten 23 ve 25 saatlik günler üretiyor mu? Üretmiyorsa test boşa geçer.
    const saat = (ay, gun) => (new Date(2026, ay, gun + 1) - new Date(2026, ay, gun)) / 3_600_000
    expect([saat(2, 29), saat(9, 25)]).toEqual([23, 25])
    for (const [ay, gun] of [[2, 28], [9, 24]]) {
      const nolar = [0, 1, 2, 3].map(i => gunNo(new Date(2026, ay, gun + i, 5, 0)))
      expect(nolar).toEqual([0, 1, 2, 3].map(i => nolar[0] + i))
      expect(gunNo(new Date(2026, ay, gun + 1, 4, 59))).toBe(nolar[0])
    }
  })
})

describe('günün sayfaları', () => {
  it('her dilimden bir sayfa gelir', () => {
    for (let gun = 20_000; gun < 20_060; gun++) {
      const sayfalar = gununSayfalari(39, gun, 'tv')
      expect(sayfalar).toHaveLength(5)
      const sinirlar = [0, 7, 15, 23, 31, 39]
      sayfalar.forEach((s, d) => {
        expect(s).toBeGreaterThan(sinirlar[d])
        expect(s).toBeLessThanOrEqual(sinirlar[d + 1])
      })
    }
  })

  it('dilim bitmeden sayfa tekrarlanmaz, döngüde hepsi gelir', () => {
    const boylar = [7, 8, 8, 8, 8]
    boylar.forEach((boy, d) => {
      const gelen = Array.from({ length: boy }, (_, i) => gununSayfalari(39, 20_814 + i, 'tv')[d])
      expect(new Set(gelen).size).toBe(boy)
    })
  })

  it('küçük havuz tümüyle gelir, boş havuzda sayfa yok', () => {
    expect(gununSayfalari(5, 20_814, 'x')).toEqual([1, 2, 3, 4, 5])
    expect(gununSayfalari(2, 20_814, 'x')).toEqual([1, 2])
    expect(gununSayfalari(0, 20_814, 'x')).toEqual([])
  })

  it('ülke havuzunun yalnız üst yarısı programa girer', () => {
    expect(programPenceresi(39, false)).toBe(39)
    expect(programPenceresi(10, true)).toBe(5)
    expect(programPenceresi(34, true)).toBe(17)
    expect(programPenceresi(500, true)).toBe(25)
    expect(programPenceresi(3, true)).toBe(3)
  })
})

// ── Seçim ─────────────────────────────────────────────────────────────────────
const kart = (id, ek = {}) => ({
  title: `Yapım ${String.fromCharCode(65 + (id % 26))}${id}x`, year: '2020', genres: ['Suç'],
  _tmdbId: id, _mediaType: 'tv', _voteAvg: 7.5 + (id % 15) / 10, _voteCount: 2000, ...ek,
})
const havuz = (n, ek) => Array.from({ length: n }, (_, i) => kart(i + 1, typeof ek === 'function' ? ek(i) : ek))
const sec = (ek) => programSec({ kartlar: havuz(100), gun: 20_814, anahtar: 'a', havuz: 769, ...ek })
const kimlikler = (program) => program.map(k => k._tmdbId)

describe('program seçimi', () => {
  it('iki kaynaktan birden gelen yapım programda bir kez yer alır', () => {
    // Dar havuzda seri sınırı gevşer; kopyayı yalnız kimlik eler.
    const kartlar = havuz(6)
    const anahtarlar = sec({ kartlar: [...kartlar, ...kartlar.map(k => ({ ...k }))], havuz: 12 }).map(favKey)
    expect(anahtarlar).toHaveLength(6)
    expect(new Set(anahtarlar).size).toBe(6)
  })

  it('aynı gün aynı, ertesi gün farklı', () => {
    expect(kimlikler(sec())).toEqual(kimlikler(sec()))
    expect(kimlikler(sec())).toHaveLength(10)
    expect(kimlikler(sec({ gun: 20_815 }))).not.toEqual(kimlikler(sec()))
  })

  it('kartların geliş sırasından etkilenmez', () => {
    expect(kimlikler(sec({ kartlar: havuz(100).reverse() }))).toEqual(kimlikler(sec()))
  })

  it('favori yoksa etiket yok', () => {
    expect(sec().every(k => !('neden' in k))).toBe(true)
  })

  it('profil varken 6 yakın, 3 komşu, 1 sürpriz; etiket kartın kendi bandıdır', () => {
    const profil = { suc: 0.6, gizem: 0.2, komedi: 0.05, dram: 0.15 }
    const turler = [['Suç'], ['Gizem'], ['Komedi']]
    const program = sec({ profil, kartlar: havuz(99, i => ({ genres: turler[i % 3] })) })
    const say = (n) => program.filter(k => k.neden === n).length
    expect([say('Zevkine yakın'), say('Komşu tür'), say('Sürpriz')]).toEqual([6, 3, 1])
    for (const k of program) expect(k.neden).toBe(NEDENLER[bant(yakinlik(k, profil))])
  })

  it('bant eksikse komşusundan dolar ama etiket yalan söylemez', () => {
    const program = sec({ profil: { suc: 1 }, kartlar: havuz(50, { genres: ['Komedi'] }) })
    expect(program).toHaveLength(10)
    expect(program.every(k => k.neden === 'Sürpriz')).toBe(true)
  })

  it('yalnız dram olan yapıma "Zevkine yakın" denmez', () => {
    expect(bant(yakinlik({ genres: ['Dram'] }, { dram: 1 }))).toBe('komsu')
  })

  it('listedeki ve gizlenen yapım programa girmez', () => {
    const haric = new Set(kimlikler(sec()))
    expect(kimlikler(sec({ haricMi: k => haric.has(k._tmdbId) })).some(id => haric.has(id))).toBe(false)
  })

  it('aynı seriden bir yapım girer', () => {
    const seri = Array.from({ length: 5 }, (_, i) => kart(500 + i, { title: `Yıldız Savaşları: Bölüm ${i}`, _voteAvg: 9.9 }))
    const program = sec({ kartlar: [...havuz(60), ...seri] })
    expect(program.filter(k => k.title.startsWith('Yıldız'))).toHaveLength(1)
  })

  it('dizi ya da film cümlesini tek medya doldurmaz', () => {
    const program = sec({ kartlar: havuz(100, i => (i % 2 ? { _mediaType: 'movie', _voteAvg: 7 } : { _voteAvg: 9 })) })
    expect(program.filter(k => k._mediaType === 'movie').length).toBeGreaterThanOrEqual(4)
  })
})

describe('dinlenme', () => {
  it('14 gün; küçük havuzda kısalır', () => {
    expect([769, 150, 149, 62, 20, 10, 3, 0].map(dinlenmeSuresi)).toEqual([14, 14, 13, 5, 1, 0, 0, 0])
  })

  const gosterilen = (gunOnce) => Object.fromEntries(sec().map(k => [favKey(k), [null, 20_814 - gunOnce]]))

  it('14 gün içinde gösterilen girmez, 15. gün girebilir', () => {
    const ilk = kimlikler(sec())
    const ortak = (gosterim) => kimlikler(sec({ gosterim })).filter(id => ilk.includes(id)).length
    expect(ortak(gosterilen(1))).toBe(0)
    expect(ortak(gosterilen(14))).toBe(0)
    expect(ortak(gosterilen(15))).toBe(10)
  })

  it('bugün başka cümlede gösterilmiş olmak engel değil, ama önceki gösterimi unutturmaz', () => {
    const ilk = kimlikler(sec())
    expect(kimlikler(sec({ gosterim: gosterilen(0) }))).toEqual(ilk)
    const ikiKez = Object.fromEntries(sec().map(k => [favKey(k), [20_812, 20_814]]))
    expect(kimlikler(sec({ gosterim: ikiKez })).some(id => ilk.includes(id))).toBe(false)
  })

  it('havuz tükenirse program boşalmaz: en uzun süredir dinlenen döner', () => {
    const kartlar = havuz(12)
    const gosterim = Object.fromEntries(kartlar.map((k, i) => [favKey(k), [null, 20_814 - (i < 10 ? 9 : 1)]]))
    const program = kimlikler(sec({ kartlar, gosterim, havuz: 769 }))
    expect(program.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('14 günlük sıra: 7 gün içinde tekrar yok', () => {
    const son = new Map()
    let gosterim = {}
    for (let gun = 20_814; gun < 20_828; gun++) {
      for (const k of programSec({ kartlar: havuz(200), gun, anahtar: 'a', havuz: 200, gosterim })) {
        expect(son.has(favKey(k))).toBe(false)
        son.set(favKey(k), gun)
      }
      gosterim = Object.fromEntries([...son].map(([a, g]) => [a, [null, g]]))
    }
    expect(son.size).toBe(140)
  })
})
