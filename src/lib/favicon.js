// Sekme simgesi temanın rengini izler. public/favicon.svg yalnız JS yüklenene
// kadarki varsayılandır (Neon Siber).

import { bantRenkleri } from './bant.js'

// Marka simgesinin geometrisi, 32'lik kutuda. Bant, sekme simgesi ve PNG'ler buradan çizilir.
export const ISARET = {
  halka: { r: 13.7, kalinlik: 2.6 },
  dilim: 'M16 16 16 2.5A13.5 13.5 0 0 1 27.7 9.25z',
  yay: { d: 'M22.1 17.6A6.3 6.3 0 1 1 14.4 9.9', kalinlik: 2.4 },
}

// Karo bandın rengi, işaret bandın mürekkebi: sekmede de aynı ikili görünür.
export function faviconSvg(theme) {
  const { bant, murekkep } = bantRenkleri(null, theme)
  const { halka, dilim, yay } = ISARET
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    + `<rect width="32" height="32" rx="7" fill="${bant}"/>`
    + `<g transform="translate(16 16) scale(0.75) translate(-16 -16)" fill="none" stroke="${murekkep}">`
    + `<circle cx="16" cy="16" r="${halka.r}" stroke-width="${halka.kalinlik}"/>`
    + `<path d="${dilim}" fill="${murekkep}" stroke="none"/>`
    + `<path d="${yay.d}" stroke-width="${yay.kalinlik}" stroke-linecap="round"/></g></svg>`
}

export function applyFavicon(theme) {
  let link = document.querySelector('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.type = 'image/svg+xml'
  link.href = `data:image/svg+xml,${encodeURIComponent(faviconSvg(theme))}`
}
