import { BIR_KOSUL_DAHA, CUMLE_BASI, CUMLE_FIILI, etkinKosullar, kalanYuvalar, yuvaMetni } from '../../lib/cumle.js'

// "bir koşul daha" bir yuva değildir ama tepsisi vardır.
export const EKLE = 'ekle'

// His yuvası boşken de cümlede durur; ötekiler yalnız seçilince yazılır.
function yanCumleler(cumle) {
  const secili = etkinKosullar(cumle).filter(k => k.yuva !== 'his')
  return [{ yuva: 'his', metin: yuvaMetni('his', cumle.his) }, ...secili]
}

export const eklenebilirYuvalar = (cumle) => kalanYuvalar(cumle).filter(yuva => yuva !== 'his')

// Telefonun tek satırı. Seçilmemiş his yazılmaz; koşul varsa cümlenin değişmeyen başı da
// düşer, yoksa seçilmiş koşullar satıra sığmıyor.
export function cumleDuzMetni(cumle) {
  const kosullar = etkinKosullar(cumle).map(k => k.metin)
  const ne = yuvaMetni('ne', cumle.ne)
  if (kosullar.length === 0) return `${CUMLE_BASI} ${ne} ${CUMLE_FIILI}.`
  return `${[ne.charAt(0).toLocaleUpperCase('tr-TR') + ne.slice(1), ...kosullar].join(', ')}.`
}

export default function CumleMetni({ cumle, acikSozcuk, onSozcuk, hidden }) {
  const sozcuk = (yuva, metin, sinif = '') => (
    <button
      type="button"
      className={`sozcuk${sinif}`}
      data-sozcuk={yuva}
      aria-expanded={acikSozcuk === yuva}
      aria-controls={acikSozcuk === yuva ? 'tepsi' : undefined}
      onClick={() => onSozcuk(yuva)}
    >
      {metin}
    </button>
  )
  const parcalar = yanCumleler(cumle)

  return (
    <p className="cumle" hidden={hidden}>
      {CUMLE_BASI} {sozcuk('ne', yuvaMetni('ne', cumle.ne))} {CUMLE_FIILI},{' '}
      {parcalar.map(({ yuva, metin }, i) => (
        <span key={yuva} className={yuva === 'his' && !cumle.his && parcalar.length > 1 ? 'bos-his' : undefined}>
          <span className="tek-parca">{sozcuk(yuva, metin)}{i < parcalar.length - 1 ? ',' : '.'}</span>{' '}
        </span>
      ))}
      {eklenebilirYuvalar(cumle).length > 0 && sozcuk(EKLE, BIR_KOSUL_DAHA, ' sozcuk-ekle')}
    </p>
  )
}
