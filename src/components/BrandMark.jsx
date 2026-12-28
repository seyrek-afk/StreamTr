import { ISARET } from '../lib/favicon.js'

// Marka simgesi: radar. Halka ve iç yay tarama alanı, dolu dilim o an taranan
// yön. Tek renktir (currentColor); bandın mürekkebini alır.
export default function BrandMark({ size = 30 }) {
  const { halka, dilim, yay } = ISARET
  return (
    <svg className="marka-simge" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r={halka.r} fill="none" stroke="currentColor" strokeWidth={halka.kalinlik} />
      <path d={dilim} fill="currentColor" />
      <path d={yay.d} fill="none" stroke="currentColor" strokeWidth={yay.kalinlik} strokeLinecap="round" />
    </svg>
  )
}
