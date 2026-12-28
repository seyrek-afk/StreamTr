// ── Cümle bandının rengi ─────────────────────────────────────────────────────
// His seçiliyse bandın rengi hissin rengidir, yoksa temanın vurgusu. Mürekkep
// elle eşlenmez, karşıtlığa göre seçilir; 5 tema + 8 his testle zorlanır.

export const HIS_RENKLERI = {
  guldur:   '#ffc21a',
  isit:     '#ff9d7d',
  aglat:    '#7fb2ff',
  eski:     '#dcb766',
  dusundur: '#35c4b0',
  buyule:   '#b794ff',
  sars:     '#ff7fb0',
  ger:      '#f0694f',
}

const MUREKKEPLER = ['#1a1020', '#ffffff']
export const ESIK = 4.5
const PAY = 0.1

const kanallar = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const hexe = (rgb) => '#' + rgb.map(k => Math.round(k).toString(16).padStart(2, '0')).join('')

function parlaklik(hex) {
  const [r, g, b] = kanallar(hex).map(k => {
    const c = k / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function karsitlik(a, b) {
  const [koyu, acik] = [parlaklik(a), parlaklik(b)].sort((x, y) => x - y)
  return (acik + 0.05) / (koyu + 0.05)
}

export function karistir(ust, alt, oran) {
  const a = kanallar(alt)
  return hexe(kanallar(ust).map((k, i) => k * oran + a[i] * (1 - oran)))
}

// Eşiği geçen en güçlü oran; soluk yazı da üzerine gelinen zemin de okunur kalsın.
function enUygun(oranlar, uret, olc) {
  return oranlar.map(uret).find(renk => olc(renk) >= ESIK + PAY)
}

export function bantRenkleri(his, tema) {
  const bant = HIS_RENKLERI[his] ?? tema.css['--accent'].toLowerCase()
  const murekkep = MUREKKEPLER.reduce((a, b) => (karsitlik(b, bant) > karsitlik(a, bant) ? b : a))
  return {
    bant,
    murekkep,
    soluk: enUygun([0.78, 0.84, 0.9, 0.95], o => karistir(murekkep, bant, o), r => karsitlik(r, bant)) ?? murekkep,
    ustunde: enUygun([0.14, 0.1, 0.06, 0.03], o => karistir(murekkep, bant, o), r => karsitlik(murekkep, r)) ?? bant,
  }
}

export function temaRenginiYaz(renk) {
  let meta = document.querySelector('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = renk
}

export function bandiBoya({ bant, murekkep, soluk, ustunde }) {
  const stil = document.documentElement.style
  stil.setProperty('--bant', bant)
  stil.setProperty('--bant-murekkep', murekkep)
  stil.setProperty('--bant-soluk', soluk)
  stil.setProperty('--bant-ustunde', ustunde)
  temaRenginiYaz(bant)
}
