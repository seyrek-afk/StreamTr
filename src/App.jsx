import { useState, useEffect, useRef } from 'react'
import {
  RefreshCw, ChevronDown, ChevronLeft, Loader, Sparkles, AlertTriangle,
  Tv, Film, Flame, Star, SearchX, Heart, Search, SlidersHorizontal, X,
} from 'lucide-react'
import { PLATFORMS, TR_PLATFORMS, TABS, GENRES } from './constants/index.js'
import { COUNTRIES, countryLabel, countryContentTitle } from './constants/countries.js'
import { useStreamData, dataKey } from './hooks/useStreamData.js'
import { useSearch }     from './hooks/useSearch.js'
import { useRecommendations } from './hooks/useRecommendations.js'
import { titleKeys } from './lib/recommend.js'
import { useCountryRails } from './hooks/useCountryRails.js'
import { usePlatforms } from './hooks/usePlatforms.js'
import { useCikisAnimasyonu } from './hooks/useCikisAnimasyonu.js'
import { useAiSearch } from './hooks/useAiSearch.js'
import { useFavorites } from './contexts/FavoritesContext.jsx'
import ContentCard  from './components/ContentCard.jsx'
import FilterBar, { AnimationToggle } from './components/FilterBar.jsx'
import Dropdown     from './components/Dropdown.jsx'
import RailRow      from './components/RailRow.jsx'
import Segmented    from './components/Segmented.jsx'
import HeroSlider   from './components/HeroSlider.jsx'
import UndoToast    from './components/UndoToast.jsx'
import SkeletonGrid, { HeroSkeleton } from './components/SkeletonGrid.jsx'
import { SearchField, SearchResult } from './components/SearchBar.jsx'
import AiSearchPanel from './components/AiSearchPanel.jsx'
import AccountButton from './components/auth/AccountButton.jsx'
import BrandMark from './components/BrandMark.jsx'
import BottomNav from './components/mobile/BottomNav.jsx'
import FilterSheet, { FilterSection, ChipGroup } from './components/mobile/FilterSheet.jsx'
import SearchOverlay from './components/mobile/SearchOverlay.jsx'
import { useTheme } from './contexts/ThemeContext.jsx'
import { useDevice } from './contexts/DeviceContext.jsx'
import {
  withoutAnimation, readShowAnimation, saveShowAnimation,
  effectiveSort, makeComparator, ANIMATION_GENRE_LABEL,
} from './lib/listLogic.js'
import { scheduleScrollBelowHeader, scrollToTop } from './lib/scroll.js'

// Sekme ikonları lucide'dan gelir; TABS verisi yalnız anahtarı taşır (emoji yok).
const TAB_ICON = { tv: Tv, film: Film, flame: Flame, star: Star }

// Yıl gruplaması — en yeni yıla (anchor) göre dinamik aralıklar, en eskiler sabit on yıllıklar.
// anchor=2026 → 2026 · 2024–2025 · 2020–2023 · 2010–2019 · 2000–2009 · 2000 öncesi.
// Yalnızca veride karşılığı olan gruplar üretilir (boş grup gösterilmez).
function buildYearBuckets(years) {
  const nums = (years || []).map(Number).filter((n) => Number.isFinite(n))
  if (nums.length === 0) return []
  const a = Math.max(...nums)
  const raw = [
    [a, a],
    [Math.max(2020, a - 2), a - 1],
    [2020, a - 3],
    [2010, 2019],
    [2000, 2009],
    [-Infinity, 1999],
  ]
  return raw
    .filter(([min, max]) => min <= max && nums.some((n) => n >= min && n <= max))
    .map(([min, max]) => ({
      key: min === -Infinity ? `lt-${max}` : `${min}-${max}`,
      label: min === -Infinity ? '2000 öncesi' : min === max ? `${min}` : `${min}–${max}`,
      min,
      max,
    }))
}

// Mercekte kısayol olarak sabitlenen ülke. Uygulamanın kimliği bu.
const HOME_COUNTRY = 'TR'

// Bana Özel rafı — çıkış animasyonu kanca gerektirdiği için ayrı bileşen:
// kancalar döngü içinde çağrılamaz.
//
// Boş raf çizilmez ama ÇIKIŞ SIRASINDA çizilmeye devam eder: son öğe de
// ayrılırken rafın aniden yok olması, kartın kaybolmasını görmeyi engellerdi.
function SoRaf({ baslik, items, onShowAll }) {
  const { gorunen, cikanAnahtarlar } = useCikisAnimasyonu(items)
  if (gorunen.length === 0) return null
  return (
    <RailRow title={baslik} items={gorunen} onShowAll={onShowAll} cikanlar={cikanAnahtarlar} />
  )
}

