import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DAR_BANT } from '../lib/scroll.js'

// Telefonda eşikler ayrı: tek eşik, parmak tam sınırda dururken bandı titretirdi.
const TELEFON_DARAL = 96
const TELEFON_ACIL = 24
const ELLE_ACIK_PAYI = 48

// Bandın geniş/dar kararı ve ölçüsü.
//
// Masaüstünde tepsi bandın ölçüsüne girmez (CSS'te mutlak konumlu). Dar bant
// `position: fixed` olur, akıştaki yeri tam yüksekliği
// tutmayı sürdürür (yerBoyu): sayfa boyu değişmediği için içerik zıplamaz,
// karar da kendi kendini tetikleyip aç/kapa döngüsüne giremez.
// Telefonda bant zaten altta sabittir; içerik altındaki pay (--bant-tam) dar
// hâlde de tam yüksekliktir.
export function useBantOlcusu({ isPhone, tepsiAcik }) {
  const bantRef = useRef(null)
  const tamRef = useRef(0)
  const [kaymis, setKaymis] = useState(false)
  // Telefonda dar satıra dokunup açan kullanıcının o anki kaydırma konumu.
  const [elleAcik, setElleAcik] = useState(null)

  const dar = kaymis && !(isPhone && (tepsiAcik || elleAcik !== null))
  const durumRef = useRef(null)
  durumRef.current = { dar, isPhone, tepsiAcik }

  const olc = useCallback(() => {
    const boy = bantRef.current?.offsetHeight ?? 0
    const { dar, isPhone, tepsiAcik } = durumRef.current
    const stil = document.documentElement.style
    if (!dar && !(isPhone && tepsiAcik)) {
      tamRef.current = boy
      stil.setProperty('--bant-tam', `${boy}px`)
    }
    stil.setProperty('--bant-simdi', `${boy}px`)
  }, [])

  useLayoutEffect(olc, [olc, dar, isPhone, tepsiAcik])

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const gozcu = new ResizeObserver(olc)
    gozcu.observe(bantRef.current)
    return () => gozcu.disconnect()
  }, [olc])

  useEffect(() => {
    const bak = () => {
      const y = window.scrollY
      // Üstünde "taşındık" şeridi varken bant sayfanın tepesinde başlamaz.
      const bandinYeri = bantRef.current.parentElement.offsetTop
      setKaymis(onceki => (isPhone
        ? y > (onceki ? TELEFON_ACIL : TELEFON_DARAL)
        : tamRef.current > DAR_BANT && y > bandinYeri + tamRef.current - DAR_BANT))
      setElleAcik(k => (k !== null && Math.abs(y - k) > ELLE_ACIK_PAYI ? null : k))
    }
    bak()
    window.addEventListener('scroll', bak, { passive: true })
    return () => window.removeEventListener('scroll', bak)
  }, [isPhone])

  return {
    bantRef,
    dar,
    yerBoyu: dar && !isPhone ? tamRef.current : undefined,
    acikTut: setElleAcik,
  }
}
