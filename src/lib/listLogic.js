// ── Animasyon tercihi ────────────────────────────────────────────────────────
// Saf yardımcılar. Keşif, raflar ve öneriler aynı kuralı paylaşsın diye
// animasyon tespiti tek yerde yaşar.

export const ANIMATION_GENRE_LABEL = 'Animasyon'
export const ANIMATION_GENRE_ID = 16
export const ANIMATION_PREF_KEY = 'streamtr-animasyon'

const ANIMATION_NORMALIZED = ANIMATION_GENRE_LABEL.toLocaleLowerCase('tr-TR')

export function isAnimation(item) {
  const genres = item?.genres
  if (!Array.isArray(genres) || genres.length === 0) return false
  return genres.some(g =>
    typeof g === 'string' && g.trim().toLocaleLowerCase('tr-TR') === ANIMATION_NORMALIZED)
}

export function withoutAnimation(items) {
  return (items || []).filter(item => !isAnimation(item))
}

export function readShowAnimation() {
  try {
    return localStorage.getItem(ANIMATION_PREF_KEY) === '1'
  } catch {
    return false
  }
}

export function saveShowAnimation(show) {
  try {
    localStorage.setItem(ANIMATION_PREF_KEY, show ? '1' : '0')
    return true
  } catch {
    return false
  }
}
