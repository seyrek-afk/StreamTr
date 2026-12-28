import { useEffect, useRef } from 'react'

// Jeton sayfa yüklemesine özgüdür: yenilemeden kalan eski girişle karışırsa geri
// tuşu yeni katmanı kapatmazdı.
const yukleme = Date.now().toString(36)
let sayac = 0

// Açık katmanlar, alttan üste: jeton → { kapatRef, yazildi }.
const acik = new Map()

// back() eşzamansızdır: çağrıldıktan popstate gelene dek tepede görünen giriş gidicidir.
let gidici = null

const tepedeki = () => window.history.state?.streamtrLayer

// Tepede kimsenin sahiplenmediği bir giriş varsa (StrictMode'un çift kurulumu, sayfa
// yenileme) üstüne yazılır; geçmişte "ölü" giriş birikmez. Giriş gidiciyse yazılan da
// onunla giderdi, bu yüzden popstate beklenir.
function girisYaz(jeton) {
  const ust = tepedeki()
  if (ust && ust === gidici) return
  window.history[ust && !acik.has(ust) ? 'replaceState' : 'pushState']({ streamtrLayer: jeton }, '')
  acik.get(jeton).yazildi = true
}

function sahipsiziGeriAl() {
  const ust = tepedeki()
  if (!ust || ust === gidici || acik.has(ust)) return false
  gidici = ust
  window.history.back()
  return true
}

// Varılan girişin üstündeki katmanlar kapanır, altındakiler kalır. Varılan giriş
// sahipsizse (altta kalmış ya da İleri tuşuyla dönülmüş) bir adım daha geri gidilir.
function girisDegisti() {
  gidici = null
  if (sahipsiziGeriAl()) return
  const katmanlar = [...acik]
  const ustundekiler = katmanlar.slice(katmanlar.findIndex(([jeton]) => jeton === tepedeki()) + 1)
  for (const [jeton, { kapatRef, yazildi }] of ustundekiler.reverse()) {
    if (!yazildi) continue
    acik.delete(jeton)
    kapatRef.current?.()
  }
  for (const [jeton, { yazildi }] of acik) if (!yazildi) girisYaz(jeton)
}

// Katman açılmadan da dinlenir: yenilenen sayfanın geçmişinde sahipsiz girişler kalmış olabilir.
if (typeof window !== 'undefined') window.addEventListener('popstate', girisDegisti)

// Açık bir katman (Listem, ayrıntı, arama) tarayıcı geçmişine BİR giriş yazar. Geri
// tuşu/jesti o girişi geri alır ve katman kapanır — site değil. Geçmiş kullanılmadığında
// geri tuşu kullanıcıyı sitenin dışına atıyordu.
//
// Katmanlar yığılabilir (Listem, arama, ayrıntı): geri tuşu yalnız en üsttekini kapatır.
//
// Katman geri tuşu DIŞINDA kapanırsa (X, scrim, seçim) girişi kendimiz geri
// alırız; yoksa bir sonraki geri basışı görünürde hiçbir şey yapmazdı.
// Bu geri alma bir tık ertelenir: React StrictMode geliştirmede efekti
// söküp yeniden kurar; anında back() ikinci kurulumun girişini de yutuyordu.
export function useHistoryLayer(enabled, onClose) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.history?.pushState) return
    const jeton = `katman-${yukleme}-${++sayac}`
    // Tarayıcı geri dönüşte kendi kaydettiği yere kaydırır; o kayıt katman açılıp
    // sayfa başa sarıldıktan sonra alındığı için Listem'den dönen hep en üste
    // düşüyordu. Kaydırma yerini görünümün kendisi bilir.
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    acik.set(jeton, { kapatRef: onCloseRef, yazildi: false })
    girisYaz(jeton)

    return () => {
      acik.delete(jeton)
      setTimeout(sahipsiziGeriAl, 0)
    }
  }, [enabled])
}
