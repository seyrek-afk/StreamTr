import { createContext, useContext, useState, useEffect } from 'react'
import { THEMES, DEFAULT_THEME_ID, LEGACY_THEME_IDS } from '../constants/index.js'
import { applyFavicon } from '../lib/favicon.js'

const ThemeContext = createContext(null)

function initialThemeId() {
  try {
    const saved = localStorage.getItem('streamtr-theme')
    return LEGACY_THEME_IDS[saved] || saved || DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID // depo kapalı
  }
}

// Tema cihaz tercihidir, hesaba bağlı değildir. Bandın rengini ve tarayıcı
// çubuğunu App boyar (bkz. lib/bant.js): ikisi seçili hisse de bağlı.
export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState(initialThemeId)
  const theme = THEMES.find(t => t.id === themeId) || THEMES[0]

  useEffect(() => {
    const root = document.documentElement
    Object.entries(theme.css).forEach(([key, val]) => {
      root.style.setProperty(key, val)
    })
    document.body.style.background = theme.css['--bg']
    try {
      localStorage.setItem('streamtr-theme', themeId)
    } catch (e) {
      console.warn('Tema tercihi saklanamadı:', e?.message || e)
    }
    applyFavicon(theme)
  }, [theme, themeId])

  return (
    <ThemeContext.Provider value={{ themeId, setThemeId, theme, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
