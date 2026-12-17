# Ölçümler — Aşama 1

## Masaüstü (Windows, Chrome tabanlı uygulama içi tarayıcı, 967x718, dpr 1.25)

Ölçüm `?olcum` adresiyle yapıldı: her profil ve her yer için 40 kare, her karede GPU'nun bitirmesi beklenerek (readPixels). Kar ve gece/gündüz dahil, gölge `orta` ve `yüksek`te açık.

| Profil | Yer | Ort. kare (ms) | En kötü (ms) | Çizim çağrısı | Üçgen |
|---|---|---|---|---|---|
| düşük | meydan | 7.6 | 14.2 | 91 | 257.050 |
| düşük | köy kenarı | 4.4 | 11.7 | 12 | 166.306 |
| orta | meydan | 10.0 | 17.7 | 335 | 1.161.170 |
| orta | köy kenarı | 5.2 | 11.3 | 51 | 527.880 |
| yüksek | meydan | 10.8 | 18.8 | 469 | 1.866.778 |
| yüksek | köy kenarı | 7.5 | 15.4 | 51 | 527.880 |

Sonuç: masaüstünde her profil 16.7 ms (60 FPS) altında.

## Telefonlar

Henüz ölçülmedi. Egemen'in Android'inde ve iPhone 13'te siteyi adresin sonuna `?olcum` ekleyerek açınca aynı tablo ekranda çıkar; o tabloyu buraya ekleyeceğiz. Telefonda `otomatik` kalite gölgesiz başlar (8 parça görüş, piksel oranı en fazla 1.5) ve kareler 33 ms'yi geçerse kendiliğinden düşer.

Telefon ölçümü hedefi tutturmazsa sıradaki iyileştirme: düz yüzleri açgözlü birleştirme (meydanda üçgen sayısını kabaca 3-5 kat azaltır).

## İlk açılış indirmesi

| Parça | Boyut |
|---|---|
| Kod (JS, gzip'li) | ~150 KB |
| Dünya parçaları (1024 dosya) | 1.9 MB |
| Doku atlası | 172 KB |
| **Toplam** | **~2.2 MB** (sınır 15 MB) |

`dist/textures/egemen` ve `dist/textures/claude` altındaki tek tek PNG'ler sadece onay galerisinde indirilir.
