import { createContext, useCallback, useContext, useState } from 'react'
import DetailOverlay from '../components/DetailOverlay.jsx'

// Yapım ayrıntısı uygulamada tek katmandır; hangi listeden açılırsa açılsın
// kart yalnız "bunu aç" der. Kart listeden düşse de katman yaşar.
const AyrintiContext = createContext(() => {})

export function AyrintiProvider({ children }) {
  const [item, setItem] = useState(null)
  const kapat = useCallback(() => setItem(null), [])
  return (
    <AyrintiContext.Provider value={setItem}>
      {children}
      {item && <DetailOverlay item={item} onClose={kapat} />}
    </AyrintiContext.Provider>
  )
}

export const useAyrintiAc = () => useContext(AyrintiContext)
