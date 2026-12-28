import { useEffect, useState } from 'react'
import { adlariGetir, adlariYerlestir, okunmazBaslik } from '../lib/latinBaslik.js'
import { platformKey } from '../lib/platforms.js'

// Kart listesindeki okunmaz başlıkları (bkz. lib/latinBaslik.js) İngilizce adla değiştirir.
export function useLatinBaslik(items) {
  const [, tetikle] = useState(0)
  const anahtarlar = (items || []).filter(i => okunmazBaslik(i?.title)).map(platformKey).join('|')

  useEffect(() => {
    if (!anahtarlar) return
    const ctrl = new AbortController()
    adlariGetir(items, {
      signal: ctrl.signal,
      geldi: () => { if (!ctrl.signal.aborted) tetikle(n => n + 1) },
    })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anahtarlar])

  return adlariYerlestir(items)
}
