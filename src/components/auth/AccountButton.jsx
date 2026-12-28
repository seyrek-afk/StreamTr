import { useEffect, useRef, useState } from 'react'
import { LogIn, LogOut, Mail, UserRound, Check } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useTheme } from '../../contexts/ThemeContext.jsx'
import AuthModal from './AuthModal.jsx'

// Hesap menüsü: oturum, renk teması ve animasyon tercihi. Tema ve animasyon
// cihaz tercihidir; giriş yapmamış ziyaretçiye de açıktır.
//
// Sağlayıcıdan gelen profil fotoğrafı bilinçli olarak gösterilmez: dış kaynaklı
// görsel yüklenemediğinde bantta kırık resim kalıyordu. Yerine baş harf.
export default function AccountButton({ animasyon, onAnimasyon, onMenu }) {
  const { user, isAuthed, signOut } = useAuth()
  const { themeId, setThemeId, themes } = useTheme()
  const [modalOpen, setModalOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const ref = useRef(null)
  const dugmeRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setMenuOpen(false) }
    const onEsc = (e) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      dugmeRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', onDoc)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('pointerdown', onDoc)
      document.removeEventListener('keydown', onEsc)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen) return
    onMenu?.(true)
    return () => onMenu?.(false)
  }, [menuOpen, onMenu])

  return (
    <div className="acct" ref={ref}>
      <button
        type="button" className="bant-dugme" ref={dugmeRef}
        onClick={() => setMenuOpen((o) => !o)}
        aria-expanded={menuOpen}
        aria-label={isAuthed ? `Hesap: ${user.name}` : 'Hesap ve ayarlar'}
      >
        <span className="acct-harf" aria-hidden="true">
          {isAuthed && user.name ? user.name.trim().charAt(0).toLocaleUpperCase('tr-TR') : <UserRound size={18} />}
        </span>
      </button>

      {menuOpen && (
        <div className="acct-menu" role="group" aria-label="Hesap ve ayarlar">
          {isAuthed ? (
            <div className="acct-head">
              <p className="acct-head-name">{user.name}</p>
              {user.email && (
                <p className="acct-head-mail">
                  <Mail size={13} aria-hidden="true" /> {user.email}
                </p>
              )}
            </div>
          ) : (
            <button
              type="button" className="acct-item acct-item-primary"
              onClick={() => { setMenuOpen(false); setModalOpen(true) }}
            >
              <LogIn size={16} aria-hidden="true" /> Giriş yap
            </button>
          )}

          <div className="acct-sec" role="group" aria-label="Renk">
            <p className="acct-sec-title" aria-hidden="true">Renk</p>
            {themes.map(t => (
              <button
                key={t.id} type="button" className="acct-item"
                aria-pressed={themeId === t.id}
                // Menü seçimde KAPANMAZ: tema denenerek seçilir.
                onClick={() => setThemeId(t.id)}
              >
                {/* Noktalar temanın kendi paletidir: gösterilen şey etkin tema
                    değil, seçilebilecek başka bir tema. */}
                <span className="acct-theme-dots" aria-hidden="true">
                  {t.preview.map((c, i) => <i key={i} style={{ background: c }} />)}
                </span>
                <span className="acct-item-ad">{t.label}</span>
                {themeId === t.id && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
          </div>

          <div className="acct-sec">
            <button
              type="button" className="acct-item" role="switch"
              aria-checked={animasyon} onClick={() => onAnimasyon(!animasyon)}
            >
              <span className="acct-item-ad">Animasyonları göster</span>
              <span className="anahtar" aria-hidden="true" />
            </button>
          </div>

          {isAuthed && (
            <div className="acct-sec">
              <button type="button" className="acct-item" onClick={() => { setMenuOpen(false); signOut() }}>
                <LogOut size={16} aria-hidden="true" /> Çıkış yap
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hesap değişince form sıfırlanır: önceki kişinin adı ve e-postası kalmasın. */}
      <AuthModal key={user?.id ?? 'oturumsuz'} open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  )
}
