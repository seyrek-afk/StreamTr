import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase.js'

const AuthContext = createContext(null)

// Supabase kullanıcı nesnesini sade bir profile çevirir.
function mapUser(u) {
  if (!u) return null
  const m = u.user_metadata || {}
  const first = (m.first_name || m.given_name || '').trim()
  const last  = (m.last_name  || m.family_name || '').trim()
  const full  = [first, last].filter(Boolean).join(' ').trim() ||
    (m.full_name || m.name || '').trim()
  const email = u.email || m.email || null
  return {
    id:        u.id,
    email,
    firstName: first || null,
    lastName:  last  || null,
    name:      full || (email ? email.split('@')[0] : 'Kullanıcı'),
    // avatarUrl BİLİNÇLİ OLARAK taşınmıyor: arayüzde profil fotoğrafı
    // gösterilmiyor (bkz. AccountButton). Kullanılmayan bir alanı taşımak,
    // ileride birinin onu "hazır veri" sanıp göstermesini davet ederdi.
    provider:  u.app_metadata?.provider || 'email',
  }
}

// AuthProvider dışında (ör. testlerde) kullanılırsa güvenli varsayılan döner.
const EMPTY_AUTH = {
  user: null,
  loading: false,
  configured: false,
  isAuthed: false,
  sendEmailCode: async () => { throw new Error('Giriş yapılandırılmamış.') },
  verifyEmailCode: async () => { throw new Error('Giriş yapılandırılmamış.') },
  googleSignIn: async () => { throw new Error('Giriş yapılandırılmamış.') },
  signOut: async () => {},
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  // Oturum her yenilendiğinde artar: kopuk ağda gidemeyen işler yeniden denensin.
  const [yenilemeNo, setYenilemeNo] = useState(0)

  // Açılışta mevcut oturumu oku + oturum değişimlerini dinle.
  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return }
    let alive = true
    let sub = null

    // İstemci tembel iner (bkz. lib/supabase.js): ilk boyama kütüphaneyi
    // beklemez. Oturum gelene dek loading=true kalır; arayüz "giriş yok"
    // değil "bakılıyor" gösterir.
    getSupabase().then(sb => {
      if (!alive) return
      if (!sb) { setLoading(false); return }

      sb.auth.getSession().then(({ data, error }) => {
        if (!alive) return
        // Süresi dolan oturum kopuk ağda yenilenemedi: bu çıkış değildir. "Bakılıyor"
        // sürer, istemci ağ dönünce kendisi yeniler ve TOKEN_REFRESHED gelir. Çıkış
        // sayılsaydı bu sırada verilen kararlar yerel listeye yazılıp kaybolurdu.
        if (error?.name === 'AuthRetryableFetchError') return
        setUser(mapUser(data?.session?.user))
        setLoading(false)
      }).catch(e => {
        console.warn('Oturum okunamadı:', e?.message || e)
        if (alive) setLoading(false)
      })

      sub = sb.auth.onAuthStateChange((event, session) => {
        // Yenileme hatasını "oturum yok" diye bildirir; açılışın cevabı getSession'da.
        if (event === 'INITIAL_SESSION') return
        if (event === 'TOKEN_REFRESHED') setYenilemeNo(n => n + 1)
        setUser(mapUser(session?.user))
        setLoading(false)
      }).data
    })

    return () => { alive = false; sub?.subscription?.unsubscribe?.() }
  }, [])

  // Ad + e-posta ile tek kullanımlık kod/sihirli link gönder.
  const sendEmailCode = useCallback(async ({ email, firstName, lastName }) => {
    const sb = await getSupabase()
    if (!sb) throw new Error('Giriş yapılandırılmamış.')
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: window.location.origin,
        data: {
          first_name: (firstName || '').trim() || null,
          last_name:  (lastName  || '').trim() || null,
        },
      },
    })
    if (error) throw new Error(error.message)
  }, [])

  // E-postadaki 6 haneli kodu doğrula → oturum açılır.
  const verifyEmailCode = useCallback(async ({ email, code, firstName, lastName }) => {
    const sb = await getSupabase()
    if (!sb) throw new Error('Giriş yapılandırılmamış.')
    const { data, error } = await sb.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    })
    if (error) throw new Error(error.message)
    // İsim verildiyse ve hesapta yoksa profili güncelle (mevcut kullanıcılar için).
    const meta = data?.user?.user_metadata || {}
    if ((firstName || lastName) && !meta.first_name && !meta.last_name) {
      await sb.auth.updateUser({
        data: {
          first_name: (firstName || '').trim() || null,
          last_name:  (lastName  || '').trim() || null,
        },
      }).catch(() => {})
    }
    setUser(mapUser(data?.user))
    return mapUser(data?.user)
  }, [])

  // Google ile giriş — Supabase OAuth (tam sayfa yönlendirme).
  const googleSignIn = useCallback(async () => {
    const sb = await getSupabase()
    if (!sb) throw new Error('Giriş yapılandırılmamış.')
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) throw new Error(error.message)
  }, [])

  const signOut = useCallback(async () => {
    const sb = await getSupabase()
    if (!sb) return
    // Kütüphane ağ hatasında oturumu cihazda bırakıyor: ortak bilgisayarda çıkan
    // kişi sayfa yenilenince geri gelirdi. Yerel kayıt her durumda silinir.
    const { error } = await sb.auth.signOut().catch(e => ({ error: e })) ?? {}
    if (error) {
      console.warn('Sunucuda oturum kapatılamadı, cihazdaki kayıt siliniyor:', error.message)
      try { localStorage.removeItem(sb.auth.storageKey) } catch { /* depo kapalı: saklı oturum da yok */ }
    }
    setUser(null)
  }, [])

  const value = {
    user,
    loading,
    yenilemeNo,
    configured: isSupabaseConfigured,
    isAuthed: !!user,
    sendEmailCode,
    verifyEmailCode,
    googleSignIn,
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext) || EMPTY_AUTH
}
