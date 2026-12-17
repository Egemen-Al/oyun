# Kış Dünyası

Egemen ile kız arkadaşı için özel, kış temalı bir 3D dünya: Egemen'in kendi elle yaptığı köy, kendi doku paketiyle tarayıcıda yürünebilir. İleride içinde birlikte LEGO yapılacak.

## Çalıştırma

```
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # dist/
```

- `npm run world`: `kaynak/eggmns.mcworld` dosyasından köy bölgesini `public/world/` altına çıkarır (Python 3.9+).
- `npm run textures`: `kaynak/pack.zip` dokularını çıkarır, eksik blokları çizer, atlas üretir.
- Adresin sonuna `?olcum` eklenirse cihazda performans tablosu çıkar.
- `galeri.html`: çizilen dokuların onay galerisi.

## Kaynaklar ve haklar

- Köy haritası ve doku paketi Egemen'e aittir (Egemen'in kendi elle yaptığı dünya ve paket). İzinsiz kopyalanamaz.
- Paketin kapsamadığı bloklar için dokular bu proje için yeniden çizilmiştir.
- Mojang/Minecraft'a ait doku, model ya da ses dosyası içermez. Minecraft, Mojang AB'nin markasıdır; bu proje onlarla ilişkili değildir.
- LEGO parça verileri (sonraki aşama) [LDraw](https://www.ldraw.org) kütüphanesinden alınacaktır, CC BY 4.0 lisanslıdır; atıf zorunludur.
- LEGO®, LEGO Grubu'nun markasıdır; bu proje LEGO Grubu ile ilişkili değildir ve onun tarafından desteklenmez. Resmi talimat kitapçıklarına sadece bağlantı verilir, kopyaları barındırılmaz.
