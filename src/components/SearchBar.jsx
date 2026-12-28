import { Search, X, Loader, Star } from 'lucide-react'
import PosterImg from './PosterImg.jsx'
import { puanMetni } from '../lib/cards.js'
import { shouldShowOriginal } from '../lib/searchMatch.js'

export function SearchField({ search }) {
  const { query, suggesting, detailLoading, handleQueryChange, clearSearch } = search

  return (
    <div className={`search-field${query ? ' search-field-on' : ''}`}>
      <span className="search-icon">
        {suggesting || detailLoading
          ? <Loader size={18} className="spin" aria-hidden="true" />
          : <Search size={18} aria-hidden="true" />}
      </span>

      <input
        className="search-input"
        type="search"
        value={query}
        maxLength={200}
        aria-label="Film veya dizi ara"
        onChange={e => handleQueryChange(e.target.value)}
        placeholder="Film veya dizi ara…"
        autoFocus
        enterKeyHint="search"
      />

      {query && (
        <button className="icon-btn" onClick={clearSearch} aria-label="Aramayı temizle">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function SuggestionList({ suggestions, correctedFrom, query, onSelect }) {
  return (
    <>
      {/* Yazım hatası kurtarma: sessizce başka bir şey aramak yerine ne
          yaptığımızı söyler. */}
      {correctedFrom && (
        <p className="search-correction">
          “{query}” için sonuç yok. <b>“{correctedFrom}”</b> sonuçları gösteriliyor.
        </p>
      )}
      <ul className="search-list" aria-label="Öneriler">
        {suggestions.map(s => (
          <li key={s.id}>
            <button className="search-suggest-item" onClick={() => onSelect(s)}>
              {/* Küçük poster: aynı adlı yapımları metinden önce gözle ayırır. */}
              <span className="search-suggest-thumb">
                <PosterImg path={s.posterPath} title={s.title} size="w92" />
              </span>
              <span className="search-suggest-body">
                <span className="search-suggest-main">
                  <span className="search-suggest-title">{s.title}</span>
                  {/* TMDB tr-TR'de "Inception"ı "Başlangıç" olarak döndürür; yalnız
                      yerelleştirilmiş ad, aranan yapımı tanımayı engelliyordu. */}
                  {shouldShowOriginal(s.title, s.originalTitle) && (
                    <span className="search-suggest-orig">{s.originalTitle}</span>
                  )}
                </span>
                <span className="search-suggest-meta">
                  {[s.mediaType === 'movie' ? 'Film' : 'Dizi', s.year, s.origin].filter(Boolean).join(', ')}
                  {s.score != null && (
                    <span className="search-suggest-score tnum">
                      <Star size={12} fill="currentColor" aria-hidden="true" /> TMDB {puanMetni(s.score)}
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
