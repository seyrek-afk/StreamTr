import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import BrandMark from '../BrandMark.jsx'
import { useDevice } from '../../contexts/DeviceContext.jsx'
import { useFavorites } from '../../contexts/FavoritesContext.jsx'
import { useBantOlcusu } from '../../hooks/useBantOlcusu.js'
import { katmanAcikMi } from '../../hooks/useKatman.js'
import { kosulVarMi } from '../../lib/cumle.js'
import CumleMetni, { cumleDuzMetni, EKLE } from './CumleMetni.jsx'
import ListemCumlesi, { listemDuzMetni } from './ListemCumlesi.jsx'
import Tepsi from './Tepsi.jsx'

// Uygulamanın tek gezinme ve seçim yüzeyi. Masaüstünde üstte, telefonda altta;
// kaydırınca tek satıra iner (bkz. useBantOlcusu). Bütün hâllerde aynı öğeler
// çizilir: dar hâle geçiş odağı ve açık hesap menüsünü düşürmesin.
export default function Bant({ cumle, onCumle, gorunum, onGorunum, acikListe, onListe, onAra, hesap }) {
  const { isPhone } = useDevice()
  const listeler = useFavorites()
  const [tepsi, setTepsi] = useState(null)
  // Telefonda bant daralınca üst satır gizlenir; hesap menüsü açıkken daralmaz.
  const [hesapAcik, setHesapAcik] = useState(false)
  const { bantRef, dar, yerBoyu, acikTut } = useBantOlcusu({ isPhone, tepsiAcik: tepsi !== null || hesapAcik })
  const hesapMenusu = useCallback((acik) => {
    if (!acik) acikTut(window.scrollY)
    setHesapAcik(acik)
  }, [acikTut])

  const listemde = gorunum === 'listem'
  const tekSatir = isPhone && dar

  // Seçimden sonra sözcüğün düğmesi değişmiş ya da kalkmış olabilir; odak yeni
  // cümle çizildikten sonra taşınır.
  const odakRef = useRef(null)
  useLayoutEffect(() => {
    const hedef = odakRef.current
    if (!hedef) return
    odakRef.current = null
    const bul = (sozcuk) => bantRef.current.querySelector(`[data-sozcuk="${sozcuk}"]`)
    ;(bul(hedef) ?? bul(EKLE) ?? bul('ne') ?? bantRef.current.querySelector('.sozcuk'))?.focus({ preventScroll: true })
  })

  const kapat = () => {
    acikTut(window.scrollY)
    odakRef.current = tepsi.sozcuk
    setTepsi(null)
  }
  const kapatRef = useRef(kapat)
  kapatRef.current = kapat

  const acik = tepsi !== null
  useEffect(() => {
    if (!acik) return
    const disari = (e) => { if (!e.target.closest?.('.cumle, .tepsi')) setTepsi(null) }
    const tus = (e) => { if (e.key === 'Escape' && !katmanAcikMi()) kapatRef.current() }
    document.addEventListener('pointerdown', disari)
    document.addEventListener('keydown', tus)
    return () => {
      document.removeEventListener('pointerdown', disari)
      document.removeEventListener('keydown', tus)
    }
  }, [acik])

  useEffect(() => setTepsi(null), [gorunum])

  const sec = (yuva, deger) => {
    const yeni = { ...cumle, [yuva]: deger }
    odakRef.current = yuva === 'ne' || yuva === 'his' || kosulVarMi(yeni, yuva) ? yuva : EKLE
    setTepsi(null)
    acikTut(0) // cümle değişince sayfa başa döner
    onCumle(yeni)
  }

  const genislet = () => {
    acikTut(window.scrollY)
    odakRef.current = 'ne'
  }

  const ara = (
    <button type="button" className="bant-dugme" onClick={onAra} aria-haspopup="dialog" aria-label="Ara">
      <Search size={20} aria-hidden="true" /> <span className="genis">Ara</span>
    </button>
  )

  return (
    <div className="bant-yer" style={yerBoyu === undefined ? undefined : { height: yerBoyu }}>
      <header className="bant" ref={bantRef} data-dar={dar || undefined}>
        <div className="bant-ust" hidden={tekSatir}>
          <button type="button" className="marka" onClick={() => onGorunum('kesif')}>
            <BrandMark /> <span className="marka-ad">VizyonRadar</span>
          </button>
          <div className="bant-eylem">
            {ara}
            <button type="button" className="bant-dugme" onClick={() => onGorunum(listemde ? 'kesif' : 'listem')}>
              {listemde ? 'Program' : 'Listem'}
            </button>
            {hesap(hesapMenusu)}
          </div>
        </div>

        {listemde
          ? <ListemCumlesi acikListe={acikListe} onListe={onListe} hidden={tekSatir} />
          : (
            <CumleMetni
              cumle={cumle} hidden={tekSatir}
              acikSozcuk={tepsi?.sozcuk}
              onSozcuk={(sozcuk) => (tepsi?.sozcuk === sozcuk ? kapat() : setTepsi({ sozcuk, yuva: sozcuk }))}
            />
          )}

        {tekSatir && (
          <div className="bant-tek">
            <button type="button" className="bant-ozet" aria-expanded={false} onClick={genislet}>
              {listemde ? listemDuzMetni(listeler) : cumleDuzMetni(cumle)}
            </button>
            {ara}
          </div>
        )}

        {tepsi && !listemde && (
          <Tepsi tepsi={tepsi} cumle={cumle} onSec={sec} onYuva={(yuva) => setTepsi(t => ({ ...t, yuva }))} />
        )}
      </header>
    </div>
  )
}
