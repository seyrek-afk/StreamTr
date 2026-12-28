import PosterImg from './PosterImg.jsx'
import SaveControls, { durumDugmesi } from './SaveControls.jsx'
import { useAyrintiAc } from '../contexts/AyrintiContext.jsx'
import { useDevice } from '../contexts/DeviceContext.jsx'
import { useFavorites } from '../contexts/FavoritesContext.jsx'
import { puanMetni } from '../lib/cards.js'
import { platformAdi } from '../lib/platforms.js'

const TUR = { film: 'Film', dizi: 'Dizi' }

// Uygulamadaki tek yapım kartı: afiş, ad, yıl, puan, platform ve varsa neden.
// Dokununca ayrıntı açılır.
//   turYaz    karışık listelerde (dizi ve film) türü de yazar
//   raf       yatay raftaki sabit genişlikli kart
//   oncelikli ilk ekrandaki afiş: tembel yüklenmez
//   sira      gündem listesindeki sırası; afişin köşesinde yazar
//   ozet      telefonda programın ilk kartı geniştir, özeti de gösterir
export default function Kart({ item, turYaz = false, raf = false, oncelikli = false, ozet = false, sira, cikiyor = false }) {
  const ayrintiAc = useAyrintiAc()
  const { isPhone } = useDevice()
  const { durum } = useFavorites()
  const kayit = durumDugmesi(durum(item))
  const puan = puanMetni(item.imdbScore)
  const neden = item.neden ?? item._reason
  const kunye = [turYaz && TUR[item.type], item.year].filter(Boolean).join(', ')

  return (
    <article className={`kart${raf ? ' kart-raf' : ''}${cikiyor ? ' cikiyor' : ''}`}>
      <button type="button" className="kart-ac" aria-haspopup="dialog" onClick={() => ayrintiAc(item)}>
        <span className="kart-afis">
          <PosterImg path={item.posterPath} title={item.title} oncelikli={oncelikli} />
          {sira && <span className="kart-sira tnum">{sira}</span>}
          {kayit && (
            <span className="kart-kayit">
              <kayit.Icon size={15} fill="currentColor" aria-hidden="true" />
              <span className="yalniz-okuyucu">{kayit.metin}</span>
            </span>
          )}
        </span>
        <span className="kart-yazi">
          <strong className="kart-ad">{item.title}</strong>
          <span className="kart-kunye tnum">
            {kunye}{kunye && puan && ', '}{puan && <span className="tek-parca">TMDB {puan}</span>}
          </span>
          <span className="kart-platform">{(item.platforms ?? []).map(platformAdi).join(', ')}</span>
          {neden && <span className="kart-neden">{neden}</span>}
          {ozet && item.description && <span className="kart-ozet">{item.description}</span>}
        </span>
      </button>
      {(raf || !isPhone) && <SaveControls item={item} />}
    </article>
  )
}
