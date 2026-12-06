# Blender → Three.js Sahne Sözleşmesi (Faz 2)

Faz 1'de binalar Three.js ile prosedürel olarak kurulmuştur. Faz 2'de mimari cephe detayları, malzeme dokuları ve aydınlatma Blender'da hazırlanıp `.glb` (glTF 2.0) olarak dışa aktarılacaktır.

Web kodunun seçim, hover, fiyat/durum renklendirmesi ve kat kesitini ek ayar yapmadan çalıştırabilmesi için Blender sahnesi aşağıdaki sözleşmeye uymalıdır.

## 1. Birim ve Koordinat Sistemi

- **Ölçek:** `1 Blender Unit = 1 metre` (Scene Properties → Units → Metric, Scale `1.0`).
- **Eksen:** Blender Z-up çalışır; glTF 2.0 dışa aktarımında **+Y Up** seçeneği açık bırakılır.
  - Three.js `+X` = Doğu (sağ)
  - Three.js `+Z` = Güney (ön cadde tarafı)
  - Three.js `+Y` = Yukarı (kat yüksekliği)
- **Transformlar:** Dışa aktarımdan önce tüm nesnelerde `Ctrl+A → Apply Rotation & Scale` uygulanır.

## 2. Referans Ölçüler (`src/scene/sceneConfig.ts`)

| Parametre | Değer (m) | Açıklama |
| :--- | :---: | :--- |
| `unitWidth` | `9.0` | Tek daire cephe genişliği |
| `unitDepth` | `8.0` | Tek daire derinliği |
| `corridorDepth` | `3.0` | Orta çekirdek / koridor derinliği |
| `floorHeight` | `3.1` | Kat yüksekliği (döşeme üstünden döşeme üstüne) |
| `slabThickness` | `0.3` | Döşeme kalınlığı |
| `slabOverhang` | `0.35` | Cepheden dışarı döşeme çıkması |
| `balconyDepth` | `1.6` | Balkon derinliği |
| `balconyWidthRatio` | `0.7` | Daire genişliğine göre balkon oranı (`6.3 m`) |
| `railingHeight` | `1.1` | Balkon korkuluk yüksekliği |
| `coreRoofHeight` | `2.8` | Çatı merdiven/asansör kulesi yüksekliği |

### Blok Yerleşimi (`src/data/sampleProject.ts`)

| Blok | Kat Sayısı | Daire Sayısı | Konum `(x, z)` (m) | Dönüş `rotationY` |
| :---: | :---: | :---: | :---: | :---: |
| `A` | 8 | 32 (`A-1`..`A-32`) | `(-18, 16)` | `0` |
| `B` | 8 | 32 (`B-1`..`B-32`) | `(18, 16)` | `0` |
| `C` | 10 | 40 (`C-1`..`C-40`) | `(-18, -22)` | `0` |
| `D` | 12 | 48 (`D-1`..`D-48`) | `(18, -22)` | `0` |

## 3. Nesne İsimlendirme Sözleşmesi (`src/scene/meshNames.ts`)

Etkileşimli her nesne aşağıdaki ad şablonunu kullanmalıdır. Web tarafı Blender'ın otomatik eklediği `.001` soneklerini tolere eder ancak ana kalıp korunmalıdır.

| Desen | Örnek | Görev |
| :--- | :--- | :--- |
| `UNIT_<BLOK>_<000>` | `UNIT_D_020` | Daire gövdesi (raycast hedefi, durum/seçim rengi, kat kesiti) |
| `BALCONY_<BLOK>_<000>` | `BALCONY_D_020` | Daire balkonu (raycast hedefi, kat kesiti) |
| `SLAB_<BLOK>_<00>` | `SLAB_D_04` | Kat döşemesi (`00` = zemin, son değer = çatı; kat kesiti) |
| `CORE_<BLOK>` | `CORE_D` | Çekirdek / asansör-merdiven kulesi |
| `SITE_*` | `SITE_ROADS`, `SITE_TREES` | Zemin, yol, peyzaj (etkileşimsiz) |

### Numaralandırma Kuralı

- Zemin kat = `0` (`001..004`), 1. kat = `1` (`005..008`), ..., 4. kat = `4` (`017..020`).
- Kat içi slot sırası (saat yönü, blok yerel ekseninde):
  - Slot `0`: ön-sol (`-X, +Z`) — `3+1`
  - Slot `1`: ön-sağ (`+X, +Z`) — `2+1`
  - Slot `2`: arka-sağ (`+X, -Z`) — `3+1`
  - Slot `3`: arka-sol (`-X, -Z`) — `1+1`

## 4. Aydınlatma ve Materyal Notları

- **PBR (Principled BSDF):** Tüm materyaller glTF 2.0 uyumlu `Principled BSDF` düğümü kullanmalıdır.
- **Işık Fırınlama (Lightmapping):** Küresel aydınlatma (Cycles GI) ve ambient occlusion kanalları `UVMap_Lightmap` (2. UV kanalı) üzerine bake edilip web tarafında `lightMap` / `aoMap` olarak bağlanır; böylece ofis bilgisayarlarında ve mobil cihazlarda 60 FPS korunur.
- **Durum Vurgusu:** Gerçek cephe materyali bozulmadan durum göstermek için, `UNIT_*` mesh'leri üzerine yarı saydam renk katmanı veya emissive vurgu uygulanır.
- **Dışa Aktarım (Export):**
  - Format: `glTF Binary (.glb)`
  - Include: Selected Objects / Visible Objects, Custom Properties kapalı, Cameras/Lights ihtiyaca göre.
  - Mesh: Apply Modifiers açık, Normals & UVs açık.
  - Sıkıştırma: Draco mesh compression + WebP/KTX2 dokular (hedef toplam dosya boyutu `< 8 MB`).
  - Hedef dizin: `public/models/<projectId>.glb`
