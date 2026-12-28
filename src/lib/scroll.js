// ── Sayfa kaydırma yardımcıları ──────────────────────────────────────────────
//
// Sayfanın üstünü yalnız masaüstündeki dar cümle bandı örter ve boyu sabittir.
// Bandın o anki boyu ölçülmez: kaydırma başlarken bant hâlâ geniş olabilir ama
// hedefe varıldığında dardır. Telefonda bant alttadır, üstte pay yoktur.

export const DAR_BANT = 56
export const SCROLL_GAP = 8

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches)
  } catch {
    return false
  }
}

export function scrollBehavior() {
  return prefersReducedMotion() ? 'auto' : 'smooth'
}

// Anında: içerik aynı anda değiştiği için yumuşak kaydırma boş sayfada süzülürdü.
export function scrollToTop() {
  if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return
  window.scrollTo(0, 0)
}

export function headerHeight() {
  if (typeof document === 'undefined') return 0
  return document.documentElement.dataset.ff === 'phone' ? 0 : DAR_BANT
}

// Hedefin tepesi başlığın altında ve görünümün üst yarısındaysa yeterince
// görünür sayılır; en üstteyken gereksiz sıçrama olmasın.
export function isTopVisibleBelowHeader(element, offset = headerHeight()) {
  if (!element || typeof window === 'undefined') return false
  const { top } = element.getBoundingClientRect()
  const viewport = window.innerHeight || document.documentElement.clientHeight || 0
  return top >= offset && top <= offset + (viewport - offset) / 2
}

export function scrollBelowHeader(element, { gap = SCROLL_GAP } = {}) {
  if (!element || typeof window === 'undefined' || typeof window.scrollTo !== 'function') return false
  const offset = headerHeight()
  if (isTopVisibleBelowHeader(element, offset)) return false
  const currentY = window.scrollY ?? window.pageYOffset ?? 0
  const top = Math.max(0, Math.round(currentY + element.getBoundingClientRect().top - offset - gap))
  window.scrollTo({ top, behavior: scrollBehavior() })
  return true
}

function nextFrame(callback) {
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const id = window.requestAnimationFrame(callback)
    return () => window.cancelAnimationFrame?.(id)
  }
  const id = setTimeout(callback, 0)
  return () => clearTimeout(id)
}

// Hedef, durum değişikliğiyle aynı anda çizilir; ölçmek için bir kare beklenir.
export function scheduleScrollBelowHeader(getElement, options) {
  return nextFrame(() => scrollBelowHeader(typeof getElement === 'function' ? getElement() : getElement, options))
}
