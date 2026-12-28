import { useFavorites } from '../../contexts/FavoritesContext.jsx'

const BOS = 'Listelerin henüz boş.'

const PARCALAR = [
  { liste: 'loved',     ad: 'yapıma', fiil: 'bayıldın' },
  { liste: 'liked',     ad: 'yapımı', fiil: 'beğendin' },
  { liste: 'watchlist', ad: 'yapım',  fiil: 'seni bekliyor' },
]

const doluParcalar = (listeler) =>
  PARCALAR.map(p => ({ ...p, sayi: listeler[p.liste].length })).filter(p => p.sayi > 0)

export function listemDuzMetni(listeler) {
  const parcalar = doluParcalar(listeler)
  return parcalar.length ? `${parcalar.map(p => `${p.sayi} ${p.ad} ${p.fiil}`).join(', ')}.` : BOS
}

// "7 yapıma bayıldın, 14 yapımı beğendin, 5 yapım seni bekliyor." Altı çizili
// parça o listeyi açar, yeniden dokunmak raflara döner.
export default function ListemCumlesi({ acikListe, onListe, hidden }) {
  const parcalar = doluParcalar(useFavorites())
  if (parcalar.length === 0) return <p className="cumle" hidden={hidden}>{BOS}</p>
  return (
    <p className="cumle" hidden={hidden}>
      {parcalar.map(({ liste, sayi, ad, fiil }, i) => (
        <span key={liste}>
          <span className="listem-parca"><button
            type="button" className="sozcuk" data-sozcuk={liste}
            aria-pressed={acikListe === liste}
            onClick={() => onListe(acikListe === liste ? null : liste)}
          >
            {sayi} {ad}
          </button>{' '}
          <span className="tek-parca">{fiil}{i < parcalar.length - 1 ? ',' : '.'}</span></span>
          {i < parcalar.length - 1 && ' '}
        </span>
      ))}
    </p>
  )
}
