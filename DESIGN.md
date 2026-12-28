# Tasarım

## Fikir
Arayüzün kendisi bir cümledir. Sayfada tek güçlü renk alanı vardır, cümle bandı; rengi seçilen hisle değişir. Geri kalan
her şey koyu zeminde afişlere yer açar.

## Renk
- Bant: his seçiliyse hissin rengi, değilse temanın vurgusu (`src/lib/bant.js`). Mürekkep elle seçilmez, karşıtlığa göre
  hesaplanır; 5 tema ve 8 his için 4,5:1 testle zorlanır. Tarayıcı çubuğu bandı izler.
- Zemin ve metin: tema sözleşmesi (`src/constants/index.js`). Bileşende sabit renk yazılmaz.
- Listem'de his yoktur, bant temanın rengine döner.

- Boş durumdaki düğme metin rengindedir: bant hissin rengindeyken temanın vurgusu ikinci bir güçlü renk olurdu.

## Simge
Radar: halka, yukarı açılan dolu dilim ve dilimin önünde açık kalan iç yay; 32'lik kutuda. Geometri tek yerde,
`src/lib/favicon.js`'teki `ISARET`'te durur, testle sabit. Tek renktir. Karoda zemin bandın rengi, işaret bandın mürekkebidir; `public/favicon.svg` ve
PNG'ler varsayılan temayla (Neon Siber) çizilir. Maskelenebilir ikonda işaret karonun %64'üdür, apple-touch zemini tam doludur.

## Yazı
- Sofia Sans Extra Condensed 800: cümle, başlıklar, marka.
- Sofia Sans: gerisi. En küçük boy 13 px.
- İkisi de kendi sunucumuzdan, latin ve latin-ext; yedek yazı tipi aynı eni tutacak biçimde ayarlıdır.

## Yerleşim
- Masaüstü: bant üstte. Kaydırınca 56 px'lik tek satıra iner, akıştaki yeri korunur ki içerik zıplamasın. Tepsi içeriğin
  üstüne açılır.
- Telefon (720 px altı): bant altta, başparmağın altında. Kaydırınca tek satır olur, dokununca açılır. Programın ilk kartı
  geniştir, ötekiler üç sütundur.
- Dokunma hedefi en az 44 px.

## Bileşen kuralları
- Cümledeki altı çizili sözcük değiştirilebilir. Noktalı çizgi henüz eklenmemiş koşuldur.
- Seçenek düğmesi çerçevelidir; seçili olan dolar.
- Kartta sıra: ad, yıl ve puan, platform, neden. Köşedeki rakam yalnız gündem listesinde, o listedeki sırayı yazar.
- Kaydetme düğmeleri dokunmatikte üç tane ve en az 44 px; fareyle dar kartta dört düğme 36 x 44 px'e inebilir.
- Basılan düğme %97'ye küçülür. Üzerine gelme yalnız fareyle çalışır.

## Yapılmaz
Büyük harfli küçük üst başlık, yan şerit kenarlık, gradyan yazı, orta noktayla dizilmiş bilgi, emoji, cihaz seçtiren düğme.

## Hareket
Yalnız saydamlık, dönüşüm ve renk; 300 ms'nin altındadır. Tek istisna listeden çıkan kartın 640 ms'lik sönmesidir.
"Hareketi azalt" açıksa yer değiştirme durur, sönme kalır.
