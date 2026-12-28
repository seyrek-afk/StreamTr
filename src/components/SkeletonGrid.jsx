// İskelet, gerçek kartın geometrisini taklit eder: veri gelince düzen zıplamasın.
export default function SkeletonGrid({ count = 10, program = false }) {
  return (
    <div className={`kartlar${program ? ' program' : ''}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="kart iskelet">
          <div className="kart-ac">
            <span className="kart-afis" />
            <span className="kart-yazi"><i /><i /><i /></span>
          </div>
        </div>
      ))}
    </div>
  )
}
