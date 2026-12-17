# ADR-0001: Oyun motoru ve altyapı

**Durum:** Kabul edildi
**Tarih:** 2026-12-17
**Karar verenler:** Egemen

## Bağlam

İki kişilik, tarayıcıda açılan, kış temalı bir açık dünya yapıyoruz (ayrıntılar: [tasarım belgesi](../superpowers/specs/2026-12-17-kis-lego-dunyasi-design.md)). Dünya, Egemen'in Minecraft'ta elle kurduğu köyün blok blok çizilmiş hâli ve onun kendi doku paketiyle kaplı. İçinde gerçek LEGO setleri (LDraw verisi) sürüklenerek kuruluyor, iki kişi uzaktan aynı anda bağlanıyor ve sohbet ediyor.

Belirleyici etkenler:
- Kız arkadaş telefondan girebilir: telefonda, iPhone dahil, akıcı çalışmalı.
- Egemen hem iyi grafik hem yüksek FPS istiyor ("optimize bir sonuç").
- Barındırma GitHub Pages (statik), arka taraf Egemen'in Supabase hesabı.
- LEGO parçaları LDraw biçiminde geliyor.
- Kodu Claude yazıyor; araç zinciri metin tabanlı olmalı (görsel editöre bağımlı olmamalı).

## Karar

- **Görüntü:** Three.js, TypeScript ve Vite ile kendi oyun kodumuz.
- **Dünya verisi:** Minecraft dünyası bir kez, çevrimdışı bir betikle okunup 16 x 16'lık parçalara bölünür, görünmeyen yüzler atılır, yan yana yüzler birleştirilir, sıkıştırılmış ikili dosyalar olarak siteye konur.
- **LEGO verisi:** LDraw / OMR setleri derleme sırasında işlenir; sadece kullanılan parçalar hazır meshlere çevrilir; çizimde instancing kullanılır.
- **Barındırma:** GitHub Pages.
- **Çok oyunculu, sohbet, kayıt, giriş:** Supabase (canlı kanallar: konum ve anlık olaylar; Postgres: kalıcı veriler; Auth: tek ortak hesap; satır düzeyinde güvenlik ile sadece giriş yapan erişir).

## Değerlendirilen seçenekler

### Seçenek A: Three.js ile kendi oyunumuz
| Boyut | Değerlendirme |
|---|---|
| Karmaşıklık | Orta-yüksek: karakter hareketi, çarpışma, kamera elle yazılır |
| Maliyet | Ücretsiz; GitHub Pages + Supabase ücretsiz katmanı yeter |
| Ölçeklenebilirlik | İki kişi için fazlasıyla yeterli |
| Telefon | İyi: küçük indirme, düşük bellek |

**Artıları:** Hazır LDrawLoader; en büyük topluluk ve örnek havuzu; indirme boyutu ve performans tamamen bizim elimizde; GitHub Pages'e doğal uyum; her şey kod olduğu için Claude rahat geliştirir.
**Eksileri:** Hazır oyun araçları az; fizik ve karakter kontrolü elle; iyi grafik için ışık, gölge, malzeme ayarı emek ister.

### Seçenek B: Unity WebGL
| Boyut | Değerlendirme |
|---|---|
| Karmaşıklık | Orta: hazır araçlar çok, ama editör ve derleme ağır |
| Maliyet | Ücretsiz katman yeter |
| Ölçeklenebilirlik | Yeterli |
| Telefon | Zayıf: onlarca MB indirme, iPhone Safari'de bellek çökmesi riski |

**Artıları:** Güçlü grafik araçları, hazır karakter kontrolcüleri, fizik.
**Eksileri:** Telefonda risk (kullanıcının bir numaralı senaryosu); LDraw için ek araç zinciri; görsel editöre bağımlılık; uzun derleme süreleri.

### Seçenek C: Babylon.js
| Boyut | Değerlendirme |
|---|---|
| Karmaşıklık | Orta |
| Maliyet | Ücretsiz |
| Ölçeklenebilirlik | Yeterli |
| Telefon | İyi |

**Artıları:** Hazır fizik, arayüz ve inceleme araçları.
**Eksileri:** LDraw okuyucusu yok, sıfırdan yazılmalı; topluluk ve örnek havuzu Three.js'ten küçük.

## Ödünleşim analizi

Belirleyici olan telefon ve LEGO verisi. Unity grafik araçlarında öndedir ama kullanıcının asıl senaryosunda (telefondan giriş) en riskli seçenektir. Babylon ile Three.js telefonda benzerdir; Three.js hazır LDraw okuyucusu ve daha geniş örnek havuzuyla öne geçer. Three.js'te elle yazılacak karakter ve çarpışma kodu, blok dünyası için basittir (ızgara tabanlı çarpışma yeterli), bu yüzden en büyük eksisi bu projede küçük kalır.

## Sonuçlar

- **Kolaylaşan:** İndirme boyutunu ve FPS'i ince ayarlamak; GitHub Pages'e yayın; LDraw setlerini işlemek; telefona uyum.
- **Zorlaşan:** Grafik kalitesi kendiliğinden gelmez: gölge, ışık, malzeme, son işlem (post-processing) bilinçli kurulmalı ve kaliteye göre açılıp kapanmalı.
- **Sonra yeniden bakılacak:** Supabase ücretsiz katmanının canlı mesaj sınırları (iki kişi için sorun beklenmiyor); LDraw kütüphanesinin tamamına geçişte parça işleme hattının derleme süresi ve depo boyutu; ortak hesapla girişin yeterli güvenliği (site gizli link + şifre ile korunur, bu iki kişilik kullanım için kabul edildi).

## Yapılacaklar

1. [ ] OMR'de kış setlerini doğrula, koleksiyon adaylarını çıkar.
2. [ ] Dünya dönüştürme betiği (okuyucu hazır) ve parça biçimi.
3. [ ] Pack'te olmayan bloklar için dokuları çiz, Egemen'e onaylat.
4. [ ] Vite + TypeScript + Three.js iskeleti, GitHub Pages yayın akışı.
5. [ ] Supabase projesi: tablolar, satır düzeyinde güvenlik, ortak hesap.
6. [ ] Performans bütçesini ölçen basit bir FPS / kare süresi göstergesi ilk günden.
