import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import AccountButton from './components/auth/AccountButton.jsx'
import AltBilgi from './components/AltBilgi.jsx'
import AramaKatmani from './components/AramaKatmani.jsx'
import Bant from './components/bant/Bant.jsx'
import Kesif from './components/Kesif.jsx'
import Listem from './components/Listem.jsx'
import UndoToast from './components/UndoToast.jsx'
import { AyrintiProvider } from './contexts/AyrintiContext.jsx'
import { useDevice } from './contexts/DeviceContext.jsx'
import { useTheme } from './contexts/ThemeContext.jsx'
import { useHistoryLayer } from './hooks/useHistoryLayer.js'
import { bandiBoya, bantRenkleri } from './lib/bant.js'
import { ilkCumle, neYaz } from './lib/cumle.js'
import { readShowAnimation, saveShowAnimation } from './lib/listLogic.js'
import { scrollToTop } from './lib/scroll.js'

export default function App() {
  const { isPhone } = useDevice()
  const { theme } = useTheme()

  const [cumle, setCumle] = useState(ilkCumle)
  const [gorunum, setGorunum] = useState('kesif')
  const [acikListe, setAcikListe] = useState(null)
  const [aramaAcik, setAramaAcik] = useState(false)
  // İçerik tercihi, koşul değil: cihazda kalır, cümlede yazmaz.
  const [animasyon, setAnimasyon] = useState(readShowAnimation)
  const listemde = gorunum === 'listem'

  const cumleyiDegistir = (yeni) => {
    if (yeni.ne !== cumle.ne) neYaz(yeni.ne)
    setCumle(yeni)
    // Yalnız sıralama değiştiyse kullanıcı ızgaraya bakıyordur, yerinde kalır.
    if (yeni.sirala === cumle.sirala) scrollToTop()
  }

  const animasyonuDegistir = (goster) => {
    setAnimasyon(goster)
    saveShowAnimation(goster)
  }

  // ── Görünüm ────────────────────────────────────────────────────────────────
  // İki görünüm de ağaçta kalır: yüklenmiş ızgara ve kaydırma yeri Listem'e gidip
  // dönünce kaybolmasın. Listem ilk açılışına kadar kurulmaz, öneri istekleri
  // ilk yüklemeyi yavaşlatmasın.
  const [listemKuruldu, setListemKuruldu] = useState(false)
  const kesifKonumuRef = useRef(0)
  const gorunumeGec = useCallback((yeni) => {
    if (yeni === 'listem') {
      kesifKonumuRef.current = window.scrollY
      setListemKuruldu(true)
    }
    setAcikListe(null)
    setGorunum(yeni)
  }, [])

  const ilkRef = useRef(true)
  useLayoutEffect(() => {
    if (ilkRef.current) { ilkRef.current = false; return }
    window.scrollTo(0, listemde ? 0 : kesifKonumuRef.current)
  }, [listemde])

  useHistoryLayer(isPhone && listemde, () => gorunumeGec('kesif'))

  const listeyiAc = useCallback((liste) => { setAcikListe(liste); scrollToTop() }, [])
  const markayaDon = (yeni) => (yeni === gorunum ? scrollToTop() : gorunumeGec(yeni))

  // ── Bant rengi ─────────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    bandiBoya(bantRenkleri(listemde ? null : cumle.his, theme))
  }, [cumle.his, listemde, theme])

  return (
    <AyrintiProvider>
      <div className="kabuk">
        <Bant
          cumle={cumle} onCumle={cumleyiDegistir}
          gorunum={gorunum} onGorunum={markayaDon}
          acikListe={acikListe} onListe={listeyiAc}
          onAra={() => setAramaAcik(true)}
          hesap={(onMenu) => <AccountButton animasyon={animasyon} onAnimasyon={animasyonuDegistir} onMenu={onMenu} />}
        />
        <main className="icerik" id="icerik" tabIndex={-1}>
          <div hidden={listemde}>
            <Kesif cumle={cumle} onCumle={cumleyiDegistir} animasyon={animasyon} />
          </div>
          {listemKuruldu && (
            <div hidden={!listemde}>
              <Listem acikListe={acikListe} onListe={listeyiAc} animasyon={animasyon} onAnimasyon={animasyonuDegistir} />
            </div>
          )}
        </main>
        <AltBilgi />
      </div>
      {aramaAcik && <AramaKatmani onKapat={() => setAramaAcik(false)} />}
      <UndoToast />
    </AyrintiProvider>
  )
}
