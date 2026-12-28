import { ThumbsUp, Heart, Bookmark, EyeOff } from 'lucide-react'
import {
  useFavorites,
  DURUM_YOK, DURUM_BEGENI, DURUM_BAYILMA, DURUM_IZLEME, DURUM_GIZLI,
} from '../contexts/FavoritesContext.jsx'
import { useDevice } from '../contexts/DeviceContext.jsx'

// Yapımın tek durumu olur: düğmeler BİRBİRİNİ DIŞLAR, son seçim kazanır, aynı
// düğmeye yeniden basmak durumu kaldırır (gerekçesi FavoritesContext'te).
const DUGMELER = [
  { durum: DURUM_BEGENI,  Icon: ThumbsUp, metin: 'Beğendim' },
  { durum: DURUM_BAYILMA, Icon: Heart,    metin: 'Bayıldım' },
  { durum: DURUM_IZLEME,  Icon: Bookmark, metin: 'İzleyeceğim' },
  { durum: DURUM_GIZLI,   Icon: EyeOff,   metin: 'Bana göre değil' },
]

export const durumDugmesi = (durum) => DUGMELER.find(d => d.durum === durum)

// yazili: ayrıntıdaki biçim, düğmeler adıyla yazılır. Kartta yalnız simge.
// Dokunmatikte 44 px'lik dört hedef karta sığmaz; "Bana göre değil" orada
// ayrıntıdadır (kart + düğme, iki dokunuş).
export default function SaveControls({ item, yazili = false, onDurum }) {
  const { durum, setDurum } = useFavorites()
  const { isTouch } = useDevice()
  const mevcut = durum(item)
  const gorunen = yazili || !isTouch ? DUGMELER : DUGMELER.filter(d => d.durum !== DURUM_GIZLI)

  return (
    <div className={`kaydet${yazili ? ' kaydet-yazili' : ''}`} role="group" aria-label={`${item.title}: listelerim`}>
      {gorunen.map(({ durum: d, Icon, metin }) => {
        const secili = mevcut === d
        return (
          <button
            key={d}
            type="button"
            className="kaydet-dugme"
            aria-pressed={secili}
            aria-label={yazili ? undefined : metin}
            title={yazili ? undefined : metin}
            onClick={() => { const yeni = secili ? DURUM_YOK : d; setDurum(item, yeni); onDurum?.(yeni) }}
          >
            <Icon size={17} fill={secili && d !== DURUM_GIZLI ? 'currentColor' : 'none'} aria-hidden="true" />
            {yazili && metin}
          </button>
        )
      })}
    </div>
  )
}
