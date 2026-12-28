import { useState } from 'react'
import { Film } from 'lucide-react'
import { POSTER_GRADIENTS } from '../constants/index.js'

const adres = (boy, path) => `https://image.tmdb.org/t/p/${boy}${path}`

// Poster yoksa başlıktan türetilen sabit bir degrade + film ikonu gösterilir.
// alt="" bilinçli: başlık zaten kartın kendi etiketinde okunuyor, ekran
// okuyucuya iki kez söylemenin faydası yok.
// size: tek boy (küçük kutular). Verilmezse tarayıcı iki kart boyundan seçer.
export default function PosterImg({ path, title, size, oncelikli = false }) {
  const [err, setErr]       = useState(false)
  const [loaded, setLoaded] = useState(false)

  const idx = title ? Math.abs(title.charCodeAt(0) + (title.charCodeAt(1) || 0)) % POSTER_GRADIENTS.length : 0
  const [c1, c2] = POSTER_GRADIENTS[idx]
  const zemin = { background: `linear-gradient(160deg, ${c1} 0%, ${c2} 100%)` }

  if (!path || err) {
    return (
      <span className="poster-fallback" style={zemin}>
        <Film size={20} aria-hidden="true" />
        <span>{(title || '').substring(0, 24)}</span>
      </span>
    )
  }

  return (
    <span className="poster-img" style={zemin}>
      <img
        src={adres(size ?? 'w342', path)}
        srcSet={size ? undefined : `${adres('w185', path)} 185w, ${adres('w342', path)} 342w`}
        sizes={size ? undefined : '(max-width: 719px) 31vw, 230px'}
        alt=""
        loading={oncelikli ? 'eager' : 'lazy'}
        fetchpriority={oncelikli ? 'high' : undefined}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setErr(true)}
        style={{ opacity: loaded ? 1 : 0 }}
      />
    </span>
  )
}
