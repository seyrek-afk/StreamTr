import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, ChevronLeft } from 'lucide-react'
import DetailBody from './DetailBody.jsx'
import { DURUM_GIZLI } from '../contexts/FavoritesContext.jsx'
import { useDevice } from '../contexts/DeviceContext.jsx'
import { useKatman } from '../hooks/useKatman.js'

// Yapım ayrıntısı katmanı; telefonda alt sayfa olarak çizilir (CSS).
//
// Pencere içinden bir benzer yapıma/filmografi öğesine tıklamak İKİNCİ bir
// pencere açmaz; içerik değişir ve "Geri" ile önceki yapıma dönülür. Telefonun
// geri tuşu her zaman pencerenin tamamını kapatır: öngörülebilir tek kural.
export default function DetailOverlay({ item, onClose }) {
  const [yigin, setYigin] = useState([item])
  const guncel = yigin[yigin.length - 1]
  const onceki = yigin.length > 1 ? yigin[yigin.length - 2] : null

  const { isPhone } = useDevice()
  const katmanRef = useKatman(onClose, { gecmis: isPhone })

  // Yapım değişince yeni içeriği baştan göster
  useEffect(() => { katmanRef.current?.scrollTo?.(0, 0) }, [yigin.length, katmanRef])

  return createPortal(
    <div className="modal-scrim modal-scrim-top" onClick={onClose} ref={katmanRef}>
      <div
        className="modal modal-detail"
        role="dialog" aria-modal="true" aria-label={guncel?.title || 'Ayrıntı'} tabIndex={-1}
        onClick={e => e.stopPropagation()}
      >
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Kapat">
          <X size={18} aria-hidden="true" />
        </button>

        {onceki && (
          <button
            className="btn btn-quiet modal-back"
            onClick={() => setYigin(s => s.slice(0, -1))}
            aria-label={`Geri: ${onceki.title}`}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>{onceki.title}</span>
          </button>
        )}

        {/* key: yapım değişince durum sıfırlanır, eski yapımın verisi sızmaz */}
        <DetailBody
          key={yigin.length}
          item={guncel}
          onMiniClick={(mini) => setYigin(s => [...s, mini])}
          onDurum={(durum) => { if (durum === DURUM_GIZLI) onClose() }}
        />
      </div>
    </div>,
    document.body
  )
}
