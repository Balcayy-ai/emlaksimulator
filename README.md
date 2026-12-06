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
npm run build:glb   # Blender 5.3 ile .blend ve public/models/vadi-rezidans.glb üretir
npm run typecheck   # TypeScript tip kontrolü
npm run lint        # oxlint statik analiz
npm test            # Vitest birim testleri
npm run build       # Üretim derlemesi
```

## Mevcut Özellikler (Faz 1 — Mimari & Prosedürel Three.js)

- **4 bloklu parametrik site (`Bi Yaşam Evleri`)**: A (8 kat), B (8 kat), C (10 kat), D (12 kat) — toplam 152 daire, deterministik örnek veri.
- **Doğrudan daire arama & URL eşitleme**: `D20`, `D-20`, `D Blok 20`, `D blok 20. daire` sorgularını çözer; seçimi `?daire=D-20` adres parametresiyle eşitler.
- **Kat kesiti (Cutaway)**: Seçili dairenin bulunduğu blokta üst katları ve tavan döşemesini kaldırır; dairenin kat içindeki konumunu net gösterir.
- **Daire tablosu & canlı filtreleme**: Satılık / Opsiyonlu / Satıldı ve 1+1 / 2+1 / 3+1 filtreleri 3D sahneyi ve kat tablosunu eşzamanlı günceller.
- **Yumuşak kamera geçişleri**: Daireye, bloğa veya genel görünüme üstel sönümlemeli (`MathUtils.damp`) geçiş; kullanıcı kamerayı sürüklediği anda kontrolü devreder.
- **Performans & Blender hazırlığı**: Yerel `THREE.InstancedMesh` (boştayken sıfır GPU yüklemesi), sıfır ek React root'lu 3D→2D etiket izdüşümü ve sabit `UNIT_D_020` nesne isimlendirme sözleşmesi.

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
2. **Faz 2 (Tamamlandı):** Blender 5.3 Python üretim betiği (`scripts/blender/build_site.py`), mimari detaylar (doğramalar, ahşap cephe çıtaları, cam balkonlar, çatı pergolaları, havuzlu sosyal avlu, ön bulvar, otopark, araçlar, peyzaj, çevre mahalle kütleleri), `.blend` + `.glb` dışa aktarımı ve Gündüz / Gün Batımı / Akşam dinamik aydınlatması.
3. **Faz 3 (Sıradaki):** Seçilen dairenin içine giriş (`viewMode: 'interior'`), 2D/3D kat planı ve oda gezintisi.
4. **Faz 4:** `ProjectRepository` arayüzünün `SupabaseProjectRepository` ile gerçeklenerek canlı satış verilerine bağlanması.
