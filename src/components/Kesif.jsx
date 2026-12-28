import { useRef } from 'react'
import { ChevronDown, Loader, RefreshCw } from 'lucide-react'
import IzgaraBasligi from './IzgaraBasligi.jsx'
import Kart from './Kart.jsx'
import Program from './Program.jsx'
import RailRow from './RailRow.jsx'
import SkeletonGrid from './SkeletonGrid.jsx'
import { useCountryRails } from '../hooks/useCountryRails.js'
import { useKesif } from '../hooks/useKesif.js'
import { usePlatforms } from '../hooks/usePlatforms.js'
import { etkinKosullar, kacisMetni, kosulCikar } from '../lib/cumle.js'
import { scheduleScrollBelowHeader } from '../lib/scroll.js'

const RAF_KUMESI = { dizi: 'diziler', film: 'filmler' }

// Raf küratörlü bir görünümdür; başka bir koşulla çelişir ("Kült Klasikler" +
// son yıllar). Yalnız "ne" ve ülke seçiliyken görünür.
const rafUlkesi = (cumle) =>
  (etkinKosullar(cumle).length === 1 && RAF_KUMESI[cumle.ne] ? cumle.ulke : null)

function UlkeRafi({ raf, onTumu }) {
  return <RailRow title={raf.title} items={usePlatforms(raf.items)} onShowAll={onTumu} />
}

export default function Kesif({ cumle, onCumle, animasyon }) {
  const {
    program, izgara, toplam, yukleniyor, dahaYukleniyor, dahaVar, dahaGoster, hata, yenile, gunBasligi, kacis,
  } = useKesif(cumle, { animasyon })
  const { rails, loading: rafYukleniyor } =
    useCountryRails(RAF_KUMESI[cumle.ne], rafUlkesi(cumle), { hideAnimation: !animasyon })

  const baslikRef = useRef(null)
  const izgaraRef = useRef(null)
  const { gundem, sirala } = cumle
  const turYaz = cumle.ne === 'ikisi'
  const bos = !yukleniyor && !hata && program.length === 0 && izgara.length === 0
  const sayi = toplam.toLocaleString('tr-TR')
  // Raflar ızgaranın üstünde durur; sonradan gelip onu aşağı itmesinler.
  const izgaraBekliyor = yukleniyor || rafYukleniyor
  // Az sonuçta hepsi programdadır: altına boş bir başlık ve sıralama konmaz.
  const hepsiProgramda = !gundem && sirala === 'program' && !izgaraBekliyor && izgara.length === 0 && !dahaVar

  const sirayiDegistir = (yeni) => onCumle({ ...cumle, sirala: yeni })
  const rafinTumu = (degisiklik) => {
    onCumle({ ...cumle, ...degisiklik })
    if (degisiklik.sirala) scheduleScrollBelowHeader(() => izgaraRef.current)
  }
  const kosuluCikar = () => {
    baslikRef.current?.focus({ preventScroll: true })
    onCumle(kosulCikar(cumle, kacis.kosul))
  }

  return (
    <>
      <h1 className="baslik baslik-ana" ref={baslikRef} tabIndex={-1}>
        {bos ? 'Bu cümleye uyan yapım yok' : gunBasligi}
      </h1>
      <p className="yalniz-okuyucu" role="status">
        {yukleniyor || hata ? '' : bos ? 'Bu cümleye uyan yapım yok.' : `${sayi} yapım bulundu.`}
      </p>

      {!gundem && !bos && <Program kartlar={program} yukleniyor={yukleniyor} turYaz={turYaz} />}

      {bos && (
        <div className="bos">
          <p>Koşullar birlikte fazla dar kaldı.</p>
          {kacis && <button type="button" className="btn" onClick={kosuluCikar}>{kacisMetni(cumle, kacis)}</button>}
        </div>
      )}

      {hata && (
        <div className="band band-danger" role="alert">
          <div>
            <p className="band-title">{hata}</p>
            <p className="band-sub">İçerik sunucusuna ulaşılamadı. Bağlantını kontrol edip yeniden dene.</p>
          </div>
          <button type="button" className="btn btn-quiet" onClick={yenile}>
            <RefreshCw size={14} aria-hidden="true" /> Yeniden dene
          </button>
        </div>
      )}

      {rails.map(raf => (
        <UlkeRafi key={raf.key} raf={raf} onTumu={raf.tumu && (() => rafinTumu(raf.tumu))} />
      ))}

      {!bos && !hata && !hepsiProgramda && (
        <section className="izgara" ref={izgaraRef} aria-label="Cümlene uyan yapımlar">
          <IzgaraBasligi
            baslik={gundem ? null : izgaraBekliyor ? 'Cümlene uyan yapımlar' : `Cümlene uyan ${sayi} yapım`}
            sirala={sirala} onSirala={sirayiDegistir} gundem={gundem}
          />
          {izgaraBekliyor ? <SkeletonGrid count={10} /> : (
            <div className="kartlar">
              {izgara.map((item, i) => (
                <Kart
                  key={`${item._mediaType}-${item._tmdbId}`} item={item} turYaz={turYaz}
                  sira={gundem && sirala === 'program' ? i + 1 : undefined}
                />
              ))}
            </div>
          )}
          {dahaVar && !izgaraBekliyor && (
            <button type="button" className="btn btn-quiet daha" onClick={dahaGoster} disabled={dahaYukleniyor}>
              {dahaYukleniyor
                ? <><Loader size={16} className="spin" aria-hidden="true" /> Yükleniyor…</>
                : <><ChevronDown size={16} aria-hidden="true" /> Daha fazla göster</>}
            </button>
          )}
        </section>
      )}
    </>
  )
}
