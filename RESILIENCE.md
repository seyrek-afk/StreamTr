# VizyonRadar: dayanıklılık notları

Sunucusuz React sitesi (Render Static Site). Bütün dış bağımlılıklar tarayıcıdan çağrılır. Bu belge kodun
bugünkü davranışını anlatır; davranış değişince burası da değişir.

## Bağımlılıklar ve arıza davranışı

| Bağımlılık | Nerede | Sınır | Yanıt gelmezse kullanıcı ne görür |
|---|---|---|---|
| TMDB keşif, gündem, künye | `lib/tmdbIstek.js`, `src/erken.js` | 10 sn; 429'da tek yeniden deneme (`Retry-After`, en çok 5 sn) | Gelen sayfalar gösterilir, eksik havuzla kurulan program güne sabitlenmez. Hiçbiri gelmezse hata bandı + "Yeniden dene" |
| TMDB platform rozeti | `lib/platforms.js` | 10 sn, liste başına en çok 7 eşzamanlı | Rozet çıkmaz; "platformu yok" diye saklanmaz, liste değişince yeniden sorulur |
| TMDB ülke rafları | `hooks/useCountryRails.js` | Bütün raflar 10 sn | Gelen raflar; eksik sonuç önbelleğe girmez |
| TMDB öneriler | `hooks/useRecommendations.js` | Hattın tamamı 20 sn | Kısmi sonuç, o da yoksa yerel yedek |
| TMDB arama, ayrıntı | `hooks/useSearch.js`, `components/DetailBody.jsx` | **Süre sınırı yok** | Tarayıcı vazgeçene dek "yükleniyor" |
| Supabase oturum | `contexts/AuthContext.jsx` | Kitaplığın kendi denemesi (~30 sn) | Oturum yenilenemezse "çıkış yapılmış" sayılmaz, ağ dönünce kendiliğinden açılır |
| Supabase `favorites` | `contexts/FavoritesContext.jsx`, `lib/favoriEsitleme.js` | İstek başına 10 sn | Yerel liste + bekleyen kararlar; ağ dönünce, sayfaya dönülünce ya da oturum yenilenince yeniden denenir |
| Tarifle arama (Supabase işlevi → Claude) | `lib/aiQuery.js` | **Süre sınırı yok** | Hata dönerse yerel ayrıştırıcı ve bunu söyleyen not |
| Afiş (`image.tmdb.org`) | `components/PosterImg.jsx` | | Yer tutucu |

## Listelerin kaybolmaması

Kullanıcının verisi burasıdır; değişiklik yaparken bu kurallar korunur (`listeEsitleme.test.jsx`,
`oturumKopukAg.test.jsx`).

1. **Önce defter, sonra ağ.** Oturumlu her karar `streamtr-favori-bekleyen`'e yazılır, buluta yazıldığı
   doğrulanınca silinir. Ağ koparsa ya da sekme kapanırsa ağ dönünce veya sonraki açılışta uygulanır.
2. **Liste gelmeden buluta yazılmaz.** O arada verilen kararlar deftere girer, gerçek listenin üstüne uygulanır.
3. **Her bulut işinden önce oturumun sahibi doğrulanır.** Oturumu yenilenemeyen istemci anonim istek yollar; RLS
   buna hata değil boş sonuç döner (silme "başarılı", liste "boş" görünür).
4. **Yerel liste girişten sonra silinmez.** Taşınan anahtarlar `streamtr-favori-tasinan`'da tutulur; bulutta
   silinen kayıt yerelden geri gelmez.
5. **Sekmeler.** Oturumsuz liste `storage` olayıyla eşitlenir; deftere yalnız sekmenin kendi farkı yazılır,
   defterden düşmüş karar yeniden uygulanmaz.
6. Aynı kaydın yazmaları sıraya girer, farklı kayıtlar birbirini beklemez.

Bilinen sınırlar: tabloda değişiklik zamanı yok, bu yüzden günler sonra gönderilen bir karar başka cihazda bu arada
verilmiş daha yeni kararı ezer. Aynı yapım hem yerelde hem bulutta kayıtlıysa girişte bulut kazanır. Safari,
ana ekrana eklenmemiş siteyi 7 gün açılmazsa yerel depoyu silebilir; oturumsuz listenin yedeği yoktur.

## Cihaz hafızası

`lib/hafiza.js`: her okuma şekil denetiminden geçer, bozuk içerik boş sayılır; dolu ya da kapalı depoda site hafızasız
çalışır. Üst sınırlar: 12 program, 60 havuz, 300 ad, 500 liste kaydı, gösterim günlüğü 14 gün. Çıkışta hepsi silinir.

## Bilinçli olarak yok

Service worker (çevrimdışı açılış yok), hata izleme servisi, sunucu tarafı.
