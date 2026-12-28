import { useEffect, useRef } from 'react'
import { ChevronLeft } from 'lucide-react'
import { FARK_ETMEZ, kosulCikar, kosulVarMi, secenekler, YUVALAR, yuvaMetni } from '../../lib/cumle.js'
import { EKLE, eklenebilirYuvalar } from './CumleMetni.jsx'

// Cümledeki sözcüğün seçenekleri. Seçim düğmeleri `aria-pressed` taşır; "bir
// koşul daha" tepsisindekiler henüz seçilmemiş koşulu ekler, durumları yoktur.
//
// tepsi: { sozcuk, yuva }. sozcuk tepsinin açıldığı sözcük, yuva şu an gösterilen;
// uzun listeler (ülke, tür) "bir koşul daha"dan ikinci adımda açılır.
export default function Tepsi({ tepsi, cumle, onSec, onYuva }) {
  const kutuRef = useRef(null)
  const { sozcuk, yuva } = tepsi

  useEffect(() => {
    const kutu = kutuRef.current
    ;(kutu.querySelector('[aria-pressed="true"]') ?? kutu.querySelector('.secenek'))?.focus()
  }, [yuva])

  return (
    <div className="tepsi" id="tepsi" ref={kutuRef}>
      {yuva === EKLE
        ? <KosulEkle cumle={cumle} onSec={onSec} onYuva={onYuva} />
        : (
          <>
            {sozcuk === EKLE && (
              <button type="button" className="secenek secenek-geri" onClick={() => onYuva(EKLE)}>
                <ChevronLeft size={16} aria-hidden="true" /> Geri
              </button>
            )}
            <div className="secenekler" role="group" aria-label={YUVALAR[yuva].ad}>
              {yuvaSecenekleri(yuva, cumle).map(({ deger, metin }) => (
                <button
                  key={metin} type="button" className="secenek"
                  aria-pressed={cumle[yuva] === deger}
                  onClick={() => onSec(yuva, deger)}
                >
                  {metin}
                </button>
              ))}
            </div>
          </>
        )}
    </div>
  )
}

function yuvaSecenekleri(yuva, cumle) {
  const hepsi = secenekler(yuva, cumle)
  if (yuva === 'his') return [{ deger: null, metin: yuvaMetni('his', null) }, ...hepsi]
  if (yuva === 'ne' || !kosulVarMi(cumle, yuva)) return hepsi
  return [{ deger: kosulCikar(cumle, yuva)[yuva], metin: FARK_ETMEZ }, ...hepsi]
}

// Tek düğmelik koşullar (ikinci adıma açılanlar ve gündem) başta, tek satırda
// durur; adları yazılmaz, düğmenin kendisi zaten söylüyor.
function KosulEkle({ cumle, onSec, onYuva }) {
  const tekDugmeli = (y) => YUVALAR[y].uzun || YUVALAR[y].secenekler.length === 1
  const yuvalar = eklenebilirYuvalar(cumle)
  const tekler = yuvalar.filter(tekDugmeli)
  const dugmeler = (yuva) => (YUVALAR[yuva].uzun
    ? <button key={yuva} type="button" className="secenek" onClick={() => onYuva(yuva)}>{YUVALAR[yuva].ad} seç</button>
    : secenekler(yuva, cumle).map(({ deger, metin }) => (
      <button key={metin} type="button" className="secenek" onClick={() => onSec(yuva, deger)}>{metin}</button>
    )))

  return (
    <>
      {tekler.length > 0 && <div className="secenekler">{tekler.map(dugmeler)}</div>}
      {yuvalar.filter(y => !tekDugmeli(y)).map(yuva => (
        <div key={yuva} className="tepsi-grup" role="group" aria-label={YUVALAR[yuva].ad}>
          <span className="tepsi-ad" aria-hidden="true">{YUVALAR[yuva].ad}</span>
          <div className="secenekler">{dugmeler(yuva)}</div>
        </div>
      ))}
    </>
  )
}
