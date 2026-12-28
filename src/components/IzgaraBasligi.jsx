import { SIRALAMALAR } from '../lib/cumle.js'

// Gündemde günlük program yoktur; varsayılan sıra haftanın trend sırasıdır.
const siraMetni = (s, gundem) => (gundem && s.deger === 'program' ? 'Gündem sırası' : s.metin)

export default function IzgaraBasligi({ baslik, sirala, onSirala, gundem }) {
  return (
    <div className="bas">
      {baslik && <h2 className="baslik">{baslik}</h2>}
      <div className="secenekler" role="group" aria-label="Sıralama">
        {SIRALAMALAR.map(s => (
          <button
            key={s.deger} type="button" className="secenek"
            aria-pressed={sirala === s.deger} onClick={() => onSirala(s.deger)}
          >
            {siraMetni(s, gundem)}
          </button>
        ))}
      </div>
    </div>
  )
}
