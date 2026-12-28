import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import Kart from './Kart.jsx'
import RailRow from './RailRow.jsx'
import SkeletonGrid from './SkeletonGrid.jsx'
import { useFavorites } from '../contexts/FavoritesContext.jsx'
import { useCikisAnimasyonu } from '../hooks/useCikisAnimasyonu.js'
import { useLatinBaslik } from '../hooks/useLatinBaslik.js'
import { usePlatforms } from '../hooks/usePlatforms.js'
import { useRecommendations } from '../hooks/useRecommendations.js'
import { withoutAnimation } from '../lib/listLogic.js'
import { platformAdi } from '../lib/platforms.js'
import { titleKeys } from '../lib/recommend.js'

const TURLER = [
  { deger: null,   metin: 'Tümü' },
  { deger: 'dizi', metin: 'Dizi' },
  { deger: 'film', metin: 'Film' },
]

// Boş raf çizilmez ama ÇIKIŞ SIRASINDA çizilmeye devam eder: son öğe de
// ayrılırken rafın aniden yok olması, kartın kaybolmasını görmeyi engellerdi.
function Raf({ baslik, items, onTumu }) {
  const { gorunen, cikanAnahtarlar } = useCikisAnimasyonu(items)
  if (gorunen.length === 0) return null
  return <RailRow title={baslik} items={gorunen} onShowAll={onTumu} cikanlar={cikanAnahtarlar} turYaz />
}

// Platform seçenekleri kullanıcının kendi kayıtlarından türer: yalnız gerçekten
// sahip oldukları, sayısıyla.
function platformSayilari(kayitlar) {
  const sayilar = new Map()
  for (const kayit of kayitlar) {
    for (const p of new Set(kayit.platforms ?? [])) sayilar.set(p, (sayilar.get(p) ?? 0) + 1)
  }
  return [...sayilar].sort((a, b) => b[1] - a[1])
}

const degistir = (liste, deger) => (liste.includes(deger) ? liste.filter(x => x !== deger) : [...liste, deger])

const useZengin = (items) => useLatinBaslik(usePlatforms(items))

export default function Listem({ acikListe, onListe, animasyon, onAnimasyon }) {
  const { saved, liked, loved, watchlist, tohum, count } = useFavorites()
  // `saved` "bana göre değil"leri de taşır; hepsi öneriden çıkarılır. Başlıklar da
  // geçer: eski yerel kayıt TMDB sürümünü anahtarla yakalayamaz.
  const { recommendations, loading, error } = useRecommendations(
    tohum, saved.map(f => f.key), saved.flatMap(titleKeys), { hideAnimation: !animasyon }
  )

  const bayildiklarim = useZengin(loved)
  const begendiklerim = useZengin(liked)
  const izleyeceklerim = useZengin(watchlist)
  const tumOneriler = usePlatforms(recommendations)
  const oneriler = animasyon ? tumOneriler : withoutAnimation(tumOneriler)

  const [tur, setTur] = useState(null)
  const [yayinda, setYayinda] = useState(false)
  const [platformlar, setPlatformlar] = useState([])
  const sayilar = platformSayilari([...bayildiklarim, ...begendiklerim, ...izleyeceklerim])
  // Kayıtlardan düşen platform seçili kalsaydı listeler sessizce boşalırdı.
  const gecerli = platformlar.filter(p => sayilar.some(([ad]) => ad === p))

  const suz = (items) => items.filter(it =>
    (!tur || !it.type || it.type === tur) &&
    (!yayinda || (it.platforms ?? []).length > 0) &&
    (gecerli.length === 0 || (it.platforms ?? []).some(p => gecerli.includes(p))))

  const listeler = {
    oneriler:  { baslik: 'Bana özel öneriler', items: suz(oneriler) },
    loved:     { baslik: 'Bayıldıklarım',      items: suz(bayildiklarim) },
    liked:     { baslik: 'Beğendiklerim',      items: suz(begendiklerim) },
    watchlist: { baslik: 'İzleyeceklerim',     items: suz(izleyeceklerim) },
  }
  const acik = listeler[acikListe]

  // Açık liste tümden boşalınca (son kayıt kaldırıldı) raflara dönülür.
  const kaynaklar = { oneriler, loved, liked, watchlist }
  const tukendi = Boolean(acikListe) && kaynaklar[acikListe].length === 0
  useEffect(() => { if (tukendi) onListe(null) }, [tukendi, onListe])

  if (count === 0 && recommendations.length === 0) {
    return (
      <div className="bos">
        <h1 className="baslik baslik-ana">Listem</h1>
        <p>
          Bir yapıma dokun ve <b>Beğendim</b>, <b>Bayıldım</b> ya da <b>İzleyeceğim</b> de; hepsi burada
          birikir. Öneriler beğenilerine bakarak çıkar.
        </p>
      </div>
    )
  }

  return (
    <>
      <h1 className={acik ? 'baslik baslik-ana' : 'yalniz-okuyucu'}>{acik ? acik.baslik : 'Listem'}</h1>

      <div className="suzgec">
        <div className="secenekler" role="group" aria-label="İçerik türü">
          {TURLER.map(t => (
            <button key={t.metin} type="button" className="secenek" aria-pressed={tur === t.deger} onClick={() => setTur(t.deger)}>
              {t.metin}
            </button>
          ))}
        </div>
        <div className="secenekler" role="group" aria-label="Platform">
          <button type="button" className="secenek" aria-pressed={yayinda} onClick={() => setYayinda(v => !v)}>
            Yayında
          </button>
          {sayilar.map(([p, n]) => (
            <button
              key={p} type="button" className="secenek"
              aria-pressed={gecerli.includes(p)} onClick={() => setPlatformlar(degistir(gecerli, p))}
            >
              {platformAdi(p)} <span className="secenek-sayi tnum">{n}</span>
            </button>
          ))}
        </div>
      </div>

      {acik ? (
        <>
          <button type="button" className="btn btn-quiet geri" onClick={() => onListe(null)}>
            <ChevronLeft size={16} aria-hidden="true" /> Bütün listelerim
          </button>
          {acik.items.length === 0
            ? <p className="muted-note">Bu seçime uygun kayıt yok.</p>
            : (
              <div className="kartlar">
                {acik.items.map((item, i) => <Kart key={item.key ?? `${item._tmdbId}-${i}`} item={item} turYaz />)}
              </div>
            )}
        </>
      ) : (
        <>
          {loading && oneriler.length === 0 && <SkeletonGrid count={5} />}
          {!loading && oneriler.length === 0 && count > 0 && (
            <p className="muted-note">
              {error || (tumOneriler.length > 0
                ? 'Önerilerin şu an yalnız animasyon yapımlardan oluşuyor; animasyonlar gizli.'
                : 'Beğenilerine uygun yeni öneri bulunamadı. Birkaç yapım daha beğen.')}
              {!error && tumOneriler.length > 0 && (
                <> <button type="button" className="link-btn" onClick={() => onAnimasyon(true)}>Animasyonları göster</button></>
              )}
            </p>
          )}
          {Object.entries(listeler).map(([ad, { baslik, items }]) => (
            <Raf key={ad} baslik={baslik} items={items} onTumu={() => onListe(ad)} />
          ))}
        </>
      )}
    </>
  )
}
