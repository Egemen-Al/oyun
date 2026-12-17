# Kış Dünyası

Kış temalı, tarayıcıda yürünebilir bir 3D köy.

## Çalıştırma

```
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # dist/
```

- `npm run world`: yerel `kaynak/` klasöründeki dünyadan (depoda yok) köy bölgesini `public/world/` altına çıkarır (Python 3.9+).
- `npm run textures`: `kaynak/pack.zip` dokularını çıkarır, eksik blokları çizer, atlas üretir.
- Adresin sonuna `?olcum` eklenirse cihazda performans tablosu çıkar.
- `galeri.html`: çizilen dokuların onay galerisi.

## Kaynaklar ve haklar

- Köy haritası ve doku paketi Egemen'e aittir (Egemen'in kendi elle yaptığı dünya ve paket). İzinsiz kopyalanamaz.
- Paketin kapsamadığı bloklar için dokular bu proje için yeniden çizilmiştir.
- Mojang/Minecraft'a ait doku, model ya da ses dosyası içermez. Minecraft, Mojang AB'nin markasıdır; bu proje onlarla ilişkili değildir.
- LEGO parça verileri [LDraw](https://www.ldraw.org) parça kütüphanesinden (LDraw.org katkıcıları) dönüştürülmüştür, CC BY 4.0 lisanslıdır. Dönüştürücü: `tools/lego/convert.mjs`.
- Mağazadaki set modelleri [LDraw Resmi Model Arşivi](https://library.ldraw.org/omr)nden alınmıştır (CC BY 4.0, her modelin yazarı dosyasında yazılı; örn. 40776 ve 40866: Philippe Hurbain). Yapım sırası ve torbalar: `tools/lego/sets.mjs`.
- LEGO®, LEGO Grubu'nun markasıdır; bu proje LEGO Grubu ile ilişkili değildir ve onun tarafından desteklenmez. Resmi talimat kitapçıklarına sadece bağlantı verilir, kopyaları barındırılmaz.
