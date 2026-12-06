# Yazılım Mimarisi

Bu doküman `emlaksimulator` projesinin katman sınırlarını, bağımlılık yönünü ve sonraki fazlara (Blender GLB, iç gezinti, `bigayrimenkul.tr` / Supabase entegrasyonu) geçiş noktalarını tanımlar.

## 1. Katmanlar ve Bağımlılık Yönü

Bağımlılıklar her zaman aşağıdan yukarıya değil, **çekirdeğe doğru** akar:

```text
  src/app/      (yaşam döngüsü: veri yükleme, URL, klavye)
     │
     ├──► src/ui/       (satış ofisi arayüzü — Three.js içermez)
     ├──► src/scene/    (Three.js / R3F 3D görselleştirme ve kamera)
     │       │
     ▼       ▼
  src/store/    (Zustand uygulama durumu)
     │
     ├──► src/data/     (ProjectRepository — örnek veri veya Supabase)
     ▼
  src/domain/   (saf TypeScript tipleri, kurallar, filtre, sorgu ayrıştırıcı)
```

### Temel Sınır Kuralları

| Katman | Ne İçerir? | Yasak Bağımlılıklar |
| :--- | :--- | :--- |
| `src/domain/` | `Project`, `Block`, `Unit`, `parseUnitQuery`, `matchesFilter` | React, Three.js, Zustand, tarayıcı API'leri |
| `src/data/` | `ProjectRepository` arayüzü, `SampleProjectRepository` | React, Three.js, Zustand |
| `src/store/` | `useSimulatorStore`, `visibleFloorCountFor` | Three.js, DOM |
| `src/scene/` | `SimulatorCanvas`, `BlockModel`, `SiteGround`, `CameraRig`, `SceneOverlay`, `layout.ts`, `meshNames.ts` | `src/ui/` |
| `src/ui/` | `TopBar`, `UnitTable`, `UnitDetailPanel`, `ControlBar` | `three`, `@react-three/*`, `src/scene/layout` |

## 2. Veri Kaynağı Değişimi (`Sample` → `Supabase`)

Tüm uygulama projeyi yalnızca `ProjectRepository` üzerinden okur (`src/data/projectRepository.ts`):

```ts
export interface ProjectRepository {
  getProject(projectId: string): Promise<Project>
}
```

`bigayrimenkul.tr` sistemine bağlanırken:
1. Supabase'de `sim_projects`, `sim_blocks` ve `sim_units` tabloları oluşturulur.
2. `SupabaseProjectRepository` bu tabloları okuyup `Project` tipine dönüştürür.
3. İsteğe bağlı olarak Supabase Realtime aboneliği ile bir dairenin `status` alanı (`available` → `sold`) güncellendiğinde `useSimulatorStore` canlı olarak güncellenir; 3D sahnedeki renk anında değişir.
4. `src/scene/` ve `src/ui/` dosyalarında **hiçbir değişiklik gerekmez**.

## 3. 3D Sahne Değişimi (Prosedürel → Blender GLB)

Faz 1'de `BlockModel.tsx`, `BUILDING_DIMENSIONS` ölçülerine göre binaları `THREE.InstancedMesh` ile koddan üretir.

Faz 2'de Blender'dan gelen `.glb` sahnesi yüklendiğinde:
- `src/scene/meshNames.ts` içindeki `unitIdFromMeshName` fonksiyonu GLB'deki mesh adlarını (`UNIT_D_020`, `BALCONY_D_020`, `SLAB_D_05`, `CORE_D`) domain'deki `UnitId` (`D-20`) ile eşler.
- Aynı `useSimulatorStore` seçimi, filtre durumu ve kat kesiti (`visibleFloorCountFor`) GLB düğümlerinin görünürlüğünü ve vurgu materyalini sürer.
- Kamera odaklaması ya `layout.ts` koordinatlarını ya da GLB mesh bounding-box merkezini kullanır.

Ayrıntılı Blender ölçü ve isimlendirme kuralları için: [BLENDER_CONTRACT.md](./BLENDER_CONTRACT.md).

## 4. İç Gezinti Genişleme Noktası (Faz 3)

`useSimulatorStore` içinde `viewMode` alanı şimdiden `'exterior'` olarak tanımlıdır. Faz 3'te:
- `ViewMode = 'exterior' | 'interior'` olarak genişletilir.
- `UnitDetailPanel` içindeki `"İç Gezinti"` butonu `enterInterior(unit.id)` aksiyonunu tetikler.
- `SimulatorCanvas`, `viewMode === 'interior'` iken seçili dairenin `layout` (`1+1`, `2+1`, `3+1`) tipine ait iç mekan sahnesini (prosedürel oda planı veya Blender iç mekan `.glb`'si) ve birinci şahıs / yörünge iç kamerasını yükler.

## 5. `bigayrimenkul.tr` Entegrasyon Seçenekleri

Bu repo bağımsız geliştirilip test edilirken `bigayrimenkul.tr` içine iki yoldan biriyle alınabilir:
- **Paket / Alt Modül olarak:** `SimulatorCanvas` + UI katmanı lazy-load edilen `/simulasyon/:projectId` rotasına gömülür; ana sayfa paket boyutu etkilenmez.
- **Bağımsız derleme (alt yol / iframe):** `dist/` çıktısı mevcut domain altında `/simulasyon/` yolundan servis edilir; ayrı domain maliyeti veya CORS sorunu doğmaz.
