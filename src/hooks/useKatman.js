import { useEffect, useRef, useState } from 'react'
import { useHistoryLayer } from './useHistoryLayer.js'

// Açık katmanlar, alttan üste. Yalnız en üstteki etkileşim alır: altındakiler ve
// sayfa `inert` olur, Escape bir seferde bir katman kapatır.
const yigin = []

function uygula() {
  const kok = document.getElementById('root')
  if (kok) kok.inert = yigin.length > 0
  yigin.forEach((katman, i) => { if (katman.current) katman.current.inert = i < yigin.length - 1 })
  document.body.style.overflow = yigin.length > 0 ? 'hidden' : ''
}

// Tam ekran katman davranışı (arama, ayrıntı): kaydırma kilidi, odak, Escape ve
// `gecmis` ise tarayıcı geri tuşu. Dönen ref katmanın en dış öğesine verilir.
export function useKatman(onKapat, { gecmis = false } = {}) {
  const ref = useRef(null)
  const kapatRef = useRef(onKapat)
  kapatRef.current = onKapat
  // Çizim sırasında okunur: efekt çalışana dek autoFocus odağı katmana taşımış olur.
  const [acan] = useState(() => document.activeElement)
  useHistoryLayer(gecmis, onKapat)

  useEffect(() => {
    yigin.push(ref)
    uygula()
    const kutu = ref.current
    if (!kutu?.contains(document.activeElement)) {
      (kutu?.querySelector('[role="dialog"]') ?? kutu)?.focus({ preventScroll: true })
    }
    const tus = (e) => { if (e.key === 'Escape' && yigin.at(-1) === ref) kapatRef.current() }
    document.addEventListener('keydown', tus)
    return () => {
      document.removeEventListener('keydown', tus)
      yigin.splice(yigin.indexOf(ref), 1)
      uygula()
      // Açan öğe listeden düşmüş olabilir ("Bana göre değil", seçilen arama önerisi);
      // odak alttaki katmanda, katman yoksa içerikte kalsın.
      const hedef = acan?.isConnected && acan !== document.body && !acan.closest('[inert]')
        ? acan
        : yigin.at(-1)?.current ?? document.getElementById('icerik')
      hedef?.focus({ preventScroll: true })
    }
  }, [acan])

  return ref
}

export const katmanAcikMi = () => yigin.length > 0
