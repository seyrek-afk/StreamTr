const NETFLIX = { id: "Netflix", label: "Netflix", color: "#E50914", badge: "N" }

// Küresel servisler.
export const PLATFORMS = [
  NETFLIX,
  { id: "Amazon Prime",  label: "Prime Video",  color: "#00A8E0", badge: "P"   },
  { id: "Disney+",       label: "Disney+",      color: "#1A4BD4", badge: "D+"  },
  { id: "Apple TV+",     label: "Apple TV+",    color: "#555555", badge: "▶"   },
  { id: "HBO Max",       label: "Max",          color: "#5822B4", badge: "MAX" },
  { id: "Mubi",          label: "Mubi",         color: "#2E2D2C", badge: "M"   },
]

// Yerli servisler. Netflix burada da var: Türk yapımı özgün işlerin çoğu orada.
export const TR_PLATFORMS = [
  NETFLIX,
  { id: "puhutv",        label: "puhutv",       color: "#00B3A4", badge: "PUHU" },
  { id: "TOD",           label: "TOD",          color: "#7B2FF7", badge: "TOD"  },
  { id: "TV+",           label: "TV+",          color: "#1B3B8C", badge: "TV+"  },
  { id: "Exxen",         label: "Exxen",        color: "#00A65A", badge: "EXX"  },
  { id: "tabii",         label: "tabii",        color: "#1E6FD9", badge: "TABİİ" },
]

// Kartta ve ayrıntıda adı yazılan bütün sağlayıcılar.
export const ALL_PLATFORMS = [
  ...PLATFORMS,
  ...TR_PLATFORMS.filter(p => p.id !== NETFLIX.id),
  { id: "Paramount+",    label: "Paramount+",   color: "#0064FF", badge: "P+"  },
  { id: "Tivibu",        label: "Tivibu",       color: "#E8590C", badge: "TVB" },
  { id: "BluTV",         label: "BluTV",        color: "#0090FF", badge: "BLU" },
]

export const POSTER_GRADIENTS = [
  ["#1a1a2e","#E50914"], ["#0f3460","#533483"], ["#1b262c","#0f4c75"],
  ["#2d132c","#c72c41"], ["#12100e","#b8860b"], ["#0a1628","#1e4f8f"],
  ["#1a0a1e","#6a0dad"], ["#0d1b2a","#1b6b4b"], ["#2c1a0e","#b85c1a"],
]

