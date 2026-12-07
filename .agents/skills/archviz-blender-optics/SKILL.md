---
name: archviz-blender-optics
description: Project-specific Blender 5.3 ArchViz modeling, NOAA/Beer-Lambert optical solar simulation, and Three.js N8AO/Bloom pipeline rules for emlaksimulator.
---

# ArchViz Blender 5.3 + Fiziksel Optik Pipeline (`emlaksimulator`)

Bu skill yalnızca `emlaksimulator` projesine özel mimari modelleme, optik güneş/gölge kuralları ve `.glb` üretim sözleşmesini tanımlar.

## 1. Blender 5.3 Mimari + Çevre Kuralları (`scripts/blender/build_site.py`)
- **Ölçek & Eksen:** `1 BU = 1 m`. Three.js `(tx, ty, tz)` → Blender `(tx, -tz, ty)`; `export_yup=True` ile glTF 2.0 dışa aktarıldığında milimetrik hiza korunur.
- **Mesh Paylaşımı:** Aynı `(side, front, has_balcony)` daire/balkon/döşeme tipleri tek `bpy.data.meshes` paylaşır; her örnek benzersiz sözleşme adıyla (`UNIT_D_020`, `BALCONY_D_020`, `SLAB_D_04`) sahneye bağlanır. Bu sayede 110K üçgenli sahne Draco olmadan ~2 MB kalır.
- **Pahlı Kenar & Kutu UV:** Kat döşeme çıkmalarında `bmesh.ops.bevel` ile ince pah, tüm mesh'lerde dünya ölçekli kutu UV (`apply_box_uvs`) uygulanır ki eğik güneşte keskin parıltı ve pürüzsüz prosedürel PBR kabartma dokuları çalışsın.
- **Çevre:** `r > 148 m` dışında yükselen vadi topografyası (`SITE_VALLEY_TERRAIN`), refüjlü 4 şeritli bulvar, trafik ışıkları, otobüs durağı, bulvar karşısı kafe pavyonları, 3 mimari tipte çevre yapılar ve sosyal havuz/park alanı.

## 2. Fiziksel Optik & Güneş Kuralları (`src/scene/solar.ts`, `SkyDome.tsx`, `SimulatorCanvas.tsx`)
- **NOAA Küresel Astronomi:** Enlem `φ = 39.93°K` (Ankara), mevsimsel deklinasyon `δ ∈ {+23.44°, 0°, -23.44°}` ile gerçek yükseklik `α` ve azimut `A`.
- **Kasten–Young Hava Kütlesi + Beer–Lambert Geçirgenlik:** `AM(z)` ve Rayleigh `λ^-4` kanal bazlı optik derinlik (`τ_R=0.095, τ_G=0.185, τ_B=0.375`) ile sabah/öğle/akşama doğru gerçek renk sıcaklığı (2450K–5850K) ve ışınım.
- **Purkinje Gece Kontrastı:** Gece `scene.environmentIntensity ≈ 0.12`, gümüşi-mavi ay ışığı (`4100 K`) ve karşıt 2700–3000K sıcak pratik ışıklar (kademeli yanan daire pencereleri, balkon spotları, lobi, kafe, sokak lambaları, araç far/stopları, turkuaz su altı havuz).
- **Post-Processing:** `<N8AO>` (temas gölgesi / ortam kapatma) + HDR `<Bloom luminanceThreshold={1.08} />` + `<ToneMapping mode={ToneMappingMode.ACES_FILMIC} />`.
- **Gerçek 3D Gölge Testi:** `evaluateUnitSunlight` seçili daireden güneşe ışın-AABB testiyle karşı blok gölgesini (özellikle kış alçak güneşinde) hesaplar.

## 3. Doğrulama Kapısı
- `npm run build:glb` → nesne/üçgen/boyut raporu
- `npm run typecheck && npm run lint && npm test && npm run build`
- Chrome DevTools ile 4 vakit (Sabah, Öğle, Akşama Doğru, Akşam) + Kış/Yaz gölge farkı + 0 konsol hatası kontrolü.
