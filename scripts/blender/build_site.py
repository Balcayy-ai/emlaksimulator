"""
Vadi Rezidans — Blender 5.3 Prosedürel Mimari + Çevre Üretim Betiği (Faz 2).

Tek kaynak sözleşmesi (docs/BLENDER_CONTRACT.md & src/scene/sceneConfig.ts):
  - Ölçek: 1 Blender Unit = 1 metre
  - Eksen dönüşümü: Three.js (tx, ty, tz) -> Blender (tx, -tz, ty)
    glTF 2.0 `export_yup=True` dışa aktarımında birebir Three.js koordinatlarına oturur.
  - Nesne adları:
      UNIT_<BLOK>_<000>     (etkileşimli daire modülü; çoklu materyal: sıva, doğrama, cam, ahşap, iç ışık)
      BALCONY_<BLOK>_<000>  (balkon döşemesi, cam korkuluk, küpeşte)
      SLAB_<BLOK>_<00>      (kat döşemesi + gölge derzi; 00 = zemin, son = çatı)
      CORE_<BLOK>           (merkezi çekirdek)
      ROOF_<BLOK>           (çatı parapet + makine dairesi + pergola; kat kesitinde gizlenir)
      PLINTH_<BLOK>         (kaide + giriş saçağı)
      SITE_*                (zemin, havuzlu avlu, yollar, kaldırımlar, otopark, araçlar, peyzaj, çevre yapılar)

Kullanım:
  blender --background --factory-startup --python-exit-code 1 \
    --python scripts/blender/build_site.py -- \
    --glb public/models/vadi-rezidans.glb \
    --blend blender/vadi_rezidans.blend
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---------------------------------------------------------------------------
# Referans ölçüler (src/scene/sceneConfig.ts & src/data/sampleProject.ts ile birebir)
# ---------------------------------------------------------------------------
D = {
    "unitWidth": 9.0,
    "unitDepth": 8.0,
    "corridorDepth": 3.0,
    "floorHeight": 3.1,
    "slabThickness": 0.30,
    "slabOverhang": 0.38,
    "plinthHeight": 0.45,
    "plinthOverhang": 1.15,
    "balconyDepth": 1.60,
    "balconyWidthRatio": 0.70,
    "railingHeight": 1.10,
    "windowWidthRatio": 0.72,
    "windowHeightRatio": 0.64,
    "coreRoofHeight": 2.80,
}

BLOCK_WIDTH = D["unitWidth"] * 2.0  # 18.0 m
BLOCK_DEPTH = D["unitDepth"] * 2.0 + D["corridorDepth"]  # 19.0 m
UNIT_HEIGHT = D["floorHeight"] - D["slabThickness"]  # 2.80 m

# Three.js (x, z) konumları
BLOCKS = [
    {"id": "A", "floorCount": 8, "x": -18.0, "z": 16.0, "rotY": 0.0},
    {"id": "B", "floorCount": 8, "x": 18.0, "z": 16.0, "rotY": 0.0},
    {"id": "C", "floorCount": 10, "x": -18.0, "z": -22.0, "rotY": 0.0},
    {"id": "D", "floorCount": 12, "x": 18.0, "z": -22.0, "rotY": 0.0},
]

# Slot -> (side, front, hasBalconyOnUpperFloors)
SLOTS = {
    0: (-1, 1, True),   # ön-sol (3+1)
    1: (1, 1, True),    # ön-sağ (2+1)
    2: (1, -1, True),   # arka-sağ (3+1)
    3: (-1, -1, False), # arka-sol (1+1)
}


def t2b(tx: float, ty: float, tz: float) -> Vector:
    """Three.js (X, Y-up, Z) noktasını Blender (X, -Z, Y) koordinatına çevirir."""
    return Vector((tx, -tz, ty))


# ---------------------------------------------------------------------------
# Sahne temizleme ve koleksiyon yardımcıları
# ---------------------------------------------------------------------------
def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def make_collection(name: str, parent: Optional[bpy.types.Collection] = None) -> bpy.types.Collection:
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj: bpy.types.Object, col: bpy.types.Collection) -> bpy.types.Object:
    col.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# PBR Materyal kütüphanesi (Blender 5.3 uyumlu — düğümler type ile bulunur)
# ---------------------------------------------------------------------------
def make_pbr_material(
    name: str,
    base_color: Tuple[float, float, float, float],
    roughness: float = 0.6,
    metallic: float = 0.0,
    alpha: float = 1.0,
    emission: Optional[Tuple[float, float, float]] = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def build_materials() -> Dict[str, bpy.types.Material]:
    return {
        # Daire çoklu materyalleri — Three.js tarafında adıyla seçici olarak yönetilir
        "Mat_UnitPlaster": make_pbr_material("Mat_UnitPlaster", (0.94, 0.92, 0.88, 1.0), roughness=0.62, metallic=0.02),
        "Mat_Mullion": make_pbr_material("Mat_Mullion", (0.11, 0.12, 0.14, 1.0), roughness=0.35, metallic=0.72),
        "Mat_WindowGlass": make_pbr_material("Mat_WindowGlass", (0.14, 0.24, 0.34, 1.0), roughness=0.08, metallic=0.45),
        "Mat_WoodAccent": make_pbr_material("Mat_WoodAccent", (0.48, 0.31, 0.18, 1.0), roughness=0.58, metallic=0.02),
        "Mat_InteriorGlow": make_pbr_material(
            "Mat_InteriorGlow",
            (0.95, 0.88, 0.74, 1.0),
            roughness=0.7,
            emission=(1.0, 0.82, 0.52),
            emission_strength=0.18,
        ),
        # Yapı elemanları
        "Mat_Slab": make_pbr_material("Mat_Slab", (0.93, 0.91, 0.87, 1.0), roughness=0.78),
        "Mat_SlabTrim": make_pbr_material("Mat_SlabTrim", (0.19, 0.20, 0.22, 1.0), roughness=0.42, metallic=0.35),
        "Mat_Plinth": make_pbr_material("Mat_Plinth", (0.68, 0.65, 0.60, 1.0), roughness=0.82),
        "Mat_Core": make_pbr_material("Mat_Core", (0.76, 0.74, 0.70, 1.0), roughness=0.85),
        "Mat_BalconyGlass": make_pbr_material(
            "Mat_BalconyGlass", (0.58, 0.75, 0.85, 1.0), roughness=0.06, metallic=0.12, alpha=0.36
        ),
        "Mat_LobbyGlow": make_pbr_material(
            "Mat_LobbyGlow", (1.0, 0.9, 0.72, 1.0), roughness=0.4, emission=(1.0, 0.84, 0.56), emission_strength=0.9
        ),
        # Site & çevre
        "Mat_Ground": make_pbr_material("Mat_Ground", (0.83, 0.81, 0.77, 1.0), roughness=0.96),
        "Mat_SitePad": make_pbr_material("Mat_SitePad", (0.88, 0.86, 0.81, 1.0), roughness=0.9),
        "Mat_Paving": make_pbr_material("Mat_Paving", (0.78, 0.75, 0.70, 1.0), roughness=0.86),
        "Mat_Grass": make_pbr_material("Mat_Grass", (0.48, 0.59, 0.42, 1.0), roughness=0.92),
        "Mat_ParkGrass": make_pbr_material("Mat_ParkGrass", (0.55, 0.64, 0.48, 1.0), roughness=0.94),
        "Mat_Asphalt": make_pbr_material("Mat_Asphalt", (0.24, 0.25, 0.27, 1.0), roughness=0.88),
        "Mat_RoadStripe": make_pbr_material("Mat_RoadStripe", (0.92, 0.91, 0.88, 1.0), roughness=0.72),
        "Mat_Sidewalk": make_pbr_material("Mat_Sidewalk", (0.75, 0.73, 0.69, 1.0), roughness=0.88),
        "Mat_PoolWater": make_pbr_material("Mat_PoolWater", (0.16, 0.55, 0.66, 1.0), roughness=0.06, metallic=0.1),
        "Mat_PoolCoping": make_pbr_material("Mat_PoolCoping", (0.91, 0.89, 0.84, 1.0), roughness=0.72),
        "Mat_TimberDeck": make_pbr_material("Mat_TimberDeck", (0.54, 0.38, 0.24, 1.0), roughness=0.68),
        "Mat_WallStone": make_pbr_material("Mat_WallStone", (0.72, 0.70, 0.65, 1.0), roughness=0.85),
        "Mat_Trunk": make_pbr_material("Mat_Trunk", (0.34, 0.25, 0.18, 1.0), roughness=0.92),
        "Mat_FoliageLight": make_pbr_material("Mat_FoliageLight", (0.38, 0.52, 0.31, 1.0), roughness=0.86),
        "Mat_FoliageDark": make_pbr_material("Mat_FoliageDark", (0.24, 0.38, 0.23, 1.0), roughness=0.88),
        "Mat_Hedge": make_pbr_material("Mat_Hedge", (0.29, 0.44, 0.26, 1.0), roughness=0.9),
        "Mat_LampPole": make_pbr_material("Mat_LampPole", (0.14, 0.15, 0.17, 1.0), roughness=0.38, metallic=0.75),
        "Mat_LampGlow": make_pbr_material(
            "Mat_LampGlow", (1.0, 0.92, 0.75, 1.0), roughness=0.2, emission=(1.0, 0.86, 0.58), emission_strength=1.4
        ),
        # Çevre bağlam yapıları (nötr mimari maket kütlesi)
        "Mat_ContextBuilding": make_pbr_material("Mat_ContextBuilding", (0.86, 0.84, 0.80, 1.0), roughness=0.88),
        "Mat_ContextRoof": make_pbr_material("Mat_ContextRoof", (0.79, 0.77, 0.73, 1.0), roughness=0.9),
        "Mat_ContextWindow": make_pbr_material("Mat_ContextWindow", (0.64, 0.66, 0.68, 1.0), roughness=0.42, metallic=0.15),
        # Minimalist mimari araçlar
        "Mat_CarLight": make_pbr_material("Mat_CarLight", (0.85, 0.84, 0.81, 1.0), roughness=0.32, metallic=0.25),
        "Mat_CarDark": make_pbr_material("Mat_CarDark", (0.22, 0.24, 0.28, 1.0), roughness=0.30, metallic=0.35),
        "Mat_CarGlass": make_pbr_material("Mat_CarGlass", (0.14, 0.19, 0.24, 1.0), roughness=0.08, metallic=0.45),
        "Mat_Wheel": make_pbr_material("Mat_Wheel", (0.10, 0.10, 0.11, 1.0), roughness=0.85),
    }


# ---------------------------------------------------------------------------
# BMesh geometri yardımcıları (saf data API, yüksek hız, temiz normaller)
# ---------------------------------------------------------------------------
def add_box(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    size: Tuple[float, float, float],
    mat_idx: int = 0,
    rot_z: float = 0.0,
) -> None:
    """Blender uzayında (cx, cy, cz) merkezli ve (sx, sy, sz) boyutlu prizma ekler."""
    sx, sy, sz = size
    mat = Matrix.Translation(center) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Diagonal((sx, sy, sz, 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = set(res["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_box_t(
    bm: bmesh.types.BMesh,
    tx: float,
    ty: float,
    tz: float,
    sx: float,
    sy: float,
    sz: float,
    mat_idx: int = 0,
    rot_y: float = 0.0,
) -> None:
    """Three.js merkez (tx, ty, tz) ve boyut (sx, sy-height, sz-depth) ile Blender prizması ekler."""
    c = t2b(tx, ty, tz)
    # Three.js Y rotasyonu = Blender Z rotasyonu (sağ el kuralıyla uyumlu)
    add_box(bm, (c.x, c.y, c.z), (sx, sz, sy), mat_idx=mat_idx, rot_z=rot_y)


def add_cylinder_t(
    bm: bmesh.types.BMesh,
    tx: float,
    ty: float,
    tz: float,
    r_bottom: float,
    r_top: float,
    height: float,
    segments: int = 8,
    mat_idx: int = 0,
) -> None:
    c = t2b(tx, ty, tz)
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=r_bottom,
        radius2=r_top,
        depth=height,
        matrix=Matrix.Translation(c),
    )
    verts = set(res["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_icosphere_t(
    bm: bmesh.types.BMesh,
    tx: float,
    ty: float,
    tz: float,
    rx: float,
    ry: float,
    rz: float,
    subdivisions: int = 1,
    mat_idx: int = 0,
) -> None:
    c = t2b(tx, ty, tz)
    mat = Matrix.Translation(c) @ Matrix.Diagonal((rx, rz, ry, 1.0))
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0, matrix=mat)
    verts = set(res["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def finalize_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    materials: List[bpy.types.Material],
    col: bpy.types.Collection,
    location_t: Tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    loc = t2b(*location_t)
    obj.location = loc
    return link_obj(obj, col)


# ---------------------------------------------------------------------------
# Mimari Daire, Balkon, Döşeme ve Blok Üreticileri
# ---------------------------------------------------------------------------
def build_unit_mesh(
    mesh_name: str,
    side: int,
    front: int,
    has_balcony: bool,
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Mesh:
    """
    Paylaşılan daire modülü geometrisi (aynı (side, front, has_balcony) tipi tek mesh paylaşır):
      slot 0: Mat_UnitPlaster (Three.js'te durum rengi/seçim vurgusu alır)
      slot 1: Mat_Mullion (koyu antrasit doğrama çerçeve + kayıtlar)
      slot 2: Mat_WindowGlass (yansıtıcı koyu mimari cam)
      slot 3: Mat_WoodAccent (dikey ahşap cephe çıtaları)
      slot 4: Mat_InteriorGlow (cam arkasında sıcak iç mekan parıltısı)
    """
    bm = bmesh.new()
    w = D["unitWidth"] - 0.14   # 8.86
    h = UNIT_HEIGHT             # 2.80
    d = D["unitDepth"] - 0.14   # 7.86

    # Ana sıvalı gövde
    add_box_t(bm, 0.0, 0.0, 0.0, w, h, d, mat_idx=0)

    # Ön/arka ana cephe panoramik pencere açıklığı (cephe yönü: front * d/2)
    win_w = w * 0.66
    win_h = h * 0.72
    # Pencereyi köşeden hafif ortaya kaydır, diğer kenara ahşap çıta paneli koy
    win_cx = -side * 0.65
    win_cy = 0.08
    fz = front * (d / 2.0)

    # Sıcak iç mekan parıltı katmanı (camın hemen arkasında)
    add_box_t(bm, win_cx, win_cy, fz + front * 0.015, win_w - 0.18, win_h - 0.18, 0.02, mat_idx=4)
    # Cam düzlemi
    add_box_t(bm, win_cx, win_cy, fz + front * 0.045, win_w - 0.12, win_h - 0.12, 0.03, mat_idx=2)

    # Antrasit doğrama dış çerçeve (üst, alt, sol, sağ)
    ft = 0.09
    fd = 0.12
    add_box_t(bm, win_cx, win_cy + win_h / 2.0 - ft / 2.0, fz + front * 0.05, win_w, ft, fd, mat_idx=1)
    add_box_t(bm, win_cx, win_cy - win_h / 2.0 + ft / 2.0, fz + front * 0.05, win_w, ft, fd, mat_idx=1)
    add_box_t(bm, win_cx - win_w / 2.0 + ft / 2.0, win_cy, fz + front * 0.05, ft, win_h, fd, mat_idx=1)
    add_box_t(bm, win_cx + win_w / 2.0 - ft / 2.0, win_cy, fz + front * 0.05, ft, win_h, fd, mat_idx=1)

    # Dikey kayıtlar (3 bölmeli modern pencere / sürgülü balkon kapısı)
    for frac in (-0.17, 0.17):
        mx = win_cx + frac * win_w
        add_box_t(bm, mx, win_cy, fz + front * 0.06, 0.065, win_h - ft, 0.10, mat_idx=1)
    # Üst vasistas / yatay kayıt
    add_box_t(bm, win_cx, win_cy + win_h * 0.24, fz + front * 0.06, win_w - ft, 0.055, 0.09, mat_idx=1)

    # Balkonsuz dairelerde Fransız balkon cam korkuluk bariyeri
    if not has_balcony:
        add_box_t(bm, win_cx, win_cy - win_h * 0.26, fz + front * 0.12, win_w - 0.08, 0.05, 0.06, mat_idx=1)

    # Ahşap dikey cephe güneş kırıcı çıtalar (pencere dış kenarında mimari ritim)
    louver_center_x = side * (w / 2.0 - 0.78)
    for i in range(4):
        lx = louver_center_x + (i - 1.5) * 0.28
        add_box_t(bm, lx, 0.0, fz + front * 0.07, 0.09, h - 0.12, 0.14, mat_idx=3)

    # Yan cephe köşe penceresi (side * w/2)
    sx = side * (w / 2.0)
    swin_d = d * 0.42
    swin_h = h * 0.64
    swin_cz = front * 0.85
    add_box_t(bm, sx + side * 0.02, 0.1, swin_cz, 0.03, swin_h - 0.12, swin_d - 0.12, mat_idx=2)
    add_box_t(bm, sx + side * 0.04, 0.1 + swin_h / 2.0 - 0.04, swin_cz, 0.10, 0.08, swin_d, mat_idx=1)
    add_box_t(bm, sx + side * 0.04, 0.1 - swin_h / 2.0 + 0.04, swin_cz, 0.10, 0.08, swin_d, mat_idx=1)
    add_box_t(bm, sx + side * 0.04, 0.1, swin_cz - swin_d / 2.0 + 0.04, 0.10, swin_h, 0.08, mat_idx=1)
    add_box_t(bm, sx + side * 0.04, 0.1, swin_cz + swin_d / 2.0 - 0.04, 0.10, swin_h, 0.08, mat_idx=1)
    add_box_t(bm, sx + side * 0.045, 0.1, swin_cz, 0.09, swin_h - 0.08, 0.06, mat_idx=1)

    unit_mats = [
        mats["Mat_UnitPlaster"],
        mats["Mat_Mullion"],
        mats["Mat_WindowGlass"],
        mats["Mat_WoodAccent"],
        mats["Mat_InteriorGlow"],
    ]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(mesh_name)
    bm.to_mesh(mesh)
    bm.free()
    for m in unit_mats:
        mesh.materials.append(m)
    mesh.update()
    return mesh


def build_balcony_mesh(
    mesh_name: str,
    side: int,
    front: int,
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Mesh:
    """Balkon döşemesi, koyu profil alt baza, şeffaf cam korkuluk ve antrasit küpeşte."""
    bm = bmesh.new()
    bw = D["unitWidth"] * D["balconyWidthRatio"]  # 6.3 m
    bd = D["balconyDepth"]                        # 1.6 m
    st = D["slabThickness"]                       # 0.30 m
    rh = D["railingHeight"]                       # 1.10 m
    # Balkonu pencere hizasına yakın konumla (-side * 0.45)
    ox = -side * 0.45

    # Balkon betonu
    add_box_t(bm, ox, -st / 2.0, 0.0, bw, st, bd, mat_idx=0)
    # Alt profil bant
    add_box_t(bm, ox, -st + 0.04, front * (bd / 2.0 - 0.03), bw + 0.04, 0.08, 0.06, mat_idx=1)

    # Ön cam korkuluk + yan cam korkuluklar
    add_box_t(bm, ox, rh / 2.0, front * (bd / 2.0 - 0.05), bw - 0.08, rh - 0.08, 0.04, mat_idx=2)
    add_box_t(bm, ox - bw / 2.0 + 0.05, rh / 2.0, 0.0, 0.04, rh - 0.08, bd - 0.08, mat_idx=2)
    add_box_t(bm, ox + bw / 2.0 - 0.05, rh / 2.0, 0.0, 0.04, rh - 0.08, bd - 0.08, mat_idx=2)

    # Üst antrasit küpeşte (ön + iki yan) ve köşe dikmeleri
    add_box_t(bm, ox, rh, front * (bd / 2.0 - 0.05), bw, 0.065, 0.075, mat_idx=1)
    add_box_t(bm, ox - bw / 2.0 + 0.05, rh, 0.0, 0.075, 0.065, bd, mat_idx=1)
    add_box_t(bm, ox + bw / 2.0 - 0.05, rh, 0.0, 0.075, 0.065, bd, mat_idx=1)
    for px in (ox - bw / 2.0 + 0.05, ox + bw / 2.0 - 0.05):
        add_box_t(bm, px, rh / 2.0, front * (bd / 2.0 - 0.05), 0.06, rh, 0.06, mat_idx=1)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(mesh_name)
    bm.to_mesh(mesh)
    bm.free()
    for m in [mats["Mat_Slab"], mats["Mat_Mullion"], mats["Mat_BalconyGlass"]]:
        mesh.materials.append(m)
    mesh.update()
    return mesh


def build_slab_mesh(mesh_name: str, mats: Dict[str, bpy.types.Material]) -> bpy.types.Mesh:
    """Paylaşılan kat döşeme bandı + alt ince koyu gölge derzi."""
    bm = bmesh.new()
    sw = BLOCK_WIDTH + D["slabOverhang"] * 2.0
    sd = BLOCK_DEPTH + D["slabOverhang"] * 2.0
    st = D["slabThickness"]
    add_box_t(bm, 0.0, 0.0, 0.0, sw, st, sd, mat_idx=0)
    add_box_t(bm, 0.0, -st / 2.0 + 0.025, 0.0, sw - 0.14, 0.05, sd - 0.14, mat_idx=1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(mesh_name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mats["Mat_Slab"])
    mesh.materials.append(mats["Mat_SlabTrim"])
    mesh.update()
    return mesh


def instance_mesh(
    name: str,
    mesh: bpy.types.Mesh,
    col: bpy.types.Collection,
    world_pos_t: Tuple[float, float, float],
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(*world_pos_t)
    return link_obj(obj, col)


def build_block(
    block: dict,
    mats: Dict[str, bpy.types.Material],
    shared_meshes: Dict[str, bpy.types.Mesh],
    parent_col: bpy.types.Collection,
) -> None:
    bid = block["id"]
    floors = block["floorCount"]
    bx, bz = block["x"], block["z"]
    col = make_collection(f"BLOCK_{bid}", parent_col)

    # 1) Kaide (Plinth) + Giriş Saçağı (avlu merkezine bakan iç kenarda)
    bm_plinth = bmesh.new()
    pw = BLOCK_WIDTH + D["plinthOverhang"] * 2.0
    pd = BLOCK_DEPTH + D["plinthOverhang"] * 2.0
    add_box_t(bm_plinth, 0.0, -D["plinthHeight"] / 2.0 + 0.02, 0.0, pw, D["plinthHeight"], pd, mat_idx=0)
    # Çevre merdiven basamağı
    add_box_t(bm_plinth, 0.0, -D["plinthHeight"] + 0.08, 0.0, pw + 0.9, 0.16, pd + 0.9, mat_idx=1)

    # Avlu merkezine dönük modern lobi giriş saçağı
    canopy_side = -1 if bx > 0 else 1
    cx = canopy_side * (BLOCK_WIDTH / 2.0 + 1.35)
    add_box_t(bm_plinth, cx, 3.25, 0.0, 2.7, 0.22, 4.6, mat_idx=2)
    # Saçak altından sıcak lobi ışığı
    add_box_t(bm_plinth, cx, 3.12, 0.0, 2.2, 0.04, 3.8, mat_idx=3)
    # İki ince antrasit taşıyıcı kolon
    for cz in (-1.9, 1.9):
        add_box_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 + 2.45), 1.62, cz, 0.18, 3.24, 0.18, mat_idx=2)
    # Giriş cam kapısı
    add_box_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 + 0.06), 1.5, 0.0, 0.12, 2.75, 2.9, mat_idx=4)

    finalize_mesh(
        f"PLINTH_{bid}",
        bm_plinth,
        [mats["Mat_Plinth"], mats["Mat_Paving"], mats["Mat_Mullion"], mats["Mat_LobbyGlow"], mats["Mat_WindowGlass"]],
        col,
        location_t=(bx, 0.0, bz),
    )

    # 2) Daireler + Balkonlar + Döşemeler (paylaşılan mesh örnekleri)
    slab_mesh = shared_meshes["slab"]
    for floor in range(floors):
        slab_y = floor * D["floorHeight"] + D["slabThickness"] / 2.0
        instance_mesh(f"SLAB_{bid}_{floor:02d}", slab_mesh, col, (bx, slab_y, bz))

        for slot_idx, (side, front, slot_has_balcony) in SLOTS.items():
            unit_num = floor * 4 + slot_idx + 1
            ux = bx + side * (D["unitWidth"] / 2.0)
            uy = floor * D["floorHeight"] + D["slabThickness"] + UNIT_HEIGHT / 2.0
            uz = bz + front * (D["corridorDepth"] / 2.0 + D["unitDepth"] / 2.0)

            has_balcony = slot_has_balcony and floor > 0
            u_key = f"unit_{side}_{front}_{int(has_balcony)}"
            if u_key not in shared_meshes:
                shared_meshes[u_key] = build_unit_mesh(f"Mesh_{u_key}", side, front, has_balcony, mats)
            instance_mesh(f"UNIT_{bid}_{unit_num:03d}", shared_meshes[u_key], col, (ux, uy, uz))

            if has_balcony:
                bal_y = floor * D["floorHeight"] + D["slabThickness"]
                bal_z = bz + front * (BLOCK_DEPTH / 2.0 + D["balconyDepth"] / 2.0)
                b_key = f"bal_{side}_{front}"
                if b_key not in shared_meshes:
                    shared_meshes[b_key] = build_balcony_mesh(f"Mesh_{b_key}", side, front, mats)
                instance_mesh(f"BALCONY_{bid}_{unit_num:03d}", shared_meshes[b_key], col, (ux, bal_y, bal_z))

    # Çatı döşemesi (SLAB_<BLOK>_<floorCount>)
    roof_slab_y = floors * D["floorHeight"] + D["slabThickness"] / 2.0
    instance_mesh(f"SLAB_{bid}_{floors:02d}", slab_mesh, col, (bx, roof_slab_y, bz))

    # 3) Merkezi çekirdek (CORE_<BLOK>) — tam yükseklik + yan cephede şeffaf merdiven şeridi
    total_h = floors * D["floorHeight"]
    bm_core = bmesh.new()
    add_box_t(bm_core, 0.0, total_h / 2.0, 0.0, BLOCK_WIDTH - 0.36, total_h, D["corridorDepth"] - 0.16, mat_idx=0)
    # Merdiven/lobi dikey cam şeridi (doğu ve batı uçlarında)
    for side in (-1, 1):
        add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.15), total_h / 2.0, 0.0, 0.08, total_h - 0.8, 1.8, mat_idx=1)
        add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.13), total_h / 2.0, -0.95, 0.12, total_h - 0.6, 0.10, mat_idx=2)
        add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.13), total_h / 2.0, 0.95, 0.12, total_h - 0.6, 0.10, mat_idx=2)
    finalize_mesh(
        f"CORE_{bid}",
        bm_core,
        [mats["Mat_Core"], mats["Mat_WindowGlass"], mats["Mat_Mullion"]],
        col,
        location_t=(bx, 0.0, bz),
    )

    # 4) Çatı tacı: parapet duvarlar + asansör kulesi + ahşap çatı pergolası (ROOF_<BLOK>)
    bm_roof = bmesh.new()
    roof_top = total_h + D["slabThickness"]
    parapet_h = 0.85
    pw_r = BLOCK_WIDTH + D["slabOverhang"] * 1.6
    pd_r = BLOCK_DEPTH + D["slabOverhang"] * 1.6
    pt = 0.24
    # 4 kenar parapet
    add_box_t(bm_roof, 0.0, roof_top + parapet_h / 2.0, pd_r / 2.0 - pt / 2.0, pw_r, parapet_h, pt, mat_idx=0)
    add_box_t(bm_roof, 0.0, roof_top + parapet_h / 2.0, -pd_r / 2.0 + pt / 2.0, pw_r, parapet_h, pt, mat_idx=0)
    add_box_t(bm_roof, pw_r / 2.0 - pt / 2.0, roof_top + parapet_h / 2.0, 0.0, pt, parapet_h, pd_r - pt * 2, mat_idx=0)
    add_box_t(bm_roof, -pw_r / 2.0 + pt / 2.0, roof_top + parapet_h / 2.0, 0.0, pt, parapet_h, pd_r - pt * 2, mat_idx=0)
    # Üst antrasit harpuşta (coping)
    add_box_t(bm_roof, 0.0, roof_top + parapet_h + 0.03, pd_r / 2.0 - pt / 2.0, pw_r + 0.06, 0.06, pt + 0.06, mat_idx=1)
    add_box_t(bm_roof, 0.0, roof_top + parapet_h + 0.03, -pd_r / 2.0 + pt / 2.0, pw_r + 0.06, 0.06, pt + 0.06, mat_idx=1)
    add_box_t(bm_roof, pw_r / 2.0 - pt / 2.0, roof_top + parapet_h + 0.03, 0.0, pt + 0.06, 0.06, pd_r, mat_idx=1)
    add_box_t(bm_roof, -pw_r / 2.0 + pt / 2.0, roof_top + parapet_h + 0.03, 0.0, pt + 0.06, 0.06, pd_r, mat_idx=1)

    # Asansör / teknik kule + üst şerit
    kh = D["coreRoofHeight"]
    add_box_t(bm_roof, 0.0, roof_top + kh / 2.0, 0.0, 5.6, kh, 4.4, mat_idx=2)
    add_box_t(bm_roof, 0.0, roof_top + kh + 0.08, 0.0, 6.0, 0.16, 4.8, mat_idx=1)

    # Çatı sosyal teras ahşap pergolası (4 köşe kolon + 2 yan kiriş + üst çıtalar)
    for px in (-5.2, 5.2):
        for cx_off in (-1.65, 1.65):
            for pz in (-5.8, -3.2):
                add_box_t(bm_roof, px + cx_off, roof_top + 1.25, pz, 0.14, 2.5, 0.14, mat_idx=1)
            add_box_t(bm_roof, px + cx_off, roof_top + 2.48, -4.5, 0.14, 0.14, 2.75, mat_idx=1)
        for i in range(6):
            add_box_t(bm_roof, px, roof_top + 2.56, -5.8 + i * 0.52, 3.6, 0.09, 0.12, mat_idx=3)

    finalize_mesh(
        f"ROOF_{bid}",
        bm_roof,
        [mats["Mat_Slab"], mats["Mat_Mullion"], mats["Mat_Core"], mats["Mat_WoodAccent"]],
        col,
        location_t=(bx, 0.0, bz),
    )


# ---------------------------------------------------------------------------
# Site Peyzajı, Havuzlu Sosyal Avlu, Yollar, Otopark, Araçlar & Çevre Şehir
# ---------------------------------------------------------------------------
def build_site_and_surroundings(mats: Dict[str, bpy.types.Material], parent_col: bpy.types.Collection) -> None:
    col = make_collection("SITE_ENVIRONMENT", parent_col)
    rng = random.Random(2026)

    # 1) Geniş arazi, site podyumu, çimler ve park alanları
    bm_ground = bmesh.new()
    # Ana ufuk zemini (560x560)
    add_box_t(bm_ground, 0.0, -0.18, 0.0, 560.0, 0.30, 560.0, mat_idx=0)
    # Site podyumu (-50..50, -52..44)
    add_box_t(bm_ground, 0.0, -0.02, -4.0, 100.0, 0.14, 96.0, mat_idx=1)
    # Site içi yaya yürüyüş aksları ve avlu meydanı
    add_box_t(bm_ground, 0.0, 0.055, -3.0, 96.0, 0.04, 15.0, mat_idx=2)
    add_box_t(bm_ground, 0.0, 0.055, -4.0, 16.0, 0.04, 92.0, mat_idx=2)

    # 4 blok etrafındaki çim adaları
    grass_pads = [
        (-28.0, 22.0, 38.0, 34.0),
        (28.0, 22.0, 38.0, 34.0),
        (-28.0, -28.0, 38.0, 38.0),
        (28.0, -28.0, 38.0, 38.0),
    ]
    for gx, gz, gw, gd in grass_pads:
        add_box_t(bm_ground, gx, 0.05, gz, gw, 0.04, gd, mat_idx=3)

    # Çevre mahalle park alanları (doğu ve güneybatı)
    add_box_t(bm_ground, 96.0, -0.01, -4.0, 44.0, 0.06, 72.0, mat_idx=4)
    add_box_t(bm_ground, -98.0, -0.01, 24.0, 42.0, 0.06, 46.0, mat_idx=4)
    # Doğu park yürüyüş patikası
    add_box_t(bm_ground, 96.0, 0.03, -4.0, 4.0, 0.03, 66.0, mat_idx=2)
    add_box_t(bm_ground, 96.0, 0.03, -4.0, 38.0, 0.03, 3.6, mat_idx=2)

    finalize_mesh(
        "SITE_GROUND_AND_GRASS",
        bm_ground,
        [mats["Mat_Ground"], mats["Mat_SitePad"], mats["Mat_Paving"], mats["Mat_Grass"], mats["Mat_ParkGrass"]],
        col,
    )

    # 2) Merkezi Sosyal Avlu: Yansıma / Yüzme Havuzu + Ahşap Güneşlenme Terası + Pergola Köşkü
    bm_pool = bmesh.new()
    # Traverten havuz çerçevesi (x=0, z=-3)
    add_box_t(bm_pool, 0.0, 0.14, -3.0, 10.6, 0.24, 15.2, mat_idx=0)
    # Turkuaz su yüzeyi
    add_box_t(bm_pool, 0.0, 0.21, -3.0, 9.2, 0.14, 13.8, mat_idx=1)
    # Ahşap güneşlenme deck (doğu ve batı kenarları)
    add_box_t(bm_pool, -7.2, 0.12, -3.0, 3.8, 0.16, 15.2, mat_idx=2)
    add_box_t(bm_pool, 7.2, 0.12, -3.0, 3.8, 0.16, 15.2, mat_idx=2)
    # Minimalist şezlonglar (6 adet)
    for lz in (-7.2, -3.0, 1.2):
        add_box_t(bm_pool, -7.2, 0.32, lz, 1.9, 0.22, 0.78, mat_idx=0)
        add_box_t(bm_pool, 7.2, 0.32, lz, 1.9, 0.22, 0.78, mat_idx=0)
    # Havuz kuzey ucunda ahşap pergola kamelya
    for px in (-4.4, 4.4):
        for pz in (-13.2, -10.8):
            add_box_t(bm_pool, px, 1.55, pz, 0.18, 3.0, 0.18, mat_idx=3)
    add_box_t(bm_pool, 0.0, 3.08, -12.0, 9.4, 0.14, 2.8, mat_idx=3)
    for i in range(9):
        add_box_t(bm_pool, -4.0 + i * 1.0, 3.02, -12.0, 0.12, 0.14, 2.6, mat_idx=2)
    # Sıcak pergola alt şeridi
    add_box_t(bm_pool, 0.0, 2.94, -12.0, 8.2, 0.05, 0.16, mat_idx=4)

    finalize_mesh(
        "SITE_COURTYARD_POOL",
        bm_pool,
        [mats["Mat_PoolCoping"], mats["Mat_PoolWater"], mats["Mat_TimberDeck"], mats["Mat_Mullion"], mats["Mat_LampGlow"]],
        col,
    )

    # 3) Ana Bulvar, Çevre Sokakları, Kaldırımlar, Şeritler, Yaya Geçidi ve Açık Otopark
    bm_roads = bmesh.new()
    # Ön ana bulvar (z = 53, genişlik 14m, uzunluk 460m)
    add_box_t(bm_roads, 0.0, 0.01, 53.0, 460.0, 0.04, 14.0, mat_idx=0)
    # Yan caddeler (batı x=-58, doğu x=58) ve arka cadde (z=-60)
    add_box_t(bm_roads, -58.0, 0.01, -4.0, 11.0, 0.04, 340.0, mat_idx=0)
    add_box_t(bm_roads, 58.0, 0.01, -4.0, 11.0, 0.04, 340.0, mat_idx=0)
    add_box_t(bm_roads, 0.0, 0.01, -60.0, 460.0, 0.04, 11.0, mat_idx=0)
    # Site giriş araç rampası (ana bulvardan site kapısına)
    add_box_t(bm_roads, 0.0, 0.02, 43.0, 8.0, 0.05, 10.0, mat_idx=0)

    # Açık misafir otopark cepleri (ön sol & sağ köşeler)
    for side in (-1, 1):
        add_box_t(bm_roads, side * 38.0, 0.04, 37.5, 18.0, 0.05, 8.5, mat_idx=0)
        # Park çizgileri
        for i in range(7):
            add_box_t(bm_roads, side * (30.0 + i * 2.65), 0.072, 37.5, 0.12, 0.015, 5.2, mat_idx=1)

    # Kaldırımlar (bulvar kenarları)
    add_box_t(bm_roads, 0.0, 0.08, 45.0, 460.0, 0.14, 2.4, mat_idx=2)
    add_box_t(bm_roads, 0.0, 0.08, 61.2, 460.0, 0.14, 2.6, mat_idx=2)
    add_box_t(bm_roads, -51.4, 0.08, -4.0, 2.2, 0.14, 106.0, mat_idx=2)
    add_box_t(bm_roads, 51.4, 0.08, -4.0, 2.2, 0.14, 106.0, mat_idx=2)

    # Bulvar orta şerit çizgileri (kesikli beyaz)
    for x in range(-180, 185, 10):
        if -10 <= x <= 10:
            continue
        add_box_t(bm_roads, float(x), 0.036, 53.0, 4.8, 0.015, 0.22, mat_idx=1)
    # Yan cadde şerit çizgileri
    for z in range(-120, 125, 12):
        if 44 <= z <= 62 or -66 <= z <= -54:
            continue
        add_box_t(bm_roads, -58.0, 0.036, float(z), 0.20, 0.015, 4.6, mat_idx=1)
        add_box_t(bm_roads, 58.0, 0.036, float(z), 0.20, 0.015, 4.6, mat_idx=1)
    # Giriş yaya geçidi (zebra)
    for i in range(6):
        add_box_t(bm_roads, -5.0 + i * 2.0, 0.038, 47.6, 0.9, 0.015, 3.2, mat_idx=1)

    finalize_mesh(
        "SITE_ROADS_AND_PARKING",
        bm_roads,
        [mats["Mat_Asphalt"], mats["Mat_RoadStripe"], mats["Mat_Sidewalk"]],
        col,
    )

    # 4) Site Çevre Duvarı, Modern Güvenlik Kapısı & Çitler
    bm_wall = bmesh.new()
    # Ön duvar (giriş boşluğu -5.5..+5.5)
    add_box_t(bm_wall, -27.5, 0.65, 43.2, 44.0, 1.3, 0.38, mat_idx=0)
    add_box_t(bm_wall, 27.5, 0.65, 43.2, 44.0, 1.3, 0.38, mat_idx=0)
    # Arka ve yan alçak çevre duvarları
    add_box_t(bm_wall, 0.0, 0.65, -51.6, 99.6, 1.3, 0.38, mat_idx=0)
    add_box_t(bm_wall, -49.6, 0.65, -4.2, 0.38, 1.3, 95.0, mat_idx=0)
    add_box_t(bm_wall, 49.6, 0.65, -4.2, 0.38, 1.3, 95.0, mat_idx=0)
    # Ön duvar üzeri ahşap çıta vurgu şeridi
    add_box_t(bm_wall, -27.5, 1.48, 43.2, 43.6, 0.34, 0.14, mat_idx=1)
    add_box_t(bm_wall, 27.5, 1.48, 43.2, 43.6, 0.34, 0.14, mat_idx=1)

    # Giriş kapısı takı + güvenlik kulübesi
    add_box_t(bm_wall, 0.0, 4.1, 42.6, 13.6, 0.42, 3.0, mat_idx=2)
    add_box_t(bm_wall, -6.2, 2.0, 42.6, 0.7, 4.0, 2.6, mat_idx=0)
    add_box_t(bm_wall, 6.2, 2.0, 42.6, 0.7, 4.0, 2.6, mat_idx=0)
    # Güvenlik kabini (sağ kanatta)
    add_box_t(bm_wall, 8.6, 1.55, 41.2, 3.6, 3.1, 2.8, mat_idx=2)
    add_box_t(bm_wall, 8.6, 1.75, 42.65, 2.6, 1.6, 0.08, mat_idx=3)
    # Tak altı sıcak LED şerit
    add_box_t(bm_wall, 0.0, 3.87, 42.6, 11.4, 0.05, 0.24, mat_idx=4)

    finalize_mesh(
        "SITE_PERIMETER_GATE",
        bm_wall,
        [mats["Mat_WallStone"], mats["Mat_WoodAccent"], mats["Mat_Mullion"], mats["Mat_WindowGlass"], mats["Mat_LampGlow"]],
        col,
    )

    # 5) Sokak Lambaları & Avlu Aydınlatma Direkleri
    bm_lamps = bmesh.new()
    lamp_coords: List[Tuple[float, float, float]] = []  # (x, z, height)
    # Ana bulvar sokak lambaları (giriş kapısı önü boş bırakılır)
    for x in range(-90, 95, 18):
        if not (-10 <= x <= 10):
            lamp_coords.append((float(x), 45.2, 6.4))
        lamp_coords.append((float(x) + 9.0, 61.0, 6.4))
    # Site içi alçak bahçe/yürüyüş yolu aydınlatma direkleri (bollard + orta direk)
    for z in (-38.0, -24.0, 12.0, 26.0, 36.0):
        lamp_coords.append((-6.8, z, 3.2))
        lamp_coords.append((6.8, z, 3.2))
    for x in (-36.0, -22.0, 22.0, 36.0):
        lamp_coords.append((x, -3.0, 3.2))

    for lx, lz, lh in lamp_coords:
        add_cylinder_t(bm_lamps, lx, lh / 2.0, lz, 0.11, 0.07, lh, segments=6, mat_idx=0)
        head_w = 0.85 if lh > 5.0 else 0.42
        add_box_t(bm_lamps, lx, lh + 0.06, lz, head_w, 0.12, 0.34, mat_idx=0)
        add_box_t(bm_lamps, lx, lh - 0.02, lz, head_w - 0.12, 0.05, 0.24, mat_idx=1)

    finalize_mesh("SITE_STREET_LAMPS", bm_lamps, [mats["Mat_LampPole"], mats["Mat_LampGlow"]], col)

    # 6) Peyzaj: Çift Tür Ağaçlar (Geniş Tepeli + Akdeniz Servisi) & Çalı Şeritleri
    bm_trees = bmesh.new()
    broad_trees: List[Tuple[float, float, float]] = []
    cypress_trees: List[Tuple[float, float, float]] = []

    # Bulvar ağaç sırası
    for x in range(-96, 100, 11):
        if -10 <= x <= 10:
            continue
        broad_trees.append((float(x), 44.6, 0.95 + rng.random() * 0.32))
        if abs(x) <= 72:
            broad_trees.append((float(x) + 5.0, 62.6, 0.9 + rng.random() * 0.35))

    # Site içi çevre & blok köşe ağaçları
    site_tree_spots = [
        (-44, 34), (-44, 16), (-44, 2), (-44, -18), (-44, -36), (-44, -46),
        (44, 34), (44, 16), (44, 2), (44, -18), (44, -36), (44, -46),
        (-34, -46), (-18, -46), (18, -46), (34, -46),
        (-36, 4), (-22, 4), (22, 4), (36, 4),
        (-36, -10), (36, -10),
    ]
    for tx, tz in site_tree_spots:
        broad_trees.append((tx + rng.uniform(-1.0, 1.0), tz + rng.uniform(-1.0, 1.0), 0.88 + rng.random() * 0.38))

    # Doğu ve batı komşu park ağaç kümeleri
    for _ in range(18):
        broad_trees.append((rng.uniform(76, 115), rng.uniform(-36, 28), 0.95 + rng.random() * 0.5))
    for _ in range(12):
        broad_trees.append((rng.uniform(-116, -80), rng.uniform(4, 44), 0.95 + rng.random() * 0.45))

    # Giriş ve havuz kenarında ince mimari servi dizileri
    for cz in (-11.0, -7.0, 1.0, 5.0):
        cypress_trees.append((-10.4, cz, 0.95 + rng.random() * 0.25))
        cypress_trees.append((10.4, cz, 0.95 + rng.random() * 0.25))
    for cx in (-11.5, -8.5, 8.5, 11.5):
        cypress_trees.append((cx, 39.8, 1.0 + rng.random() * 0.2))

    # Geniş yapraklı ağaç geometrileri (2 katmanlı organik taç)
    for tx, tz, sc in broad_trees:
        th = 2.6 * sc
        add_cylinder_t(bm_trees, tx, th / 2.0, tz, 0.22 * sc, 0.14 * sc, th, segments=6, mat_idx=0)
        mat_i = 1 if rng.random() > 0.38 else 2
        add_icosphere_t(bm_trees, tx, th + 1.45 * sc, tz, 1.85 * sc, 1.55 * sc, 1.85 * sc, subdivisions=1, mat_idx=mat_i)
        add_icosphere_t(
            bm_trees,
            tx + 0.55 * sc,
            th + 2.2 * sc,
            tz - 0.35 * sc,
            1.25 * sc,
            1.15 * sc,
            1.25 * sc,
            subdivisions=1,
            mat_idx=mat_i,
        )

    # İnce servi ağaçları
    for tx, tz, sc in cypress_trees:
        add_cylinder_t(bm_trees, tx, 0.7 * sc, tz, 0.14 * sc, 0.10 * sc, 1.4 * sc, segments=5, mat_idx=0)
        add_icosphere_t(bm_trees, tx, 3.6 * sc, tz, 0.78 * sc, 2.75 * sc, 0.78 * sc, subdivisions=1, mat_idx=2)

    # Yürüyüş yolu kenarı budanmış çalı şeritleri (hedges)
    hedges = [
        (-28.0, 32.0, 18.0, 0.85, 0.8),
        (28.0, 32.0, 18.0, 0.85, 0.8),
        (-9.6, 23.0, 0.85, 0.85, 18.0),
        (9.6, 23.0, 0.85, 0.85, 18.0),
        (-9.6, -27.0, 0.85, 0.85, 22.0),
        (9.6, -27.0, 0.85, 0.85, 22.0),
    ]
    for hx, hz, hw, hh, hd in hedges:
        add_box_t(bm_trees, hx, hh / 2.0 + 0.04, hz, hw, hh, hd, mat_idx=3)

    finalize_mesh(
        "SITE_TREES_AND_HEDGES",
        bm_trees,
        [mats["Mat_Trunk"], mats["Mat_FoliageLight"], mats["Mat_FoliageDark"], mats["Mat_Hedge"]],
        col,
    )

    # 7) Minimalist Mimari Araçlar (otoparkta ve ön bulvarda)
    bm_cars = bmesh.new()
    car_placements: List[Tuple[float, float, float, int]] = [
        # Sol otopark
        (-31.3, 37.5, 0.0, 0),
        (-36.6, 37.5, math.pi, 1),
        (-41.9, 37.5, 0.0, 0),
        # Sağ otopark
        (31.3, 37.5, math.pi, 1),
        (36.6, 37.5, 0.0, 0),
        (44.6, 37.5, math.pi, 1),
        # Ön bulvar seyir halinde
        (-34.0, 50.2, math.pi / 2.0, 0),
        (28.0, 55.8, -math.pi / 2.0, 1),
        (68.0, 50.2, math.pi / 2.0, 1),
        (-68.0, 55.8, -math.pi / 2.0, 0),
    ]
    for cx, cz, rot_y, body_mat in car_placements:
        # Araç alt gövde (4.4m uzunluk, 1.85m genişlik)
        add_box_t(bm_cars, cx, 0.56, cz, 1.85, 0.64, 4.4, mat_idx=body_mat, rot_y=rot_y)
        # Üst kabin
        add_box_t(bm_cars, cx, 1.12, cz, 1.62, 0.52, 2.35, mat_idx=2, rot_y=rot_y)
        # Tavan kapağı
        add_box_t(bm_cars, cx, 1.40, cz, 1.54, 0.08, 2.05, mat_idx=body_mat, rot_y=rot_y)
        # 4 tekerlek blokları
        cos_r, sin_r = math.cos(rot_y), math.sin(rot_y)
        for wx in (-0.88, 0.88):
            for wz in (-1.35, 1.35):
                rx = cx + wx * cos_r + wz * sin_r
                rz = cz - wx * sin_r + wz * cos_r
                add_box_t(bm_cars, rx, 0.28, rz, 0.24, 0.52, 0.62, mat_idx=3, rot_y=rot_y)

    finalize_mesh(
        "SITE_CARS",
        bm_cars,
        [mats["Mat_CarLight"], mats["Mat_CarDark"], mats["Mat_CarGlass"], mats["Mat_Wheel"]],
        col,
    )

    # 8) Çevre Mahalle Bağlam Yapıları (Architectural Context Massing)
    # Hero 4 bloktan uzaklaştırılmış, nötr alçı-taş tonda komşu apartman/ticari kütleler
    bm_ctx = bmesh.new()
    context_buildings: List[Tuple[float, float, float, float, int]] = [
        # Ön bulvarın karşı tarafı (z = 78..120)
        (-74, 80, 22, 16, 5), (-40, 82, 24, 15, 6), (-8, 80, 20, 16, 4),
        (24, 82, 24, 16, 6), (56, 80, 20, 15, 5), (90, 84, 24, 18, 7),
        (-58, 112, 26, 18, 7), (-18, 114, 24, 16, 5), (26, 114, 28, 18, 8), (72, 116, 22, 18, 6),
        # Batı komşu parseller (x = -82..-135)
        (-86, -12, 20, 18, 6), (-86, -42, 22, 16, 7), (-84, -84, 24, 18, 5),
        (-122, 24, 22, 20, 6), (-122, -16, 24, 20, 8), (-120, -52, 22, 18, 7),
        # Doğu komşu parseller (park arkası ve kuzeydoğu, x = 86..136)
        (86, -50, 22, 16, 6), (86, -84, 24, 18, 7),
        (134, 20, 22, 20, 7), (134, -14, 24, 18, 8), (134, -48, 22, 18, 6),
        # Kuzey arka mahalle (z = -84..-124)
        (-46, -84, 24, 16, 6), (-14, -86, 22, 18, 8), (20, -84, 24, 16, 7), (52, -86, 20, 18, 5),
        (-34, -118, 26, 18, 7), (12, -120, 28, 18, 9), (58, -118, 24, 18, 6),
    ]

    for cx, cz, cw, cd, cfloors in context_buildings:
        ch = cfloors * 3.0
        # Ana bağlam kütlesi
        add_box_t(bm_ctx, cx, ch / 2.0, cz, cw, ch, cd, mat_idx=0)
        # Çatı parapet tacı
        add_box_t(bm_ctx, cx, ch + 0.35, cz, cw + 0.3, 0.7, cd + 0.3, mat_idx=1)
        # Yatay kat bant pencere şeritleri (uzaktan gerçekçi ölçek hissi için)
        for fl in range(1, cfloors):
            fy = fl * 3.0 - 1.1
            add_box_t(bm_ctx, cx, fy, cz + cd / 2.0 + 0.03, cw * 0.78, 1.1, 0.06, mat_idx=2)
            add_box_t(bm_ctx, cx, fy, cz - cd / 2.0 - 0.03, cw * 0.78, 1.1, 0.06, mat_idx=2)

    finalize_mesh(
        "SITE_CONTEXT_CITY",
        bm_ctx,
        [mats["Mat_ContextBuilding"], mats["Mat_ContextRoof"], mats["Mat_ContextWindow"]],
        col,
    )


# ---------------------------------------------------------------------------
# Blender sahne aydınlatması ve kamera (kullanıcı .blend'i Blender'da açarsa hazır)
# ---------------------------------------------------------------------------
def setup_blender_lighting_and_camera(col: bpy.types.Collection) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"

    # Gün ışığı World (Blender 5.3 ShaderNodeTexSky MULTIPLE_SCATTERING)
    world = bpy.data.worlds.new("VadiWorld")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    try:
        sky.sky_type = "MULTIPLE_SCATTERING"
    except TypeError:
        sky.sky_type = "NISHITA"
    sky.sun_disc = False
    sky.sun_elevation = math.radians(38.0)
    sky.sun_rotation = math.radians(34.0)
    bg.inputs["Strength"].default_value = 0.65
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Fiziksel güneş ışığı
    sun_data = bpy.data.lights.new("VadiSun", type="SUN")
    sun_data.energy = 4.2
    sun_data.angle = math.radians(2.2)
    sun_data.color = (1.0, 0.96, 0.90)
    sun_obj = bpy.data.objects.new("VadiSun", sun_data)
    sun_obj.rotation_euler = (math.radians(48.0), math.radians(12.0), math.radians(-35.0))
    link_obj(sun_obj, col)

    # Genel görünüm kamerası (Three.js CAMERA_OVERVIEW ile aynı nokta)
    cam_data = bpy.data.cameras.new("VadiOverviewCam")
    cam_data.lens = 35.0
    cam_data.clip_start = 0.5
    cam_data.clip_end = 1000.0
    cam_obj = bpy.data.objects.new("VadiOverviewCam", cam_data)
    cam_pos = t2b(74.0, 58.0, 88.0)
    cam_tgt = t2b(0.0, 12.0, -3.0)
    cam_obj.location = cam_pos
    direction = cam_tgt - cam_pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(cam_obj, col)
    scene.camera = cam_obj


# ---------------------------------------------------------------------------
# QA Doğrulama & Dışa Aktarım
# ---------------------------------------------------------------------------
def verify_scene_contract() -> Dict[str, int]:
    names = set(bpy.data.objects.keys())
    expected_units = sum(b["floorCount"] * 4 for b in BLOCKS)
    found_units = sum(1 for n in names if n.startswith("UNIT_"))
    found_balconies = sum(1 for n in names if n.startswith("BALCONY_"))
    found_slabs = sum(1 for n in names if n.startswith("SLAB_"))
    assert found_units == expected_units, f"UNIT sayisi uyusmuyor: {found_units} != {expected_units}"
    assert "UNIT_D_020" in names, "UNIT_D_020 eksik!"

    # Tüm meshlerde ölçek (1,1,1) ve üçgen sayısı raporu
    tris = 0
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            mesh = obj.data
            mesh.calc_loop_triangles()
            tris += len(mesh.loop_triangles)

    return {
        "objects": len(bpy.data.objects),
        "materials": len(bpy.data.materials),
        "units": found_units,
        "balconies": found_balconies,
        "slabs": found_slabs,
        "triangles": tris,
    }


def parse_args() -> argparse.Namespace:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Vadi Rezidans Blender 5.3 GLB ureticisi")
    parser.add_argument("--glb", default="public/models/vadi-rezidans.glb", help="GLB cikti yolu")
    parser.add_argument("--blend", default="blender/vadi_rezidans.blend", help="Blender kaynak dosya yolu")
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    reset_scene()

    root_col = make_collection("VADI_REZIDANS")
    mats = build_materials()
    shared_meshes: Dict[str, bpy.types.Mesh] = {"slab": build_slab_mesh("Mesh_Slab", mats)}

    for block in BLOCKS:
        build_block(block, mats, shared_meshes, root_col)

    build_site_and_surroundings(mats, root_col)
    setup_blender_lighting_and_camera(make_collection("STUDIO_LOOKDEV"))

    bpy.context.view_layer.update()
    stats = verify_scene_contract()

    # .blend kaydet
    blend_path = Path(args.blend).resolve()
    blend_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

    # .glb dışa aktar (sadece VADI_REZIDANS geometrisi; ışıklar Three.js'te dinamik)
    glb_path = Path(args.glb).resolve()
    glb_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_lights=False,
        export_cameras=False,
        use_visible=True,
    )

    glb_size_kb = os.path.getsize(glb_path) / 1024.0
    print(
        f"BUILD_OK objects={stats['objects']} materials={stats['materials']} "
        f"units={stats['units']} balconies={stats['balconies']} slabs={stats['slabs']} "
        f"tris={stats['triangles']} glb_kb={glb_size_kb:.1f}"
    )


if __name__ == "__main__":
    main()
