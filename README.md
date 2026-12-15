# Emlak Simülatörü

Gayrimenkul satış ofisleri için etkileşimli 3D blok, kat ve daire simülasyonu.

Müşteri veya satış danışmanı tek bir sahnede projeyi 3D inceleyebilir, **`D 20`** veya **`D Blok 20. daire`** yazarak doğrudan ilgili daireye odaklanabilir, üst katları keserek kat yerleşimini görebilir, durum/oda filtresi uygulayabilir ve `?daire=D-20` bağlantısını paylaşabilir.

## Hızlı Başlangıç

```bash
npm install
npm run dev
```

Doğrulama komutları:

```bash
npm run build:glb        # Blender 5.3 ile .blend ve public/models/vadi-rezidans.glb üretir
npm run build:interiors  # Blender 5.3 ile public/models/interior-kit.glb üretir
npm run build:hero       # Khronos & Poly Haven CC0 stüdyo mobilyalarını interior-hero.glb paketler
npm run typecheck        # TypeScript tip kontrolü
npm run lint             # oxlint statik analiz
npm test                 # Vitest birim testleri
npm run build            # Üretim derlemesi
```

## Mevcut Özellikler

- **4 bloklu mimari rezidans (`Vadi Rezidans · Çayyolu / Ankara`)**: A (8 kat), B (8 kat), C (10 kat), D (12 kat) — toplam 152 daire, Blender 5.3 ile üretilmiş 109.950 üçgenli PBR `.glb` site modeli, vadi topoğrafyası, çift şeritli bulvar, havuzlu avlu ve kafe terası.
- **Fiziksel NOAA güneş, atmosfer ve 24 saat zaman döngüsü**: Ankara 39.93°K güneş azimut/yükseklik hesabı, Yaz/Bahar/Kış mevsim eğimleri, Kasten–Young hava kütlesi + Beer–Lambert RGB atmosferik sönümleme, Rayleigh/Mie gökyüzü kubbesi, 4K gölgeler, N8AO + HDR Bloom, bloklar arası gerçek 3D Ray–AABB gölge tespiti ve 1 dakikada 24 saatlik canlı döngü.
- **Daire içi 3D gezinti & 2D interaktif kat planı (Faz 3)**: Seçilen dairenin tipine (`1+1` / `2+1` / `3+1`), gerçek pusula cephesine (`facing`) ve balkon durumuna göre talep üzerine (`React.lazy`) yüklenen 3D iç mekân; Blender 5.3 mobilya kiti + Khronos/Poly Haven stüdyo taranmış hero mobilyaları (`interior-hero.glb`), Google Flow AI & Poly Haven PBR Diffuse/Normal/Roughness haritaları, pişirilmiş `ContactShadows`, **Maket Bakışı (Dollhouse)** ve **1. Şahıs Yürüyüş (`WASD` / sürükle-bak / kademeli asma tavan)** modları, canlı güneş yönü pusulalı 2D SVG kat planı ve `?daire=B-29&mod=ic` doğrudan paylaşım bağlantısı.
- **Doğrudan daire arama & Mobil Bottom-Sheet arayüzü**: `⌘K` komut paletinden `D20`, `D-20`, `D Blok 20` sorguları, isteğe bağlı kat kesiti, canlı durum/oda filtreleme, sıfır ek React root'lu 3D→2D etiket izdüşümü ve `<= 960px` mobil cihazlarda kaydırılabilir bottom-sheet (`Daireler`, `Daire Detayı`, `Kat Planı`) deneyimi.

## Klasör Yapısı

```text
src/
├── domain/      # Saf tip tanımları, numaralandırma, arama ve filtre (React/Three yok)
├── data/        # ProjectRepository sınırı ve deterministik örnek proje üreteci
├── store/       # Zustand tek doğruluk kaynağı (seçim, filtre, kesit, blok odağı)
├── scene/       # Three.js / R3F sahne, layout matematiği, Blender isim sözleşmesi
├── ui/          # 3D'den bağımsız satış ofisi arayüzü (TopBar, UnitTable, Detail, ControlBar)
└── app/         # Yaşam döngüsü kancaları (yükleyici, URL eşitleme, klavye kısayolları)
docs/
├── ARCHITECTURE.md      # Katmanlı mimari, veri/entegresyon sınırları, yol haritası
└── BLENDER_CONTRACT.md  # Faz 2 Blender modelleme, aydınlatma ve GLB dışa aktarım sözleşmesi
```

## Yol Haritası

1. **Faz 1 (Tamamlandı):** Yazılım mimarisi, domain modeli, prosedürel Three.js sahnesi, daire seçimi, kat kesiti ve 21st.dev tarzı mimari sunum arayüzü (`⌘K` arama + yüzen dock).
2. **Faz 2 (Tamamlandı):** Blender 5.3 Python üretim betiği (`scripts/blender/build_site.py`), vadi/bulvar/kafe/havuzlu çevre, fiziksel NOAA + Beer–Lambert optik atmosfer, N8AO + Bloom, 4 vakit + 1 dk = 24 saat zaman döngüsü ve bloklar arası 3D gölge analizi.
3. **Faz 3 (Tamamlandı):** Seçilen dairenin içine giriş (`viewMode: 'interior'`), gerçek pusula cepheli 3D iç mekân, Maket Bakışı & 1. Şahıs (`WASD`) yürüyüş ve canlı güneş pusulalı interaktif 2D SVG kat planı haritası.
4. **Faz 4:** `ProjectRepository` arayüzünün `SupabaseProjectRepository` ile gerçeklenerek canlı satış verilerine bağlanması.

## 3D Varlık & PBR Doku Lisansları

`public/models/interior-hero.glb` ve `public/textures/interior/` altında kullanılan açık kaynaklı stüdyo varlıkları:

- **DiffuseTransmissionPlant** ([KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets)): **CC-BY-4.0** — © 2024 Darmstadt Graphics Group GmbH, uyarlayan Eric Chadwick; özgün model Rico Cilliers (Poly Haven).
- **SheenChair** (© 2020 Wayfair, LLC / Eric Chadwick) ve **GlassVaseFlowers** (Eric Chadwick & Rico Cilliers) — **CC0 1.0** ([KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets)).
- **Poly Haven 3D Modeller & PBR Dokular** (`mid_century_lounge_chair`, `modern_coffee_table_01`, `modern_ceiling_lamp_01`, `modern_arm_chair_01`, `ceramic_vase_01`, `dining_chair_02`, `marble_tiles`, `wood_floor_deck`, `white_plaster_02`) — **CC0 1.0** ([polyhaven.com](https://polyhaven.com)).