// ── Tema Sistemi ──────────────────────────────────────────────────────────────
// Her tema AYNI sözleşmeyi doldurur; bileşenlerde sabit renk yoktur.
//
// Sözleşmedeki üç kural:
//   1. --bg-elevated ve --bg-header OPAK olmak zorundadır (menü ve yapışkan
//      başlık arkalarındaki içeriği örtmeli).
//   2. --accent dolgu/kenarlık rengidir; METİN olarak --accent-ink kullanılır.
//      İkisi çoğu temada aynıdır ama Kırmızı temanın vurgusu koyu zeminde
//      3:1'in altında kaldığı için orada ayrışır (WCAG AA).
//   3. --text/-muted/-faint üç kademeli mürekkep rampasıdır ve üçü de
//      en açık yüzey (--bg-elevated) üzerinde ≥4.5:1 olmak zorundadır.
export const THEMES = [
  {
    id: 'cinema',
    label: 'Sinema Karanlığı',
    preview: ['#0e0e1c', '#F5C518', '#E04528'],
    css: {
      '--bg':              '#0e0e1c',
      '--bg-card':         '#161624',
      '--bg-elevated':     '#1b1b30',
      '--bg-header':       '#0c0c18',
      '--surface':         'rgba(255,255,255,0.055)',
      '--surface-hover':   'rgba(255,255,255,0.10)',
      '--accent':          '#F5C518',
      '--accent-ink':      '#F5C518',
      '--accent-contrast': '#14140f',
      '--border':          'rgba(255,255,255,0.08)',
      '--border-strong':   'rgba(255,255,255,0.16)',
      '--text':            '#ffffff',
      '--text-muted':      'rgba(255,255,255,0.74)',
      '--text-faint':      'rgba(255,255,255,0.58)',
      '--hover-border':    'rgba(245,197,24,0.42)',
    }
  },
  {
    // Eski adı "Netflix"ti: bir markanın adını ve birebir rengini taşımak taklit
    // gibi duruyordu. Ad renge döndü, ton da bir tık koyulaştırıldı (#E50914 →
    // #C8141E) ve zemine hafif kırmızı bir alt ton verildi; nötr siyah zemin +
    // o kırmızı ikilisi tek başına o markayı çağrıştırıyordu.
    id: 'kirmizi',
    label: 'Kırmızı',
    preview: ['#161213', '#C8141E', '#E5484D'],
    css: {
      '--bg':              '#161213',
      '--bg-card':         '#201a1b',
      '--bg-elevated':     '#2a2223',
      '--bg-header':       '#120f10',
      '--surface':         'rgba(255,255,255,0.06)',
      '--surface-hover':   'rgba(255,255,255,0.12)',
      '--accent':          '#C8141E',
      // Koyu kırmızı metin olarak koyu zeminde AA'yı geçmiyor. Metin için
      // açılmış varyant kullanılır; dolgu rengi temanın kendisidir.
      '--accent-ink':      '#FF7A80',
      // Beyaz / #C8141E = 5.9:1 (AA).
      '--accent-contrast': '#ffffff',
      '--border':          'rgba(255,255,255,0.09)',
      '--border-strong':   'rgba(255,255,255,0.18)',
      '--text':            '#ffffff',
      '--text-muted':      'rgba(255,255,255,0.74)',
      '--text-faint':      'rgba(255,255,255,0.58)',
      '--hover-border':    'rgba(200,20,30,0.60)',
    }
  },
  {
    id: 'glass',
    label: 'Cam Efekti',
    preview: ['#0e0e22', '#b068cc', '#c04ee0'],
    css: {
      '--bg':              '#0e0e22',
      // Kartlar bilinçli olarak yarı saydam (temanın kimliği), menüler ve
      // başlık DEĞİL: arkalarındaki ızgarayı örtmezlerse okunmazlar.
      '--bg-card':         'rgba(255,255,255,0.055)',
      '--bg-elevated':     '#1d1d3f',
      '--bg-header':       '#0b0b1c',
      '--surface':         'rgba(255,255,255,0.07)',
      '--surface-hover':   'rgba(255,255,255,0.13)',
      '--accent':          '#b068cc',
      '--accent-ink':      '#CC93E0',
      '--accent-contrast': '#14101a',
      '--border':          'rgba(255,255,255,0.10)',
      '--border-strong':   'rgba(255,255,255,0.19)',
      '--text':            '#ffffff',
      '--text-muted':      'rgba(255,255,255,0.74)',
      '--text-faint':      'rgba(255,255,255,0.58)',
      '--hover-border':    'rgba(176,104,204,0.55)',
    }
  },
  {
    id: 'ocean',
    label: 'Gece Okyanusu',
    preview: ['#060c22', '#009fd4', '#00c89e'],
    css: {
      '--bg':              '#060c22',
      '--bg-card':         '#0a1830',
      '--bg-elevated':     '#0f2141',
      '--bg-header':       '#050a1c',
      '--surface':         'rgba(220,240,250,0.06)',
      '--surface-hover':   'rgba(220,240,250,0.12)',
      '--accent':          '#009fd4',
      '--accent-ink':      '#3FBCEA',
      '--accent-contrast': '#04121c',
      '--border':          'rgba(0,159,212,0.14)',
      '--border-strong':   'rgba(0,159,212,0.34)',
      '--text':            '#ddf0fa',
      '--text-muted':      'rgba(220,240,250,0.74)',
      '--text-faint':      'rgba(220,240,250,0.58)',
      '--hover-border':    'rgba(0,159,212,0.55)',
    }
  },
  {
    id: 'neon',
    label: 'Neon Siber',
    preview: ['#0a0a16', '#00dc8a', '#00aee0'],
    css: {
      '--bg':              '#0a0a16',
      '--bg-card':         '#0c0f0c',
      '--bg-elevated':     '#141a16',
      '--bg-header':       '#08080f',
      '--surface':         'rgba(224,250,224,0.055)',
      '--surface-hover':   'rgba(224,250,224,0.11)',
      '--accent':          '#00dc8a',
      '--accent-ink':      '#00dc8a',
      '--accent-contrast': '#04140c',
      '--border':          'rgba(0,220,138,0.12)',
      '--border-strong':   'rgba(0,220,138,0.30)',
      '--text':            '#e0fae0',
      '--text-muted':      'rgba(224,250,224,0.74)',
      '--text-faint':      'rgba(224,250,224,0.58)',
      '--hover-border':    'rgba(0,220,138,0.55)',
    }
  },
]

export const DEFAULT_THEME_ID = 'neon'

// Eski kayıtlı tema kimlikleri → yenisi. localStorage'da "netflix" kalmış bir
// cihaz Kırmızı'ya düşsün, sessizce varsayılana dönmesin.
export const LEGACY_THEME_IDS = { netflix: 'kirmizi' }
