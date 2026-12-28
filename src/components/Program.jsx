import Kart from './Kart.jsx'
import SkeletonGrid from './SkeletonGrid.jsx'

// İlk satır iki kabukta da ilk ekrandadır; afişleri tembel yüklenmez.
const ILK_SATIR = 5

export default function Program({ kartlar, yukleniyor, turYaz }) {
  if (kartlar.length === 0) return yukleniyor ? <SkeletonGrid count={10} program /> : null
  return (
    <div className="kartlar program">
      {kartlar.map((item, i) => (
        <Kart
          key={`${item._mediaType}-${item._tmdbId}`}
          item={item} turYaz={turYaz} oncelikli={i < ILK_SATIR} ozet={i === 0}
        />
      ))}
    </div>
  )
}
