import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, RefreshCw, Sparkles } from 'lucide-react'
import AiSearchPanel from './AiSearchPanel.jsx'
import { SearchField, SuggestionList } from './SearchBar.jsx'
import { useAyrintiAc } from '../contexts/AyrintiContext.jsx'
import { useDevice } from '../contexts/DeviceContext.jsx'
import { useAiSearch } from '../hooks/useAiSearch.js'
import { useKatman } from '../hooks/useKatman.js'
import { useSearch } from '../hooks/useSearch.js'
import { EXAMPLE_PROMPTS } from '../lib/aiQuery.js'

// Arama, iki kabukta da tam ekran katmandır. Aynı kutu iki iş görür: ad yazılınca
// öneriler gelir, "Bunu tarif olarak ara" yazılanı serbest metin aramasına verir.
// Metin modele yalnız o satıra (ya da bir örneğe) dokunulunca gider.
export default function AramaKatmani({ onKapat }) {
  const { isPhone } = useDevice()
  const katmanRef = useKatman(onKapat, { gecmis: isPhone })
  const ayrintiAc = useAyrintiAc()
  const search = useSearch()
  const ai = useAiSearch()
  const [tarifle, setTarifle] = useState(false)

  const { query, suggestions, suggesting, correctedFrom, selectedItem, detailLoading, detailError, noApiKey } = search

  // Seçilen yapım ayrıntıda açılır; altta aynı aramanın önerileri kalır ki
  // ayrıntı kapanınca başka bir sonuca bakılabilsin.
  const yazilanRef = useRef('')
  const { handleQueryChange } = search
  useEffect(() => {
    if (!selectedItem) return
    ayrintiAc(selectedItem)
    handleQueryChange(yazilanRef.current)
  }, [selectedItem, ayrintiAc, handleQueryChange])

  const { clearSuggestions } = search
  const { clear: tarifiBirak } = ai
  useEffect(() => () => { clearSuggestions(); tarifiBirak() }, [clearSuggestions, tarifiBirak])

  const tarifAra = (metin) => {
    clearSuggestions()
    ai.setPrompt(metin)
    ai.run(metin)
    setTarifle(true)
  }

  return createPortal(
    <div className="arama" ref={katmanRef} role="dialog" aria-modal="true" aria-label="Ara" tabIndex={-1}>
      <div className="arama-ust">
        <button className="icon-btn" onClick={tarifle ? () => setTarifle(false) : onKapat} aria-label={tarifle ? 'Ad aramasına dön' : 'Aramayı kapat'}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        {tarifle ? <h1 className="baslik">Tarif ederek ara</h1> : <SearchField search={search} />}
      </div>

      <div className="arama-govde">
        {tarifle ? <AiSearchPanel ai={ai} /> : (
          <div className="arama-sutun">
            {query.trim().length > 1 && (
              <button type="button" className="tarif-satiri" onClick={() => tarifAra(query)}>
                <Sparkles size={18} aria-hidden="true" />
                <span><b>Bunu tarif olarak ara</b><span className="tarif-metin">{query}</span></span>
              </button>
            )}

            {noApiKey && <p className="muted-note">TMDB anahtarı tanımlı değil; arama çalışmaz.</p>}
            {detailLoading && <p className="muted-note" role="status">“{query}” yükleniyor…</p>}
            {detailError && !detailLoading && (
              <div className="band band-danger" role="alert">
                <p className="band-title">{detailError}</p>
                <button className="btn btn-quiet" onClick={search.retryDetail}>
                  <RefreshCw size={14} aria-hidden="true" /> Yeniden dene
                </button>
              </div>
            )}

            {suggestions.length > 0 && !detailLoading && (
              <SuggestionList
                suggestions={suggestions} correctedFrom={correctedFrom} query={query}
                onSelect={(oneri) => { yazilanRef.current = query; search.selectSuggestion(oneri) }}
              />
            )}
            {suggestions.length === 0 && !detailLoading && !detailError && query && (
              <p className="muted-note" role="status">
                {suggesting ? 'Aranıyor…' : query.trim().length > 1 && 'Bu adla bir yapım görünmüyor.'}
              </p>
            )}

            {!query && (
              <>
                <p className="muted-note">Film ya da dizi adı yaz. Adını bilmiyorsan ne istediğini tarif et:</p>
                <div className="secenekler">
                  {EXAMPLE_PROMPTS.map(ornek => (
                    <button key={ornek} type="button" className="ornek" onClick={() => tarifAra(ornek)}>{ornek}</button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
