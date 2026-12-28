import { useState } from 'react'
import { X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useFavorites } from '../contexts/FavoritesContext.jsx'

const ESKI_ADRES = 'streamtr.onrender.com'
const YENI_ADRES = 'vizyonradar.onrender.com'
const KAPALI_ANAHTARI = 'streamtr-tasindik-kapali'

const HESAPTA = 'Listelerin orada da hazır, aynı hesapla giriş yap.'
const TARAYICIDA = 'Listelerin bu tarayıcıda kayıtlı. Taşımak için önce burada giriş yap.'

function kapatilmisMi() {
  try {
    return sessionStorage.getItem(KAPALI_ANAHTARI) !== null
  } catch {
    return false // depo kapalı: şerit görünür, düğmesi yine kapatır
  }
}

function kapatildiYaz() {
  try {
    sessionStorage.setItem(KAPALI_ANAHTARI, '1')
  } catch (e) {
    console.warn('Bildirimin kapatıldığı saklanamadı:', e?.message || e)
  }
}

// Supabase'in sakladığı oturum ya da giriş bağlantısından dönüş. İkisi de yoksa oturum
// sorgusunun cevabı bellidir. Yalnız varlığına bakılır, içeriği okunmaz.
function oturumIziVarMi() {
  if (/[#?&](access_token|code)=/.test(window.location.hash + window.location.search)) return true
  try {
    return Object.keys(localStorage).some(anahtar => /^sb-.+-auth-token$/.test(anahtar))
  } catch {
    return false
  }
}

function Serit({ onKapat }) {
  const { isAuthed, loading } = useAuth()
  const { saved, hazir } = useFavorites()
  const listeVar = saved.length > 0 // "bana göre değil"ler de sayılır
  const [izVar] = useState(oturumIziVarMi)
  // Oturum beklenirken ikinci cümlenin yeri ayrılır; cümle gelince şerit uzamaz.
  const [ayrilan] = useState(() => (listeVar ? TARAYICIDA : izVar ? HESAPTA : null))

  // Yerel liste hesaba taşınmadan "hazır" denmez: bağlantıya hemen basan orada boş liste görürdü.
  const tasiniyor = isAuthed && !hazir
  const cumle = isAuthed ? (hazir ? HESAPTA : null) : listeVar && !(loading && izVar) ? TARAYICIDA : null
  const yer = ayrilan ?? (tasiniyor ? HESAPTA : undefined)

  return (
    <aside className="tasindik" aria-label="Adres değişikliği">
      <div className="tasindik-metin">
        <p>Yeni adresimiz <a href={`https://${YENI_ADRES}`}>{YENI_ADRES}</a></p>
        {(cumle || yer) && (
          <p className="tasindik-not" data-yer={yer}>{cumle && <span>{cumle}</span>}</p>
        )}
      </div>
      <button type="button" className="icon-btn" onClick={onKapat} aria-label="Adres bildirimini kapat">
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  )
}

// Aynı derleme iki adresten sunulur; bildirim yalnız eskisinde çizilir.
export default function TasindikSeridi() {
  const [acik, setAcik] = useState(() => window.location.hostname === ESKI_ADRES && !kapatilmisMi())
  if (!acik) return null
  return (
    <Serit
      onKapat={() => {
        kapatildiYaz()
        setAcik(false)
        document.getElementById('icerik')?.focus({ preventScroll: true })
      }}
    />
  )
}
