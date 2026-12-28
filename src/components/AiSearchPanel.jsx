import { Loader } from 'lucide-react'
import Kart from './Kart.jsx'
import SkeletonGrid from './SkeletonGrid.jsx'

// Serbest metinle arama. Metin düzeltilip yeniden aranabilir; sistemin ne
// anladığı yazılır ki yanlış anladığında kullanıcı cümlesini düzeltebilsin.
export default function AiSearchPanel({ ai }) {
  const { prompt, setPrompt, results, explain, loading, error, source, notice, run } = ai

  const submit = () => { if (prompt.trim() && !loading) run(prompt) }

  return (
    <section className="ai-panel">
      <div className="ai-input-wrap">
        <textarea
          className="ai-input"
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => {
            // Enter gönderir, Shift+Enter yeni satır.
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit() }
          }}
          rows={2}
          maxLength={400}
          aria-label="Ne izlemek istediğini yaz"
        />
        <button className="btn" onClick={submit} disabled={!prompt.trim() || loading}>
          {loading ? <><Loader size={14} className="spin" aria-hidden="true" /> Aranıyor…</> : 'Ara'}
        </button>
      </div>

      {/* Yedeğe düşüldüyse sebebi söylenir: sessizce daha zayıf bir ayrıştırıcıya
          geçmek sonucun yanlış yorumlanmasına yol açardı. */}
      {notice && !loading && <p className="ai-notice">{notice}</p>}

      {explain.length > 0 && (
        <p className="ai-explain">
          {source === 'ai' ? 'Yapay zekânın anladığı' : 'Anladığım'}:{' '}
          {explain.map(e => `${e.label.toLocaleLowerCase('tr-TR')} ${e.value}`).join(', ')}.
        </p>
      )}

      {loading && <SkeletonGrid count={10} />}

      <div role="status">
        {!loading && error && <p className="ai-notice">{error}</p>}
        {!loading && results.length > 0 && <p className="sayi tnum">{results.length} sonuç</p>}
      </div>

      {!loading && results.length > 0 && (
        <div className="kartlar">
          {results.map((item, i) => (
            <Kart key={`${item._mediaType}-${item._tmdbId}-${i}`} item={item} turYaz />
          ))}
        </div>
      )}
    </section>
  )
}
