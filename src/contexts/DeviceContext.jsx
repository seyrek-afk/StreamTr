import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useFormFactor } from '../hooks/useFormFactor.js'

// Cihaz bağlamı: tek karar, iki tüketici.
//
// Karar yalnız `useFormFactor`tan gelir; kullanıcıya sorulmaz. <html
// data-ff="phone" data-input="touch"> olarak köke yazılır. Böylece:
//   CSS   [data-ff="phone"] .x { … }      → biçimsel farklar
//   React const { isPhone } = useDevice()  → yapısal farklar
// İkisi AYNI karara bakar; ortam sorgusunu bir de CSS'te tekrar etmek iki
// mekanizmanın birbirinden kopmasına yol açardı.

// Kaldırılan "Görünüm" ayarının kaydı: okunmaz, silinir.
const ESKI_GORUNUM_KAYDI = 'streamtr-gorunum'

const DeviceContext = createContext(null)

// Geliştirme kolaylığı: ?ff=phone|desktop kararı zorlar ve SAKLANMAZ.
// Yalnız DEV derlemesinde okunur; üretimde URL parametresi yerleşimi değiştirmez.
function readUrlForce() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null
  const p = new URLSearchParams(window.location.search).get('ff')
  return p === 'phone' || p === 'desktop' ? p : null
}

export function DeviceProvider({ children }) {
  const detected = useFormFactor()
  const [urlForce] = useState(readUrlForce)
  const formFactor = urlForce || detected.formFactor

  useEffect(() => {
    try {
      localStorage.removeItem(ESKI_GORUNUM_KAYDI)
    } catch (e) {
      console.warn('Eski görünüm kaydı silinemedi:', e?.message || e)
    }
  }, [])

  // useLayoutEffect: öznitelik ilk boyamadan ÖNCE yazılır. useEffect ile ilk kare
  // kararsız çiziliyor, ikinci karede [data-ff] kuralları devreye girip sayfayı
  // birkaç piksel kaydırıyordu (CLS'e sayılır).
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.ff = formFactor
    root.dataset.input = detected.input
    if (detected.installed) root.dataset.installed = 'true'
    else delete root.dataset.installed
  }, [formFactor, detected.input, detected.installed])

  const value = useMemo(() => ({
    formFactor,
    input: detected.input,
    installed: detected.installed,
    isPhone: formFactor === 'phone',
    isTouch: detected.input === 'touch',
  }), [formFactor, detected])

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>
}

// Sağlayıcısız kullanım (yalıtılmış bileşen testleri) masaüstüye düşer;
// bileşenler bağlam yok diye patlamaz.
const FALLBACK = { formFactor: 'desktop', input: 'pointer', installed: false, isPhone: false, isTouch: false }

export const useDevice = () => useContext(DeviceContext) ?? FALLBACK