export default function App() {
  const [tab,             setTab]            = useState('diziler')
  // null = Dünya merceği. 'TR' = Yerli. Diğer kodlar = ülke merceği.
  const [country,         setCountry]        = useState(null)
  const [selectedGenres,  setSelectedGenres] = useState([])
  const [platform,        setPlatform]       = useState('Tümü')
  const [sortBy,          setSortBy]         = useState('default')
  const [trOnly,          setTrOnly]         = useState(false)
  const [selectedYears,   setSelectedYears]  = useState([])
  const [mediaType,       setMediaType]      = useState('all')
  const [aiOpen,          setAiOpen]         = useState(false)
  // İçerik tercihi (filtre değil): varsayılan gizli, cihazda kalıcı. Filtre
  // sayacına ve "Temizle"ye girmez — girseydi animasyonu açan kullanıcı için
  // vitrin ve raflar kalıcı olarak gizlenirdi.
  const [showAnimation, setShowAnimationState] = useState(readShowAnimation)
  const setShowAnimation = (next) => {
    const value = Boolean(next)
    setShowAnimationState(value)
    saveShowAnimation(value)
  }

  // Telefon kabuğu: filtreler alt sayfada, arama tam ekran katmanda.
  const { isPhone } = useDevice()
  const [filterOpen, setFilterOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  const {
    data, loading, loadingMore, error,
    visible, hasMore, enriching,
    fetchTab, showMore, retry,
  } = useStreamData({ hideAnimation: !showAnimation })

  const search = useSearch()
  const ai     = useAiSearch()

  const { saved, liked, loved, watchlist } = useFavorites()
  const { designId } = useTheme()
  const isSanaOzel = tab === 'sanaozel'

  // Öneri motoruna yalnız BEĞENİ kayıtları tohum olarak girer; Bayıldıklarım
  // iki kat ağırlıkla. İzleyeceklerim girdi DEĞİL — henüz izlenmedi, beğeni
  // sinyali sayılamaz — ama zaten listede olduğu için sonuçtan çıkarılır.
  const oneriTohumu = [
    ...loved.map(f => ({ ...f, _w: 2 })),
    ...liked.map(f => ({ ...f, _w: 1 })),
  ]
  const kayitliAnahtarlar = saved.map(f => f.key)
  // Başlıklar da geçer: mock'tan kaydedilen yapım başlıkla anahtarlanır, TMDB
  // sürümü anahtarla yakalanamaz.
  const kayitliBasliklar = saved.flatMap(titleKeys)
  const { recommendations, loading: recLoading, error: recError } =
    useRecommendations(oneriTohumu, kayitliAnahtarlar, kayitliBasliklar, { hideAnimation: !showAnimation })

  // "Tümünü gör" ile açılan liste (null = raf görünümü)
  const [acikListe, setAcikListe] = useState(null)
  useEffect(() => { if (!isSanaOzel) setAcikListe(null) }, [isSanaOzel])

  // Veri (ülke, sekme) ikilisiyle anahtarlanır; her mercek kendi önbelleğini korur.
  const dk = dataKey(country, tab)

  useEffect(() => { if (tab !== 'sanaozel') fetchTab(dk) }, [dk, showAnimation])

  // Sekme değişiminde sosyal sıralama sadece trend'de geçerlidir
  useEffect(() => {
    if (tab !== 'trend' && sortBy === 'social') setSortBy('default')
  }, [tab, sortBy])

  // Mercek çipleri farklı olduğundan (Disney+ yerli mercekte yok), mercek
  // değişince seçili platform sıfırlanır — aksi halde ızgara sessizce boş kalırdı.
  useEffect(() => { setPlatform('Tümü') }, [country])

  const clearFilters = () => {
    setSelectedGenres([])
    setPlatform('Tümü')
    setTrOnly(false)
    setSortBy('default')
    setSelectedYears([])
    setMediaType('all')
  }
  const hasActiveFilter =
    selectedGenres.length > 0 || platform !== 'Tümü' || trOnly ||
    sortBy !== 'default' || selectedYears.length > 0 || mediaType !== 'all'

  const effectiveSortBy = effectiveSort(sortBy, tab)

  const availableYears = [...new Set((data[dk] || []).map(i => i.year).filter(Boolean))]
  const yearBuckets = buildYearBuckets(availableYears)
  const activeYearKeys = selectedYears.filter(k => yearBuckets.some(b => b.key === k))

  const mediaOk = (item) => mediaType === 'all' || !item.type || item.type === mediaType

  // Kayıtlar localStorage/Supabase'den, öneriler ayrı bir uçtan gelir; ikisi de
  // useStreamData'nın zenginleştirme yolundan geçmediği için platform rozetleri
  // eksik kalıyordu. Aynı önbelleği paylaşan ayrı bir katman bunu kapatır.
  const lovedZengin     = usePlatforms(loved)
  const likedZengin     = usePlatforms(liked)
  const watchlistZengin = usePlatforms(watchlist)
  const onerilerZengin  = usePlatforms(recommendations)
  const onerilerGorunur = showAnimation ? onerilerZengin : withoutAnimation(onerilerZengin)

  // ── Sana Özel filtreleri ───────────────────────────────────────────────────
  // Platform çipleri genel bir listeden değil KULLANICININ KENDİ kayıtlarından
  // türer: 20 platformluk menü açtırıp 6'sında sonuç bulmak yerine, yalnız
  // gerçekten sahip olduğu platformlar sayısıyla gösterilir. Boş sonuç üretmesi
  // bu yüzden imkânsız.
  const platformSayaci = (() => {
    const m = new Map()
    ;[...lovedZengin, ...likedZengin, ...watchlistZengin].forEach(it => {
      new Set(it.platforms || []).forEach(p => m.set(p, (m.get(p) || 0) + 1))
    })
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  })()
  const [secilenPlatformlar, setSecilenPlatformlar] = useState([])
  // Kayıtlardan düşen bir platform seçili kalırsa liste sessizce boşalır.
  useEffect(() => {
    const gecerli = new Set(platformSayaci.map(([p]) => p))
    setSecilenPlatformlar(prev => {
      const next = prev.filter(p => gecerli.has(p))
      return next.length === prev.length ? prev : next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platformSayaci.map(([p]) => p).join('|')])

  const soFiltrele = (list) => list.filter(it =>
    mediaOk(it) &&
    (!trOnly || (it.platforms || []).length > 0) &&
    (secilenPlatformlar.length === 0 ||
      (it.platforms || []).some(p => secilenPlatformlar.includes(p)))
  )

  const soListeler = {
    oneriler:  { baslik: 'Bana özel öneriler', items: soFiltrele(onerilerGorunur) },
    loved:     { baslik: 'Bayıldıklarım',      items: soFiltrele(lovedZengin) },
    liked:     { baslik: 'Beğendiklerim',      items: soFiltrele(likedZengin) },
    watchlist: { baslik: 'İzleyeceklerim',     items: soFiltrele(watchlistZengin) },
  }

  // Tür filtresinde "Animasyon" seçmek açık niyettir; varsayılan gizlemeyi ezer.
  const animasyonGorunur = showAnimation || selectedGenres.includes(ANIMATION_GENRE_LABEL)

  const filtreAdaylari = [...(data[dk] || [])].filter(item => {
    const mOk = tab !== 'trend' || mediaOk(item)
    const gOk = selectedGenres.length === 0 ||
      selectedGenres.some(g => (item.genres || []).includes(g))
    const pOk = platform === 'Tümü' ||
      (item.platforms || []).some(p =>
        platform === 'Amazon Prime'
          ? p.toLowerCase().includes('amazon') || p.toLowerCase().includes('prime')
          : p === platform
      )
    const tOk = !trOnly || (item.platforms?.length > 0)
    const iy = item.year ? Number(item.year) : NaN
    const yOk = activeYearKeys.length === 0 ||
      (Number.isFinite(iy) && yearBuckets.some(b =>
        activeYearKeys.includes(b.key) && iy >= b.min && iy <= b.max))
    return mOk && gOk && pOk && tOk && yOk
  })
  const contentCap = tab === 'trend' ? 100 : 250
  const filtered = (animasyonGorunur ? filtreAdaylari : withoutAnimation(filtreAdaylari))
    .sort(makeComparator(effectiveSortBy, { tab, country }))
    .slice(0, contentCap)
  // Liste YALNIZ animasyon tercihi yüzünden boşsa "Filtreleri temizle" işe
  // yaramaz (tercih filtre değil); kullanıcıya asıl çıkış yolu sunulur.
  const yalnizAnimasyonGizli = filtered.length === 0 && filtreAdaylari.length > 0

  const SORT_OPTIONS = [
    {
      value: 'default',
      label: tab === 'trend'
        ? 'Varsayılan (Sosyal)'
        : country ? 'Varsayılan (Ağırlıklı Puan)' : 'Varsayılan (IMDB)',
    },
    { value: 'imdb',    label: 'IMDB Puanı' },
    { value: 'rt',      label: 'Rotten Tomatoes' },
    { value: 'lb',      label: 'Letterboxd' },
    { value: 'year',    label: 'Yıl (en yeni)' },
    ...(tab === 'trend' ? [{ value: 'social', label: 'Sosyal etki' }] : []),
  ]

  const visibleFiltered = filtered.slice(0, visible[dk])
  const canShowMore = visibleFiltered.length < filtered.length ||
    (hasMore[dk] && filtered.length <= visible[dk] && filtered.length < contentCap)
  const tercihliHavuz = animasyonGorunur ? data[dk] : withoutAnimation(data[dk])
  const yuklenenSayi = Math.min(tercihliHavuz.length, contentCap)

  // ── Editoryal raflar (yalnız ülke merceği) ─────────────────────────────────
  // Raflar küratörlü görünümlerdir; kullanıcı filtresi ile doğaları gereği çelişir
  // ("Kült Klasikler" rafı 2024 yıl filtresiyle ne demek?). Bu yüzden HERHANGİ bir
  // filtre veya arama aktifse raflar gizlenir ve yalnız ızgara kalır.
  const searchActive = Boolean(search.query)
  const railsEligible = Boolean(country) && !isSanaOzel && tab !== 'trend' && !aiOpen
  const { rails, loading: railsLoading } =
    useCountryRails(tab, railsEligible ? country : null, { hideAnimation: !showAnimation })
  const showRails = railsEligible && !hasActiveFilter && !searchActive && !loading[dk]

  // Yükleniyor YA DA henüz hiç istenmedi (ilk kare, fetch effect'i çalışmadan):
  // ikisi de iskelet gösterir. Ayrı tutulunca ilk kare "Yükleniyor…" metni, ikinci
  // kare iskelet oluyor ve sayfa iki kez zıplıyordu (ölçüldü: CLS 0.27).
  const bekliyor = loading[dk] || (!error[dk] && (data[dk] || []).length === 0)

  // ── Vitrin ────────────────────────────────────────────────────────────────
  // Bana Özel'deki vitrinin aynısı diğer sekmelerde de: bulunulan listenin ilk
  // 10'u. Tek yapımlık ayrı bir bileşen vardı (HeroSpotlight); aynı işi yaptığı
  // için kaldırıldı, iki yerde iki farklı vitrin dili kalmasın.
  //
  // Kaynak yine `filtered` — ızgaranın çizdiği sıralı dizinin ta kendisi.
  // Sıralama ölçütü sekmeye göre değişiyor (sosyal etki / ağırlıklı puan / ham
  // IMDB); ölçütü burada tekrarlamak ikisinin ayrışmasına davetiye olurdu.
  const vitrinItems = isSanaOzel ? [] : filtered.slice(0, 10)

  // Vitrin raflarla aynı kapıdan geçer: arama, filtre veya AI paneli aktifken
  // kullanıcı belirli bir şey arıyordur — küratörlü blok o niyeti böler.
  const showHero = vitrinItems.length > 0 && !isSanaOzel && !aiOpen &&
    !searchActive && !hasActiveFilter && !loading[dk]

  // Kicker ızgara başlığıyla aynı yerde durur: ikisi de "bu liste ne" sorusuna
  // cevap verir, ayrı yerlerde tanımlanırsa birbirinden habersiz kalırlar.
  const heroKicker = tab === 'trend' ? 'Bu haftanın trendi' : 'Listenin zirvesinde'

  // Vitrin ızgaradan öğe ÇIKARMAZ. Tek yapımlık spot ışığında çıkarıyorduk —
  // aynı poster iki yüz piksel arayla iki kez görününce hata gibi okunuyordu.
  // Vitrin 10 yapım taşıyınca aynı mantık işlemez: ızgaradan 10 öğe silmek
  // "100 sonuç" sayacını yalancı yapar ve içerik kaybolur. Dönen vitrin zaten
  // listenin bir tanıtımı, listeden bir eksiltme değil.
  const gridItems = visibleFiltered

  // Izgaranın başlığı: raflar varken "geri kalanı" işaret eder, tek başınayken
  // sekmenin kısa adının taşımadığı iddiayı ("en iyi") üstlenir.
  const kindWord = tab === 'filmler' ? 'filmler' : 'diziler'
  const gridHeading = (() => {
    if (tab === 'trend') return 'Sosyalde konuşulanlar'
    // Ülke merceğinde ad öbeğini countryContentTitle kurar: sıfatı elle
    // birleştirmek "Tüm Türk diziler" gibi eksik tamlamalar üretiyordu.
    const what = country
      ? countryContentTitle(country, tab === 'filmler' ? 'film' : 'dizi')
      : kindWord
    return showRails ? `Tüm ${what}` : `En iyi ${what}`
  })()

  const applyGridAction = (action) => {
    if (!action) return
    if (action.type === 'sort')   setSortBy(action.value)
    if (action.type === 'genre')  setSelectedGenres([action.value])
    if (action.type === 'trOnly') setTrOnly(true)
    if (action.type === 'yearsBefore') {
      setSelectedYears(yearBuckets.filter(b => b.max < action.value).map(b => b.key))
    }
    scrollToTop()
  }

  // "AI ile Ara" yapışkan başlıkta: sayfa aşağıdayken açılınca panelin tepesi
  // görünüm dışında kalıyordu.
  const aiPanelRef = useRef(null)
  const aiOncekiRef = useRef(aiOpen)
  useEffect(() => {
    const acildi = aiOpen && !aiOncekiRef.current
    aiOncekiRef.current = aiOpen
    if (!acildi) return
    return scheduleScrollBelowHeader(() => aiPanelRef.current)
  }, [aiOpen])

  // Mercekteki üçüncü segment: Türkiye dışındaki ülkeler.
  const otherCountries = COUNTRIES.filter(c => c.code !== HOME_COUNTRY)
  const isOtherCountry = Boolean(country) && country !== HOME_COUNTRY
  const platformChips  = country === HOME_COUNTRY ? TR_PLATFORMS : PLATFORMS

  // Marka bloğu iki kabukta da aynı; bir kez kurulur.
  const brand = (
    <span className="brand">
      {/* Simge kullanıcının seçtiği tasarımda çizilir; veri yüklenirken
          dalgaları oynar (bkz. BrandMark). */}
      <BrandMark design={designId} size={30} busy={Boolean(loading[dk] || (isSanaOzel && recLoading))} />
      <span>stream<span className="brand-tr">tr</span></span>
    </span>
  )

  // Telefonda "Filtrele" düğmesinin rozeti: kaç EKSEN aktif (kaç seçenek değil).
  // Kapsam merceği sayılmaz — o bir filtre değil, hangi kataloğa bakıldığıdır.
  const filtreSayisi = isSanaOzel
    ? Number(mediaType !== 'all') + Number(trOnly) + Number(secilenPlatformlar.length > 0)
    : Number(selectedGenres.length > 0) + Number(activeYearKeys.length > 0) +
      Number(platform !== 'Tümü') + Number(sortBy !== 'default') + Number(trOnly) +
      Number(tab === 'trend' && mediaType !== 'all')
  const soTemizle = () => { setMediaType('all'); setTrOnly(false); setSecilenPlatformlar([]) }

  const animasyonBolumu = (
    <FilterSection title="Animasyon">
      <ChipGroup
        label="Animasyon" multi
        options={[{ value: 'goster', label: 'Animasyonları göster' }]}
        value={showAnimation ? ['goster'] : []}
        onChange={v => setShowAnimation(v.length > 0)}
      />
    </FilterSection>
  )

  const MEDYA_SECENEK = [
    { value: 'all',  label: 'Tümü' },
    { value: 'dizi', label: 'Dizi' },
    { value: 'film', label: 'Film' },
  ]

  return (
    <div className="app-shell">
      {/* ── BAŞLIK: iki bant ──────────────────────────────────────────────────
          Bant 1 kimlik + gezinme, bant 2 tek araç rayı (arama → kapsam → filtre).
          Önceki dört bant içeriği ekranın beşte birine kadar aşağı itiyordu. */}
      <header className="app-header">
        {isPhone ? (
          <>
            {/* ── TELEFON: tek bant başlık + tek satır araç rayı ──────────────
                Sekmeler alt çubukta (BottomNav), arama tam ekran katmanda,
                filtreler alt sayfada. Başlık ~110px'e iner; önceden telefon
                ekranının üçte biri yapışkan başlığa gidiyordu. */}
            <div className="hdr-row">
              {brand}
              <div className="hdr-actions">
                <button className="icon-btn" onClick={() => setSearchOpen(true)} aria-label="Ara" aria-haspopup="dialog">
                  <Search size={20} aria-hidden="true" />
                </button>
                <AccountButton />
              </div>
            </div>
            <div className="toolbar toolbar-phone">
              <button
                className={`ctl${filtreSayisi > 0 ? ' ctl-on' : ''}`}
                onClick={() => setFilterOpen(true)}
                aria-haspopup="dialog"
              >
                <SlidersHorizontal size={15} aria-hidden="true" /> Filtrele
                {filtreSayisi > 0 && <span className="ctl-count tnum">{filtreSayisi}</span>}
              </button>
              {!isSanaOzel && (
                <button className={`ctl${aiOpen ? ' ctl-on' : ''}`} onClick={() => setAiOpen(o => !o)} aria-pressed={aiOpen}>
                  <Sparkles size={15} style={{ color: 'var(--accent-ink)' }} aria-hidden="true" />
                  AI ile Ara
                </button>
              )}
              {/* Aktif arama rayda bir çip: sonuç içerikte, "neyi arıyordum" ve
                  "nasıl temizlerim" bir dokunuş uzakta. */}
              {search.query && (
                <button className="ctl ctl-on" onClick={search.clearSearch} aria-label={`Aramayı temizle: ${search.query}`}>
                  <Search size={14} aria-hidden="true" />
                  <span className="ctl-trunc">{search.query}</span>
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        ) : (
          <>
        <div className="hdr-row">
          {brand}

          <nav className="tabs" aria-label="Bölümler">
            {TABS.map(t => {
              const active  = tab === t.id
              const busy    = Boolean(loading[dataKey(country, t.id)])
              // İkon yüklenirken dönen göstergeye dönüşür: satır genişliği
              // oynamaz, durum yine de okunur.
              const Icon = busy ? Loader : TAB_ICON[t.icon]
              return (
                <button
                  key={t.id}
                  className={`tab${active ? ' tab-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setTab(t.id)}
                >
                  <Icon size={16} className={busy ? 'spin' : undefined} aria-hidden="true" />
                  {t.label}
                </button>
              )
            })}
          </nav>

          <div className="hdr-actions">
            <AccountButton />
          </div>
        </div>

        <div className="toolbar">
          {/* Arama RAYIN BAŞINDA ve her sekmede aynı yerde. Önce kapsam merceği
              gelirdi: Bana Özel'de mercek çizilmediği için arama orada başa
              kayıyor, katalog sekmelerinde ortada kalıyordu — göz sekme
              değiştirince kutuyu yeniden arıyordu. Arama her sekmede var:
              Bana Özel'de de bir yapımı bulup listeye eklemek isteniyor. */}
          <SearchField search={search} />

          {/* Kapsam — "Yerli" aslında ülke=TR demektir; üçüncü segment onu
              genelleştirir. Sana Özel favori/öneri sekmesidir, köken orada anlamsız. */}
          {!isSanaOzel && (
            <div className="lens" role="group" aria-label="İçerik kapsamı">
              <button
                className="lens-option" aria-pressed={!country}
                onClick={() => setCountry(null)} title="Tüm dünyadan yapımlar"
              >Dünya</button>
              <button
                className="lens-option" aria-pressed={country === HOME_COUNTRY}
                onClick={() => setCountry(HOME_COUNTRY)} title="Türk yapımı dizi ve filmler"
              >Yerli</button>
              <Dropdown
                label={isOtherCountry ? countryLabel(country) : 'Ülke'}
                value={isOtherCountry ? country : null}
                onChange={v => setCountry(v)}
                options={otherCountries.map(c => ({ value: c.code, label: c.label }))}
                align="right"
                minWidth={96}
              />
            </div>
          )}

          {/* AI araması katalog sekmelerine ait — paneli Bana Özel'in
              raflarının yerini alamaz. */}
          {!isSanaOzel && (
            <>
              <button
                className={`ctl${aiOpen ? ' ctl-on' : ''}`}
                onClick={() => setAiOpen(o => !o)}
                aria-pressed={aiOpen}
              >
                <Sparkles size={15} style={{ color: 'var(--accent-ink)' }} aria-hidden="true" />
                AI ile Ara
              </button>
            </>
          )}

          {/* Filtreler AI panelinde gizlenir: AI sonuçları filtrelenmiyor.
              Bana Özel'de AI paneli çizilmez, o yüzden filtreler orada hep görünür. */}
          {(!aiOpen || isSanaOzel) && (isSanaOzel ? (
            <div className="toolbar-filters">
              {/* Üç seçenek açılır menüde saklanmaz: menü tek tıklık kararı iki
                  adıma çıkarıyor ve mevcut seçimi görmek için açmayı gerektiriyordu.
                  Bölmeli anahtar uygulamanın kendi kontrol dili (bkz. kapsam merceği). */}
              <Segmented
                label="İçerik türü"
                value={mediaType}
                onChange={setMediaType}
                options={[
                  { value: 'all',  label: 'Tümü' },
                  { value: 'dizi', label: 'Dizi' },
                  { value: 'film', label: 'Film' },
                ]}
              />

              {/* "Yayında" ayrı bir eksen (platformlarda var mı), platform çipleri
                  ise hangi platformda — araya ayırıcı konur ki iki eksen tek bir
                  liste gibi okunmasın. */}
              <span className="filter-sep" aria-hidden="true" />

              <button
                className={`ctl ctl-compact${trOnly ? ' ctl-on' : ''}`}
                onClick={() => setTrOnly(v => !v)}
                aria-pressed={trOnly}
                title="Yalnız bir platformda yayında olanlar"
              >
                Yayında
              </button>

              <AnimationToggle compact on={showAnimation} onChange={setShowAnimation} />

              {platformSayaci.slice(0, 5).map(([p, n]) => {
                const secili = secilenPlatformlar.includes(p)
                return (
                  <button
                    key={p}
                    className={`ctl ctl-compact${secili ? ' ctl-on' : ''}`}
                    aria-pressed={secili}
                    onClick={() => setSecilenPlatformlar(prev =>
                      secili ? prev.filter(x => x !== p) : [...prev, p])}
                  >
                    {p} <span className="ctl-count tnum">{n}</span>
                  </button>
                )
              })}
              {platformSayaci.length > 5 && (
                <Dropdown
                  label={`+${platformSayaci.length - 5}`}
                  multi
                  value={secilenPlatformlar.filter(p => !platformSayaci.slice(0, 5).some(([t]) => t === p))}
                  onChange={v => setSecilenPlatformlar(prev => [
                    ...prev.filter(p => platformSayaci.slice(0, 5).some(([t]) => t === p)),
                    ...v,
                  ])}
                  options={platformSayaci.slice(5).map(([p, n]) => ({ value: p, label: `${p} (${n})` }))}
                  minWidth={120}
                />
              )}
            </div>
          ) : (
            <FilterBar
              genres={selectedGenres} onGenresChange={setSelectedGenres}
              yearBuckets={yearBuckets} selectedYears={activeYearKeys} onYearsChange={setSelectedYears}
              platforms={platformChips} platform={platform} onPlatformChange={setPlatform}
              sortOptions={SORT_OPTIONS} sortBy={sortBy} onSortChange={setSortBy}
              mediaType={mediaType} onMediaTypeChange={tab === 'trend' ? setMediaType : undefined}
              trOnly={trOnly} onTrOnlyChange={setTrOnly} enriching={enriching[dk]}
              showAnimation={showAnimation} onShowAnimationChange={setShowAnimation}
              hasActiveFilter={hasActiveFilter} onClear={clearFilters}
            />
          ))}
        </div>
          </>
        )}
      </header>

      {/* ── ANA İÇERİK ────────────────────────────────────────────────────── */}
      <main className="app-main">

       {isSanaOzel ? (
        <>
          <SearchResult search={search} holdScroll={searchOpen} />

          {/* ── SANA ÖZEL ────────────────────────────────────────────────────
              Izgara yığını yerine vitrin + dört raf: dördü de tek ekrana sığar
              ve raflar uygulamada zaten var (ülke merceğindeki editoryal raflar),
              yani yeni bir dil icat edilmiyor.

              "Tümünü gör" bir listeyi ızgara olarak açar; açıkken raflar yerine
              yalnız o liste görünür. */}
          {saved.length === 0 && recommendations.length === 0 ? (
            <div className="empty-state">
              <Heart size={40} className="empty-icon" aria-hidden="true" />
              <p className="empty-title">Listelerin henüz boş</p>
              <p className="empty-sub">
                Kartlardaki <b>kalbe</b> dokun — bir kez Beğendim, iki kez Bayıldım.
                <b> Ayraç</b> ise izleyeceklerini biriktirir. Öneriler beğenilerine
                bakarak çıkar.
              </p>
            </div>
          ) : acikListe ? (
            <>
              <div className="grid-head">
                <h2 className="grid-title">{soListeler[acikListe].baslik}</h2>
                {/* Raflardaki "Tümü" ile aynı dil (.link-btn). Önceki sınıf
                    (btn-text) CSS'te hiç tanımlı DEĞİLDİ; düğme tarayıcı
                    varsayılanıyla çizilip okunmuyordu. */}
                <button className="link-btn" onClick={() => setAcikListe(null)}>
                  <ChevronLeft size={14} aria-hidden="true" /> Geri dön
                </button>
              </div>
              {soListeler[acikListe].items.length === 0 ? (
                <p className="muted-note">Bu filtreye uygun kayıt yok.</p>
              ) : (
                <div className="grid-cards enter">
                  {soListeler[acikListe].items.map((item, i) => (
                    <ContentCard key={`${acikListe}-${item.key || item._tmdbId || item.title}-${i}`} item={item} isTrend={false} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Vitrin filtreden ETKİLENMEZ: öneri motorunun sesidir, kullanıcı
                  filtresiyle susturulmaz. Filtre yalnız listeleri daraltır.
                  İstisna animasyon tercihi: o filtre değil içerik tercihidir,
                  gizliyken vitrinde de animasyon olmaz. */}
              {onerilerGorunur.length > 0 && <HeroSlider items={onerilerGorunur} count={10} kicker="Bana özel öneri" />}

              {recLoading && onerilerGorunur.length === 0 && <SkeletonGrid count={6} />}

              {!recLoading && onerilerGorunur.length === 0 && saved.length > 0 && (
                <p className="muted-note">
                  {recError || (onerilerZengin.length > 0
                    ? 'Önerilerin şu an yalnız animasyon yapımlardan oluşuyor; animasyonlar gizli.'
                    : 'Beğenilerine uygun yeni öneri bulunamadı. Birkaç yapım daha beğen.')}
                  {!recError && onerilerZengin.length > 0 && (
                    <>
                      {' '}
                      <button className="link-btn" onClick={() => setShowAnimation(true)}>
                        Animasyonları göster
                      </button>
                    </>
                  )}
                </p>
              )}

              {/* Boş raf çizilmez: sayfayı uzatır, bilgi vermez. */}
              {['oneriler', 'loved', 'liked', 'watchlist'].map(anahtar => (
                <SoRaf
                  key={anahtar}
                  baslik={soListeler[anahtar].baslik}
                  items={soListeler[anahtar].items}
                  onShowAll={() => setAcikListe(anahtar)}
                />
              ))}
            </>
          )}
        </>
       ) : aiOpen ? (
        <div ref={aiPanelRef} className="ai-panel-anchor">
          <AiSearchPanel ai={ai} onClose={() => setAiOpen(false)} />
        </div>
       ) : (
        <>
        {/* Arama sonucu ve sistem uyarıları içerik alanında yaşar; araç rayı
            yalnız kontrolleri taşır. */}
        <SearchResult search={search} holdScroll={searchOpen} />

        {/* ── SPOT IŞIĞI ────────────────────────────────────────────────── */}
        {showHero && <HeroSlider items={vitrinItems} count={10} kicker={heroKicker} />}

        {/* ── EDİTORYAL RAFLAR ──────────────────────────────────────────── */}
        {showRails && rails.length > 0 && (
          <div className="rails-wrap">
            {rails.map(r => (
              <RailRow
                key={r.key}
                title={r.title}
                items={r.items}
                onShowAll={() => applyGridAction(r.gridAction)}
              />
            ))}
          </div>
        )}
        {showRails && railsLoading && rails.length === 0 && (
          <p className="muted-note">Raflar hazırlanıyor…</p>
        )}

        {/* Hata bandı */}
        {error[dk] && !loading[dk] && (
          <div className="band band-danger">
            <div className="band-row">
              <AlertTriangle size={18} className="band-icon" aria-hidden="true" />
              <div>
                <p className="band-title">Veriler yüklenemedi</p>
                <p className="band-sub">İçerik sunucusuna ulaşılamadı. Bağlantını kontrol edip yeniden dene.</p>
              </div>
            </div>
            <button className="btn btn-quiet" onClick={() => retry(dk)}>
              <RefreshCw size={14} aria-hidden="true" /> Yeniden dene
            </button>
          </div>
        )}

        {/* Vitrin görünecekse iskeleti de görünür: yükleme bitince ızgara
            yerinde kalır. Koşul showHero ile aynı, yalnız veri bağımlı
            parçalar (liste boş mu, yükleniyor mu) hariç. */}
        {bekliyor && !aiOpen && !searchActive && !hasActiveFilter && <HeroSkeleton />}
        {bekliyor && <SkeletonGrid count={8} />}

        {/* Boş durum — veri geldi ama filtre hiçbir şey bırakmadı */}
        {!bekliyor && filtered.length === 0 && !error[dk] && (yalnizAnimasyonGizli ? (
          <div className="empty-state">
            <SearchX size={40} className="empty-icon" aria-hidden="true" />
            <p className="empty-title">Burada yalnız animasyon yapımlar var</p>
            <p className="empty-sub">
              Animasyonlar gizli olduğu için listede gösterilecek yapım kalmadı.
            </p>
            <button className="btn" onClick={() => setShowAnimation(true)}>Animasyonları göster</button>
            {hasActiveFilter && (
              <button className="btn btn-quiet" onClick={clearFilters}>Filtreleri temizle</button>
            )}
          </div>
        ) : (
          <div className="empty-state">
            <SearchX size={40} className="empty-icon" aria-hidden="true" />
            <p className="empty-title">Bu filtrelerle eşleşen içerik yok</p>
            <p className="empty-sub">
              Filtrelerden birini gevşetmeyi ya da hepsini temizleyip baştan başlamayı dene.
            </p>
            <button className="btn" onClick={clearFilters}>Filtreleri temizle</button>
          </div>
        ))}

        {/* İçerik ızgarası */}
        {!loading[dk] && gridItems.length > 0 && (
          <>
            <div className="grid-head">
              <h2 className="grid-title">{gridHeading}</h2>
              <span className="grid-count tnum">{filtered.length} sonuç</span>
            </div>

            <div className="grid-cards enter">
              {gridItems.map((item, i) => (
                <ContentCard
                  key={`${dk}-${item.title}-${i}`}
                  item={item}
                  isTrend={tab === 'trend'}
                  // Diziler/Filmler sekmesinde tür sözcüğü zaten sekmenin adı.
                  showKind={tab === 'trend'}
                />
              ))}
            </div>
          </>
        )}

        {/* Daha fazla */}
        {!loading[dk] && visibleFiltered.length > 0 && canShowMore && (
          <div className="more-wrap">
            <button className="btn btn-quiet" onClick={() => showMore(dk)} disabled={loadingMore[dk]}>
              {loadingMore[dk]
                ? <><Loader size={14} className="spin" aria-hidden="true" /> Yükleniyor…</>
                : <><ChevronDown size={14} aria-hidden="true" /> Daha fazla göster</>
              }
            </button>
            <p className="more-note tnum">
              {visibleFiltered.length} / {filtered.length} gösteriliyor · en fazla {contentCap} içerik
            </p>
          </div>
        )}

        {!loading[dk] && !hasMore[dk] && tercihliHavuz.length >= contentCap && (
          <p className="more-note tnum" style={{ textAlign: 'center' }}>
            Tümü yüklendi · {yuklenenSayi} içerik
          </p>
        )}
        </>
       )}
      </main>

      {/* ── FOOTER ────────────────────────────────────────────────────────── */}
      <footer className="app-footer">
        <div className="footer-top">
          <span className="footer-brand">streamtr</span>
          <span className="footer-src">Veriler: TMDB · IMDB · Rotten Tomatoes</span>
        </div>
        <p className="footer-legal">
          Bu sitede yer alan bilgiler kişisel eğitim amaçlı AI ile tasarlanmış olup ticari bir amacı yoktur.
          <br />
          Özgür Seyrek — <a href="mailto:seyrek@gmail.com">seyrek@gmail.com</a>
        </p>
      </footer>

      {isPhone && (
        <>
          <BottomNav
            tabs={TABS}
            active={tab}
            onChange={setTab}
            iconFor={t => TAB_ICON[t.icon]}
            busyFor={t => Boolean(loading[dataKey(country, t.id)])}
          />

          <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} search={search} />

          <FilterSheet
            open={filterOpen}
            onClose={() => setFilterOpen(false)}
            resultCount={isSanaOzel ? null : filtered.length}
            hasActive={filtreSayisi > 0}
            onClear={isSanaOzel ? soTemizle : clearFilters}
          >
            {isSanaOzel ? (
              <>
                <FilterSection title="İçerik türü">
                  <ChipGroup label="İçerik türü" options={MEDYA_SECENEK} value={mediaType} onChange={setMediaType} />
                </FilterSection>
                <FilterSection title="Yayın">
                  <ChipGroup
                    label="Yayın" multi
                    options={[{ value: 'yayinda', label: 'Yalnız bir platformda yayında olanlar' }]}
                    value={trOnly ? ['yayinda'] : []}
                    onChange={v => setTrOnly(v.length > 0)}
                  />
                </FilterSection>
                {animasyonBolumu}
                {platformSayaci.length > 0 && (
                  <FilterSection title="Platform">
                    <ChipGroup
                      label="Platform" multi
                      options={platformSayaci.map(([p, n]) => ({ value: p, label: p, count: n }))}
                      value={secilenPlatformlar}
                      onChange={setSecilenPlatformlar}
                    />
                  </FilterSection>
                )}
              </>
            ) : (
              <>
                <FilterSection title="Kapsam">
                  <ChipGroup
                    label="İçerik kapsamı"
                    options={[{ value: 'dunya', label: 'Dünya' }, { value: HOME_COUNTRY, label: 'Yerli' }]}
                    value={country ? country : 'dunya'}
                    onChange={v => setCountry(v === 'dunya' ? null : v)}
                  />
                </FilterSection>
                <FilterSection title="Ülke">
                  <ChipGroup
                    label="Ülke" allowClear
                    options={otherCountries.map(c => ({ value: c.code, label: c.label }))}
                    value={isOtherCountry ? country : null}
                    onChange={v => setCountry(v)}
                  />
                </FilterSection>
                {tab === 'trend' && (
                  <FilterSection title="İçerik">
                    <ChipGroup label="İçerik" options={MEDYA_SECENEK} value={mediaType} onChange={setMediaType} />
                  </FilterSection>
                )}
                <FilterSection title="Tür">
                  <ChipGroup label="Tür" multi options={GENRES.map(g => ({ value: g, label: g }))} value={selectedGenres} onChange={setSelectedGenres} />
                </FilterSection>
                {yearBuckets.length > 0 && (
                  <FilterSection title="Yıl">
                    <ChipGroup label="Yıl" multi options={yearBuckets.map(b => ({ value: b.key, label: b.label }))} value={activeYearKeys} onChange={setSelectedYears} />
                  </FilterSection>
                )}
                <FilterSection title="Platform">
                  <ChipGroup
                    label="Platform"
                    options={[{ value: 'Tümü', label: 'Tümü' }, ...platformChips.map(p => ({ value: p.id, label: p.label }))]}
                    value={platform}
                    onChange={setPlatform}
                  />
                </FilterSection>
                <FilterSection title="Sırala">
                  <ChipGroup label="Sırala" options={SORT_OPTIONS} value={sortBy} onChange={setSortBy} />
                </FilterSection>
                <FilterSection title="Yayın">
                  <ChipGroup
                    label="Yayın" multi
                    options={[{ value: 'yayinda', label: "Yalnız Türkiye'de yayın bilgisi olanlar" }]}
                    value={trOnly ? ['yayinda'] : []}
                    onChange={v => setTrOnly(v.length > 0)}
                  />
                </FilterSection>
                {animasyonBolumu}
              </>
            )}
          </FilterSheet>
        </>
      )}

      <UndoToast />
    </div>
  )
}
