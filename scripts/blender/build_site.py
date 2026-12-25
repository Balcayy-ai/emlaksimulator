"""
Vadi Rezidans — Blender 5.3 Yüksek Detaylı Mimari + Çevre Üretim Betiği (Faz 2.5).

Tek kaynak sözleşmesi (docs/BLENDER_CONTRACT.md & src/scene/sceneConfig.ts):
  - Ölçek: 1 Blender Unit = 1 metre
  - Eksen dönüşümü: Three.js (tx, ty, tz) -> Blender (tx, -tz, ty)
    glTF 2.0 `export_yup=True` dışa aktarımında birebir Three.js koordinatlarına oturur.
  - Nesne adları:
      UNIT_<BLOK>_<000>     (etkileşimli daire modülü: sıva, derin pencere sövesi, doğrama, cam, ahşap çıta)
      BALCONY_<BLOK>_<000>  (ahşap zeminli balkon, saksı bitkisi, cam korkuluk, küpeşte, tavan spotu)
      SLAB_<BLOK>_<00>      (çift kademeli traverten kat döşemesi + koyu gölge derzi)
      CORE_<BLOK>           (merkezi çekirdek + dikey merdiven camı)
      ROOF_<BLOK>           (parapet, harpuşta, güneş panelli kule, ahşap teras + 4 kolonlu pergola)
      PLINTH_<BLOK>         (çift basamaklı kaide, ışıklı lobi giriş saçağı, peyzaj saksıları)
      SITE_*                (havuz + çocuk havuzu + şemsiyeler + su altı ışıkları, kamelya, çocuk parkı,
                             oturma bankları, bulvar, araç far/stopları, bahçe aydınlatma direkleri,
                             3 tonlu organik ağaçlar ve akşam ışıklı çevre şehir kütleleri)
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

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
    "slabOverhang": 0.40,
    "plinthHeight": 0.45,
    "plinthOverhang": 1.25,
    "balconyDepth": 1.65,
    "balconyWidthRatio": 0.72,
    "railingHeight": 1.10,
    "windowWidthRatio": 0.72,
    "windowHeightRatio": 0.64,
    "coreRoofHeight": 2.85,
}

BLOCK_WIDTH = D["unitWidth"] * 2.0  # 18.0 m
BLOCK_DEPTH = D["unitDepth"] * 2.0 + D["corridorDepth"]  # 19.0 m
UNIT_HEIGHT = D["floorHeight"] - D["slabThickness"]  # 2.80 m

BLOCKS = [
    {"id": "A", "floorCount": 8, "x": -18.0, "z": 16.0, "rotY": 0.0},
    {"id": "B", "floorCount": 8, "x": 18.0, "z": 16.0, "rotY": 0.0},
    {"id": "C", "floorCount": 10, "x": -18.0, "z": -22.0, "rotY": 0.0},
    {"id": "D", "floorCount": 12, "x": 18.0, "z": -22.0, "rotY": 0.0},
]

SLOTS = {
    0: (-1, 1, True),   # ön-sol (3+1)
    1: (1, 1, True),    # ön-sağ (2+1)
    2: (1, -1, True),   # arka-sağ (3+1)
    3: (-1, -1, False), # arka-sol (1+1)
}


def t2b(tx: float, ty: float, tz: float) -> Vector:
    """Three.js (X, Y-up, Z) -> Blender (X, -Z, Y)."""
    return Vector((tx, -tz, ty))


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
# PBR Materyaller (Blender 5.3 uyumlu; Three.js tarafında mikro PBR dokularla zenginleşir)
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
        # Daire & mimari cephe materyalleri
        "Mat_UnitPlaster": make_pbr_material("Mat_UnitPlaster", (0.94, 0.92, 0.88, 1.0), roughness=0.68, metallic=0.02),
        "Mat_Mullion": make_pbr_material("Mat_Mullion", (0.10, 0.11, 0.13, 1.0), roughness=0.34, metallic=0.72),
        "Mat_WindowGlass": make_pbr_material("Mat_WindowGlass", (0.13, 0.22, 0.31, 1.0), roughness=0.08, metallic=0.48),
        "Mat_WoodAccent": make_pbr_material("Mat_WoodAccent", (0.46, 0.29, 0.17, 1.0), roughness=0.62, metallic=0.02),
        "Mat_StoneSill": make_pbr_material("Mat_StoneSill", (0.87, 0.84, 0.79, 1.0), roughness=0.76, metallic=0.02),
        "Mat_Slab": make_pbr_material("Mat_Slab", (0.94, 0.92, 0.88, 1.0), roughness=0.78),
        "Mat_SlabTrim": make_pbr_material("Mat_SlabTrim", (0.18, 0.19, 0.21, 1.0), roughness=0.40, metallic=0.38),
        "Mat_Plinth": make_pbr_material("Mat_Plinth", (0.64, 0.61, 0.56, 1.0), roughness=0.84),
        "Mat_Core": make_pbr_material("Mat_Core", (0.76, 0.73, 0.68, 1.0), roughness=0.86),
        "Mat_BalconyGlass": make_pbr_material(
            "Mat_BalconyGlass", (0.58, 0.75, 0.84, 1.0), roughness=0.06, metallic=0.14, alpha=0.34
        ),
        "Mat_SolarPanel": make_pbr_material("Mat_SolarPanel", (0.07, 0.11, 0.19, 1.0), roughness=0.16, metallic=0.65),
        "Mat_LobbyGlow": make_pbr_material(
            "Mat_LobbyGlow", (1.0, 0.90, 0.72, 1.0), roughness=0.35, emission=(1.0, 0.82, 0.52), emission_strength=0.6
        ),
        "Mat_BalconyLight": make_pbr_material(
            "Mat_BalconyLight", (1.0, 0.93, 0.78, 1.0), roughness=0.25, emission=(1.0, 0.84, 0.55), emission_strength=0.4
        ),
        # Site, peyzaj & havuz
        "Mat_Ground": make_pbr_material("Mat_Ground", (0.82, 0.80, 0.75, 1.0), roughness=0.96),
        "Mat_SitePad": make_pbr_material("Mat_SitePad", (0.88, 0.85, 0.80, 1.0), roughness=0.90),
        "Mat_Paving": make_pbr_material("Mat_Paving", (0.77, 0.74, 0.69, 1.0), roughness=0.86),
        "Mat_Grass": make_pbr_material("Mat_Grass", (0.45, 0.57, 0.39, 1.0), roughness=0.94),
        "Mat_ParkGrass": make_pbr_material("Mat_ParkGrass", (0.52, 0.62, 0.44, 1.0), roughness=0.95),
        "Mat_Asphalt": make_pbr_material("Mat_Asphalt", (0.22, 0.23, 0.25, 1.0), roughness=0.86),
        "Mat_RoadStripe": make_pbr_material("Mat_RoadStripe", (0.93, 0.92, 0.89, 1.0), roughness=0.72),
        "Mat_Sidewalk": make_pbr_material("Mat_Sidewalk", (0.74, 0.72, 0.67, 1.0), roughness=0.88),
        "Mat_PoolWater": make_pbr_material("Mat_PoolWater", (0.14, 0.54, 0.66, 1.0), roughness=0.07, metallic=0.12),
        "Mat_PoolCoping": make_pbr_material("Mat_PoolCoping", (0.92, 0.90, 0.85, 1.0), roughness=0.74),
        "Mat_PoolLight": make_pbr_material(
            "Mat_PoolLight", (0.65, 0.95, 1.0, 1.0), roughness=0.2, emission=(0.35, 0.88, 1.0), emission_strength=0.4
        ),
        "Mat_TimberDeck": make_pbr_material("Mat_TimberDeck", (0.52, 0.36, 0.22, 1.0), roughness=0.68),
        "Mat_Fabric": make_pbr_material("Mat_Fabric", (0.94, 0.91, 0.85, 1.0), roughness=0.90),
        "Mat_WallStone": make_pbr_material("Mat_WallStone", (0.71, 0.68, 0.63, 1.0), roughness=0.86),
        "Mat_Planter": make_pbr_material("Mat_Planter", (0.34, 0.33, 0.31, 1.0), roughness=0.82),
        "Mat_Trunk": make_pbr_material("Mat_Trunk", (0.32, 0.23, 0.16, 1.0), roughness=0.92),
        "Mat_FoliageLight": make_pbr_material("Mat_FoliageLight", (0.40, 0.54, 0.32, 1.0), roughness=0.88),
        "Mat_FoliageMid": make_pbr_material("Mat_FoliageMid", (0.31, 0.45, 0.26, 1.0), roughness=0.89),
        "Mat_FoliageDark": make_pbr_material("Mat_FoliageDark", (0.21, 0.34, 0.20, 1.0), roughness=0.90),
        "Mat_Hedge": make_pbr_material("Mat_Hedge", (0.27, 0.42, 0.24, 1.0), roughness=0.91),
        "Mat_PlayCourt": make_pbr_material("Mat_PlayCourt", (0.74, 0.54, 0.42, 1.0), roughness=0.86),
        "Mat_LampPole": make_pbr_material("Mat_LampPole", (0.13, 0.14, 0.16, 1.0), roughness=0.38, metallic=0.78),
        "Mat_LampGlow": make_pbr_material(
            "Mat_LampGlow", (1.0, 0.92, 0.74, 1.0), roughness=0.20, emission=(1.0, 0.84, 0.54), emission_strength=0.4
        ),
        # Çevre mahalle yapıları
        "Mat_ContextBuilding": make_pbr_material("Mat_ContextBuilding", (0.85, 0.83, 0.79, 1.0), roughness=0.88),
        "Mat_ContextBuildingAlt": make_pbr_material("Mat_ContextBuildingAlt", (0.78, 0.76, 0.73, 1.0), roughness=0.86),
        "Mat_ContextRoof": make_pbr_material("Mat_ContextRoof", (0.76, 0.74, 0.70, 1.0), roughness=0.90),
        "Mat_VillaRoof": make_pbr_material("Mat_VillaRoof", (0.48, 0.34, 0.28, 1.0), roughness=0.78),
        "Mat_ValleyHill": make_pbr_material("Mat_ValleyHill", (0.74, 0.75, 0.67, 1.0), roughness=0.96),
        "Mat_ContextWindow": make_pbr_material("Mat_ContextWindow", (0.50, 0.56, 0.62, 1.0), roughness=0.32, metallic=0.25),
        "Mat_ContextLitWindow": make_pbr_material(
            "Mat_ContextLitWindow", (0.62, 0.64, 0.66, 1.0), roughness=0.36, emission=(1.0, 0.80, 0.48), emission_strength=0.0
        ),
        "Mat_CafeGlow": make_pbr_material(
            "Mat_CafeGlow", (1.0, 0.90, 0.72, 1.0), roughness=0.35, emission=(1.0, 0.80, 0.46), emission_strength=0.2
        ),
        "Mat_TrafficRed": make_pbr_material(
            "Mat_TrafficRed", (0.95, 0.16, 0.14, 1.0), roughness=0.2, emission=(1.0, 0.15, 0.12), emission_strength=2.2
        ),
        "Mat_TrafficGreen": make_pbr_material(
            "Mat_TrafficGreen", (0.14, 0.88, 0.42, 1.0), roughness=0.2, emission=(0.15, 0.95, 0.45), emission_strength=2.2
        ),
        "Mat_Fountain": make_pbr_material(
            "Mat_Fountain", (0.82, 0.95, 0.99, 1.0), roughness=0.12, metallic=0.05, alpha=0.68
        ),
        # Araçlar
        "Mat_CarLight": make_pbr_material("Mat_CarLight", (0.86, 0.85, 0.82, 1.0), roughness=0.28, metallic=0.28),
        "Mat_CarDark": make_pbr_material("Mat_CarDark", (0.19, 0.21, 0.25, 1.0), roughness=0.26, metallic=0.38),
        "Mat_CarSilver": make_pbr_material("Mat_CarSilver", (0.56, 0.59, 0.62, 1.0), roughness=0.25, metallic=0.55),
        "Mat_CarGlass": make_pbr_material("Mat_CarGlass", (0.12, 0.17, 0.22, 1.0), roughness=0.08, metallic=0.48),
        "Mat_Wheel": make_pbr_material("Mat_Wheel", (0.09, 0.09, 0.10, 1.0), roughness=0.85),
        "Mat_CarHeadlight": make_pbr_material(
            "Mat_CarHeadlight", (1.0, 0.96, 0.86, 1.0), roughness=0.2, emission=(1.0, 0.95, 0.80), emission_strength=0.0
        ),
        "Mat_CarTaillight": make_pbr_material(
            "Mat_CarTaillight", (0.85, 0.12, 0.12, 1.0), roughness=0.2, emission=(1.0, 0.15, 0.12), emission_strength=0.0
        ),
    }


# ---------------------------------------------------------------------------
# BMesh geometri yardımcıları (kutu UV projeksiyonu dahil — PBR dokular düzgün sarar)
# ---------------------------------------------------------------------------
def add_box(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    size: Tuple[float, float, float],
    mat_idx: int = 0,
    rot_z: float = 0.0,
) -> None:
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
    c = t2b(tx, ty, tz)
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


def apply_box_uvs(bm: bmesh.types.BMesh, scale: float = 0.25) -> None:
    """Metrik dünya-ölçekli kutu UV haritalaması (Three.js prosedürel PBR dokularının uzamadan sarılması için)."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)


def build_mesh_data(
    mesh_name: str,
    bm: bmesh.types.BMesh,
    materials: List[bpy.types.Material],
    uv_scale: float = 0.25,
) -> bpy.types.Mesh:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_box_uvs(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(mesh_name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    mesh.update()
    return mesh


def finalize_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    materials: List[bpy.types.Material],
    col: bpy.types.Collection,
    location_t: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    uv_scale: float = 0.25,
) -> bpy.types.Object:
    mesh = build_mesh_data(name, bm, materials, uv_scale=uv_scale)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(*location_t)
    return link_obj(obj, col)


def instance_mesh(
    name: str,
    mesh: bpy.types.Mesh,
    col: bpy.types.Collection,
    world_pos_t: Tuple[float, float, float],
) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    obj.location = t2b(*world_pos_t)
    return link_obj(obj, col)


# ---------------------------------------------------------------------------
# Yüksek Detaylı Mimari Modüller (Paylaşılan Mesh'ler)
# ---------------------------------------------------------------------------
def build_unit_mesh(
    mesh_name: str,
    side: int,
    front: int,
    has_balcony: bool,
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Mesh:
    """
    Yüksek detaylı daire modülü:
      0: Mat_UnitPlaster (durum/seçim rengi)
      1: Mat_Mullion (derin antrasit çerçeve, kayıtlar, köşe profilleri)
      2: Mat_WindowGlass (yansıtıcı mimari cam; akşam/gün batımında sıcak parlar)
      3: Mat_WoodAccent (5'li dikey sedir ahşap güneş kırıcı çıtalar + üst/alt ray)
      4: Mat_StoneSill (çıkmalı taş pencere denizliği, derin söve, kat arası pilaster)
    """
    bm = bmesh.new()
    w = D["unitWidth"] - 0.14   # 8.86
    h = UNIT_HEIGHT             # 2.80
    d = D["unitDepth"] - 0.14   # 7.86

    # Ana sıvalı gövde
    add_box_t(bm, 0.0, 0.0, 0.0, w, h, d, mat_idx=0)

    # İki daire arasındaki dikey taş pilaster + köşe mimari kabartması (gölge yakalar)
    fz = front * (d / 2.0)
    add_box_t(bm, -side * (w / 2.0 - 0.16), 0.0, fz + front * 0.08, 0.32, h, 0.16, mat_idx=4)
    add_box_t(bm, side * (w / 2.0 - 0.12), 0.0, fz + front * 0.07, 0.24, h, 0.14, mat_idx=4)

    # Ön/arka ana panoramik pencere + derin mimari söve çerçevesi
    win_w = w * 0.65
    win_h = h * 0.76 if has_balcony else h * 0.68
    win_cx = -side * 0.62
    win_cy = -0.10 if has_balcony else 0.10

    # Dışarı çıkıntılı taş söve & üst lento (derin gölge verir)
    sove_d = 0.22
    add_box_t(bm, win_cx, win_cy + win_h / 2.0 + 0.05, fz + front * (sove_d / 2.0), win_w + 0.22, 0.10, sove_d, mat_idx=4)
    add_box_t(bm, win_cx, win_cy - win_h / 2.0 - 0.05, fz + front * (sove_d / 2.0 + 0.03), win_w + 0.28, 0.10, sove_d + 0.06, mat_idx=4)
    add_box_t(bm, win_cx - win_w / 2.0 - 0.06, win_cy, fz + front * (sove_d / 2.0 - 0.02), 0.12, win_h + 0.10, sove_d - 0.04, mat_idx=4)
    add_box_t(bm, win_cx + win_w / 2.0 + 0.06, win_cy, fz + front * (sove_d / 2.0 - 0.02), 0.12, win_h + 0.10, sove_d - 0.04, mat_idx=4)

    # Cam düzlemi (sövenin içinde geride — gerçek derinlik hissi)
    add_box_t(bm, win_cx, win_cy, fz + front * 0.035, win_w - 0.10, win_h - 0.10, 0.03, mat_idx=2)

    # Antrasit doğrama dış çerçeve + 3 bölmeli kayıtlar + vasistas
    ft = 0.085
    fd = 0.12
    add_box_t(bm, win_cx, win_cy + win_h / 2.0 - ft / 2.0, fz + front * 0.06, win_w, ft, fd, mat_idx=1)
    add_box_t(bm, win_cx, win_cy - win_h / 2.0 + ft / 2.0, fz + front * 0.06, win_w, ft, fd, mat_idx=1)
    add_box_t(bm, win_cx - win_w / 2.0 + ft / 2.0, win_cy, fz + front * 0.06, ft, win_h, fd, mat_idx=1)
    add_box_t(bm, win_cx + win_w / 2.0 - ft / 2.0, win_cy, fz + front * 0.06, ft, win_h, fd, mat_idx=1)

    for frac in (-0.17, 0.17):
        mx = win_cx + frac * win_w
        add_box_t(bm, mx, win_cy, fz + front * 0.07, 0.065, win_h - ft, 0.11, mat_idx=1)
    add_box_t(bm, win_cx, win_cy + win_h * 0.25, fz + front * 0.07, win_w - ft, 0.055, 0.10, mat_idx=1)

    # Balkonsuz dairede ince Fransız balkon korkuluk profili
    if not has_balcony:
        add_box_t(bm, win_cx, win_cy - win_h * 0.22, fz + front * 0.18, win_w - 0.04, 0.055, 0.06, mat_idx=1)
        for frac in (-0.42, 0.0, 0.42):
            add_box_t(bm, win_cx + frac * win_w, win_cy - win_h * 0.36, fz + front * 0.18, 0.045, win_h * 0.30, 0.045, mat_idx=1)

    # 5'li dikey sedir ahşap güneş kırıcı panel (üst ve alt antrasit ray üzerinde)
    louver_cx = side * (w / 2.0 - 0.92)
    add_box_t(bm, louver_cx, h / 2.0 - 0.08, fz + front * 0.10, 1.38, 0.07, 0.16, mat_idx=1)
    add_box_t(bm, louver_cx, -h / 2.0 + 0.08, fz + front * 0.10, 1.38, 0.07, 0.16, mat_idx=1)
    for i in range(5):
        lx = louver_cx + (i - 2.0) * 0.26
        add_box_t(bm, lx, 0.0, fz + front * 0.11, 0.085, h - 0.16, 0.18, mat_idx=3)

    # Yan cephe köşe penceresi + denizlik + söve
    sx = side * (w / 2.0)
    swin_d = d * 0.44
    swin_h = h * 0.64
    swin_cz = front * 0.85
    add_box_t(bm, sx + side * 0.03, 0.10, swin_cz, 0.03, swin_h - 0.10, swin_d - 0.10, mat_idx=2)
    add_box_t(bm, sx + side * 0.09, 0.10 - swin_h / 2.0 - 0.05, swin_cz, 0.20, 0.09, swin_d + 0.22, mat_idx=4)
    add_box_t(bm, sx + side * 0.08, 0.10 + swin_h / 2.0 + 0.04, swin_cz, 0.16, 0.08, swin_d + 0.16, mat_idx=4)
    add_box_t(bm, sx + side * 0.055, 0.10 + swin_h / 2.0 - 0.04, swin_cz, 0.11, 0.08, swin_d, mat_idx=1)
    add_box_t(bm, sx + side * 0.055, 0.10 - swin_h / 2.0 + 0.04, swin_cz, 0.11, 0.08, swin_d, mat_idx=1)
    add_box_t(bm, sx + side * 0.055, 0.10, swin_cz - swin_d / 2.0 + 0.04, 0.11, swin_h, 0.08, mat_idx=1)
    add_box_t(bm, sx + side * 0.055, 0.10, swin_cz + swin_d / 2.0 - 0.04, 0.11, swin_h, 0.08, mat_idx=1)
    add_box_t(bm, sx + side * 0.06, 0.10, swin_cz, 0.10, swin_h - 0.08, 0.06, mat_idx=1)

    return build_mesh_data(
        mesh_name,
        bm,
        [
            mats["Mat_UnitPlaster"],
            mats["Mat_Mullion"],
            mats["Mat_WindowGlass"],
            mats["Mat_WoodAccent"],
            mats["Mat_StoneSill"],
        ],
    )


def build_balcony_mesh(
    mesh_name: str,
    side: int,
    front: int,
    mats: Dict[str, bpy.types.Material],
) -> bpy.types.Mesh:
    """
    Detaylı balkon:
      0: Mat_Slab (balkon konsol döşemesi)
      1: Mat_Mullion (alt damlalık profil, dikmeler, üst küpeşte)
      2: Mat_BalconyGlass (şeffaf mavi-gri temperli cam korkuluk)
      3: Mat_TimberDeck (balkon içi ahşap deck kaplama)
      4: Mat_Planter (köşe mimari saksı)
      5: Mat_Hedge (balkon yeşil bitkisi)
      6: Mat_BalconyLight (balkon alt yüzeyi sıcak gizli LED spot şeridi)
    """
    bm = bmesh.new()
    bw = D["unitWidth"] * D["balconyWidthRatio"]  # ~6.48 m
    bd = D["balconyDepth"]                        # 1.65 m
    st = D["slabThickness"]
    rh = D["railingHeight"]
    ox = -side * 0.42

    # Balkon betonu + üst ahşap deck kaplama + ön alt koyu profil
    add_box_t(bm, ox, -st / 2.0, 0.0, bw, st, bd, mat_idx=0)
    add_box_t(bm, ox, 0.025, -front * 0.06, bw - 0.28, 0.05, bd - 0.22, mat_idx=3)
    add_box_t(bm, ox, -st + 0.04, front * (bd / 2.0 - 0.03), bw + 0.06, 0.09, 0.07, mat_idx=1)
    # Alt gizli LED şerit (alttaki balkona sıcak ışık verir)
    add_box_t(bm, ox, -st - 0.01, -front * 0.25, bw * 0.55, 0.025, 0.09, mat_idx=6)

    # Cam korkuluk panelleri (ön + 2 yan)
    add_box_t(bm, ox, rh / 2.0, front * (bd / 2.0 - 0.05), bw - 0.08, rh - 0.08, 0.04, mat_idx=2)
    add_box_t(bm, ox - bw / 2.0 + 0.05, rh / 2.0, 0.0, 0.04, rh - 0.08, bd - 0.08, mat_idx=2)
    add_box_t(bm, ox + bw / 2.0 - 0.05, rh / 2.0, 0.0, 0.04, rh - 0.08, bd - 0.08, mat_idx=2)

    # Antrasit üst küpeşte + alt cam tutucu baza + 4 dikme
    add_box_t(bm, ox, rh, front * (bd / 2.0 - 0.05), bw, 0.065, 0.075, mat_idx=1)
    add_box_t(bm, ox, 0.07, front * (bd / 2.0 - 0.05), bw, 0.10, 0.08, mat_idx=1)
    add_box_t(bm, ox - bw / 2.0 + 0.05, rh, 0.0, 0.075, 0.065, bd, mat_idx=1)
    add_box_t(bm, ox + bw / 2.0 - 0.05, rh, 0.0, 0.075, 0.065, bd, mat_idx=1)
    for frac in (-0.5, -0.17, 0.17, 0.5):
        px = ox + frac * (bw - 0.10)
        add_box_t(bm, px, rh / 2.0, front * (bd / 2.0 - 0.05), 0.055, rh, 0.055, mat_idx=1)

    # Köşe mimari saksı + yeşil çalı (yaşam hissi)
    pl_x = ox + side * (bw / 2.0 - 0.65)
    pl_z = front * (bd / 2.0 - 0.42)
    add_box_t(bm, pl_x, 0.24, pl_z, 0.95, 0.42, 0.44, mat_idx=4)
    add_icosphere_t(bm, pl_x - 0.18, 0.56, pl_z, 0.28, 0.26, 0.24, subdivisions=1, mat_idx=5)
    add_icosphere_t(bm, pl_x + 0.18, 0.60, pl_z, 0.30, 0.30, 0.26, subdivisions=1, mat_idx=5)

    return build_mesh_data(
        mesh_name,
        bm,
        [
            mats["Mat_Slab"],
            mats["Mat_Mullion"],
            mats["Mat_BalconyGlass"],
            mats["Mat_TimberDeck"],
            mats["Mat_Planter"],
            mats["Mat_Hedge"],
            mats["Mat_BalconyLight"],
        ],
    )


def build_slab_mesh(mesh_name: str, mats: Dict[str, bpy.types.Material]) -> bpy.types.Mesh:
    """Pahlı (beveled) traverten kat döşeme bandı + koyu gölge derzi — eğik güneşte keskin kenar parıltısı verir."""
    bm = bmesh.new()
    sw = BLOCK_WIDTH + D["slabOverhang"] * 2.0
    sd = BLOCK_DEPTH + D["slabOverhang"] * 2.0
    st = D["slabThickness"]
    add_box_t(bm, 0.0, 0.02, 0.0, sw, st - 0.05, sd, mat_idx=0)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.035, segments=1, affect="EDGES")
    # Alt çıkıntılı ince koyu gölge derzi
    add_box_t(bm, 0.0, -st / 2.0 + 0.03, 0.0, sw - 0.16, 0.06, sd - 0.16, mat_idx=1)
    return build_mesh_data(mesh_name, bm, [mats["Mat_Slab"], mats["Mat_SlabTrim"]])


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

    # 1) Çift basamaklı kaide, cam lobi girişi, ışıklı saçak ve giriş saksıları
    bm_plinth = bmesh.new()
    pw = BLOCK_WIDTH + D["plinthOverhang"] * 2.0
    pd = BLOCK_DEPTH + D["plinthOverhang"] * 2.0
    add_box_t(bm_plinth, 0.0, -D["plinthHeight"] / 2.0 + 0.02, 0.0, pw, D["plinthHeight"], pd, mat_idx=0)
    add_box_t(bm_plinth, 0.0, -D["plinthHeight"] + 0.08, 0.0, pw + 1.0, 0.16, pd + 1.0, mat_idx=1)

    # Avlu tarafında görkemli lobi giriş saçağı
    canopy_side = -1 if bx > 0 else 1
    cx = canopy_side * (BLOCK_WIDTH / 2.0 + 1.5)
    add_box_t(bm_plinth, cx, 3.30, 0.0, 3.0, 0.24, 5.2, mat_idx=2)
    add_box_t(bm_plinth, cx, 3.16, 0.0, 2.5, 0.05, 4.4, mat_idx=3)
    for cz in (-2.2, 2.2):
        add_box_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 + 2.75), 1.65, cz, 0.20, 3.30, 0.20, mat_idx=2)
        # Giriş merdiveni yanlarında mimari saksı + çalı
        add_box_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 + 2.1), 0.34, cz * 1.48, 1.3, 0.52, 0.9, mat_idx=5)
        add_icosphere_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 + 2.1), 0.85, cz * 1.48, 0.48, 0.44, 0.42, 1, mat_idx=6)

    # Giriş cam kapısı + sıcak iç lobi fonu
    add_box_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 + 0.05), 1.52, 0.0, 0.10, 2.80, 3.2, mat_idx=4)
    add_box_t(bm_plinth, canopy_side * (BLOCK_WIDTH / 2.0 - 0.12), 1.52, 0.0, 0.08, 2.60, 2.8, mat_idx=3)

    finalize_mesh(
        f"PLINTH_{bid}",
        bm_plinth,
        [
            mats["Mat_Plinth"],
            mats["Mat_Paving"],
            mats["Mat_Mullion"],
            mats["Mat_LobbyGlow"],
            mats["Mat_WindowGlass"],
            mats["Mat_Planter"],
            mats["Mat_Hedge"],
        ],
        col,
        location_t=(bx, 0.0, bz),
    )

    # 2) Daireler + Balkonlar + Döşemeler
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

    roof_slab_y = floors * D["floorHeight"] + D["slabThickness"] / 2.0
    instance_mesh(f"SLAB_{bid}_{floors:02d}", slab_mesh, col, (bx, roof_slab_y, bz))

    # 3) Merkezi çekirdek (CORE_<BLOK>) — tam boy + yatay doğramalı merdiven cam şeridi
    total_h = floors * D["floorHeight"]
    bm_core = bmesh.new()
    add_box_t(bm_core, 0.0, total_h / 2.0, 0.0, BLOCK_WIDTH - 0.36, total_h, D["corridorDepth"] - 0.16, mat_idx=0)
    for side in (-1, 1):
        add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.14), total_h / 2.0, 0.0, 0.08, total_h - 0.8, 1.9, mat_idx=1)
        add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.12), total_h / 2.0, -0.98, 0.14, total_h - 0.6, 0.10, mat_idx=2)
        add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.12), total_h / 2.0, 0.98, 0.14, total_h - 0.6, 0.10, mat_idx=2)
        for fl in range(1, floors):
            add_box_t(bm_core, side * (BLOCK_WIDTH / 2.0 - 0.12), fl * D["floorHeight"], 0.0, 0.14, 0.10, 2.0, mat_idx=2)
    finalize_mesh(
        f"CORE_{bid}",
        bm_core,
        [mats["Mat_Core"], mats["Mat_WindowGlass"], mats["Mat_Mullion"]],
        col,
        location_t=(bx, 0.0, bz),
    )

    # 4) Çatı tacı: parapet, güneş panelli teknik kule, ahşap teras + 4 kolonlu pergola + oturma
    bm_roof = bmesh.new()
    roof_top = total_h + D["slabThickness"]
    parapet_h = 0.92
    pw_r = BLOCK_WIDTH + D["slabOverhang"] * 1.6
    pd_r = BLOCK_DEPTH + D["slabOverhang"] * 1.6
    pt = 0.24
    add_box_t(bm_roof, 0.0, roof_top + parapet_h / 2.0, pd_r / 2.0 - pt / 2.0, pw_r, parapet_h, pt, mat_idx=0)
    add_box_t(bm_roof, 0.0, roof_top + parapet_h / 2.0, -pd_r / 2.0 + pt / 2.0, pw_r, parapet_h, pt, mat_idx=0)
    add_box_t(bm_roof, pw_r / 2.0 - pt / 2.0, roof_top + parapet_h / 2.0, 0.0, pt, parapet_h, pd_r - pt * 2, mat_idx=0)
    add_box_t(bm_roof, -pw_r / 2.0 + pt / 2.0, roof_top + parapet_h / 2.0, 0.0, pt, parapet_h, pd_r - pt * 2, mat_idx=0)
    # Antrasit harpuşta
    add_box_t(bm_roof, 0.0, roof_top + parapet_h + 0.03, pd_r / 2.0 - pt / 2.0, pw_r + 0.06, 0.06, pt + 0.06, mat_idx=1)
    add_box_t(bm_roof, 0.0, roof_top + parapet_h + 0.03, -pd_r / 2.0 + pt / 2.0, pw_r + 0.06, 0.06, pt + 0.06, mat_idx=1)
    add_box_t(bm_roof, pw_r / 2.0 - pt / 2.0, roof_top + parapet_h + 0.03, 0.0, pt + 0.06, 0.06, pd_r, mat_idx=1)
    add_box_t(bm_roof, -pw_r / 2.0 + pt / 2.0, roof_top + parapet_h + 0.03, 0.0, pt + 0.06, 0.06, pd_r, mat_idx=1)

    # Asansör / teknik kule + fotovoltaik güneş panelleri
    kh = D["coreRoofHeight"]
    add_box_t(bm_roof, 0.0, roof_top + kh / 2.0, 0.0, 5.8, kh, 4.6, mat_idx=2)
    add_box_t(bm_roof, 0.0, roof_top + kh + 0.08, 0.0, 6.2, 0.16, 5.0, mat_idx=1)
    for sp_x in (-1.6, 1.6):
        add_box_t(bm_roof, sp_x, roof_top + kh + 0.24, 0.0, 2.4, 0.08, 3.4, mat_idx=4)

    # Çatı sosyal teras deck + 4 kolonlu pergola + oturma bankı
    for px in (-5.2, 5.2):
        add_box_t(bm_roof, px, roof_top + 0.05, -4.5, 4.2, 0.10, 3.6, mat_idx=3)
        for cx_off in (-1.65, 1.65):
            for pz in (-5.8, -3.2):
                add_box_t(bm_roof, px + cx_off, roof_top + 1.28, pz, 0.14, 2.5, 0.14, mat_idx=1)
            add_box_t(bm_roof, px + cx_off, roof_top + 2.52, -4.5, 0.14, 0.14, 2.75, mat_idx=1)
        for i in range(6):
            add_box_t(bm_roof, px, roof_top + 2.60, -5.8 + i * 0.52, 3.6, 0.09, 0.12, mat_idx=3)
        # Çatı oturma sediri
        add_box_t(bm_roof, px, roof_top + 0.36, -5.2, 2.2, 0.36, 0.72, mat_idx=5)

    # Çatı kenarı çalı saksıları
    for gx in (-5.5, 0.0, 5.5):
        add_box_t(bm_roof, gx, roof_top + 0.28, 6.2, 2.2, 0.45, 0.65, mat_idx=1)
        add_box_t(bm_roof, gx, roof_top + 0.65, 6.2, 2.0, 0.38, 0.50, mat_idx=6)

    finalize_mesh(
        f"ROOF_{bid}",
        bm_roof,
        [
            mats["Mat_Slab"],
            mats["Mat_Mullion"],
            mats["Mat_Core"],
            mats["Mat_WoodAccent"],
            mats["Mat_SolarPanel"],
            mats["Mat_Fabric"],
            mats["Mat_Hedge"],
        ],
        col,
        location_t=(bx, 0.0, bz),
    )


# ---------------------------------------------------------------------------
# Zenginleştirilmiş Site Avlusu, Sosyal Alanlar, Peyzaj, Bulvar & Çevre Şehir
# ---------------------------------------------------------------------------
def build_site_and_surroundings(mats: Dict[str, bpy.types.Material], parent_col: bpy.types.Collection) -> None:
    col = make_collection("SITE_ENVIRONMENT", parent_col)
    rng = random.Random(2026)

    # 1) Geniş arazi, site podyumu, taş yollar, çimler ve oyun/spor sahası (sıfır eş-düzlem Z-fighting)
    bm_ground = bmesh.new()
    # Katman 0: Vadi taban zemini (top = -0.050)
    add_box_t(bm_ground, 0.0, -0.20, 0.0, 600.0, 0.30, 600.0, mat_idx=0)
    # Katman 4: Site podyum plakası (top = +0.050)
    add_box_t(bm_ground, 0.0, -0.02, -4.0, 100.0, 0.14, 96.0, mat_idx=1)
    # Katman 5b: Ana yürüyüş eksenleri (top = +0.094, kesişimde çakışmasız bölünmüş)
    add_box_t(bm_ground, 0.0, 0.072, -3.0, 96.0, 0.044, 15.0, mat_idx=2)
    add_box_t(bm_ground, 0.0, 0.072, -30.25, 16.0, 0.044, 39.5, mat_idx=2)
    add_box_t(bm_ground, 0.0, 0.072, 23.25, 16.0, 0.044, 37.5, mat_idx=2)

    # Katman 5: 4 çim adası (top = +0.085; güney çimler z=32.8'de biter -> misafir otoparkları z=[33.25..41.75] ile 0 çakışma!)
    for gx, gz, gw, gd in [
        (-28.0, 18.9, 38.0, 27.8),
        (28.0, 18.9, 38.0, 27.8),
        (-28.0, -28.0, 38.0, 38.0),
        (28.0, -28.0, 38.0, 38.0),
    ]:
        add_box_t(bm_ground, gx, 0.065, gz, gw, 0.04, gd, mat_idx=3)

    # Batı çim köşesinde çocuk oyun & çok amaçlı saha alanı (top = +0.115)
    add_box_t(bm_ground, -38.5, 0.095, -3.0, 13.0, 0.04, 11.0, mat_idx=5)

    # Çevre mahalle parkları (top = +0.010, kesişimsiz yürüyüş yolları top = +0.055)
    add_box_t(bm_ground, 96.0, -0.02, -4.0, 44.0, 0.06, 74.0, mat_idx=4)
    add_box_t(bm_ground, -98.0, -0.02, 24.0, 42.0, 0.06, 48.0, mat_idx=4)
    add_box_t(bm_ground, 96.0, 0.035, -4.0, 38.0, 0.04, 3.6, mat_idx=2)
    add_box_t(bm_ground, 96.0, 0.035, -21.9, 4.0, 0.04, 32.2, mat_idx=2)
    add_box_t(bm_ground, 96.0, 0.035, 13.9, 4.0, 0.04, 32.2, mat_idx=2)

    finalize_mesh(
        "SITE_GROUND_AND_GRASS",
        bm_ground,
        [
            mats["Mat_Ground"],
            mats["Mat_SitePad"],
            mats["Mat_Paving"],
            mats["Mat_Grass"],
            mats["Mat_ParkGrass"],
            mats["Mat_PlayCourt"],
        ],
        col,
        uv_scale=0.14,
    )

    # 2) Merkezi Sosyal Avlu: Büyük Havuz + Çocuk Havuzu + Şemsiyeler + Su Altı Işıkları + Lounge Pergola
    bm_pool = bmesh.new()
    # Ana havuz çerçevesi + su (x=0, z=-1.5)
    add_box_t(bm_pool, 0.0, 0.14, -1.5, 10.6, 0.24, 12.6, mat_idx=0)
    add_box_t(bm_pool, 0.0, 0.21, -1.5, 9.2, 0.14, 11.2, mat_idx=1)
    # Çocuk havuzu (kuzey bitişiğinde)
    add_box_t(bm_pool, 0.0, 0.14, -9.6, 7.6, 0.24, 3.8, mat_idx=0)
    add_box_t(bm_pool, 0.0, 0.21, -9.6, 6.4, 0.14, 2.8, mat_idx=1)

    # Su altı havuz ışıkları (akşam turkuaz parlar!) + orta ahşap köprü + dekoratif fıskiye jetleri
    for lz in (-5.2, -1.5, 2.2):
        add_box_t(bm_pool, -4.45, 0.24, lz, 0.12, 0.10, 0.65, mat_idx=6)
        add_box_t(bm_pool, 4.45, 0.24, lz, 0.12, 0.10, 0.65, mat_idx=6)
    # Ana havuz ile çocuk havuzu arası ahşap yaya köprüsü
    add_box_t(bm_pool, 0.0, 0.34, -7.75, 10.2, 0.16, 1.35, mat_idx=2)
    add_box_t(bm_pool, 0.0, 0.92, -8.36, 9.6, 0.06, 0.06, mat_idx=3)
    add_box_t(bm_pool, 0.0, 0.92, -7.14, 9.6, 0.06, 0.06, mat_idx=3)
    # Havuz içi 3 ince fıskiye su sütunu
    for fz in (-3.6, -1.5, 0.6):
        add_cylinder_t(bm_pool, 0.0, 0.85, fz, 0.08, 0.18, 1.15, segments=6, mat_idx=7)

    # Ahşap güneşlenme deck (doğu & batı)
    add_box_t(bm_pool, -7.2, 0.12, -3.5, 3.8, 0.16, 17.6, mat_idx=2)
    add_box_t(bm_pool, 7.2, 0.12, -3.5, 3.8, 0.16, 17.6, mat_idx=2)

    # Şezlonglar + krem güneş şemsiyeleri (4 adet)
    for lz in (-6.5, -2.5, 1.5, 5.2):
        add_box_t(bm_pool, -7.2, 0.30, lz, 1.95, 0.18, 0.78, mat_idx=5)
        add_box_t(bm_pool, 7.2, 0.30, lz, 1.95, 0.18, 0.78, mat_idx=5)
    for ux, uz in [(-7.3, -4.5), (-7.3, 3.3), (7.3, -4.5), (7.3, 3.3)]:
        add_cylinder_t(bm_pool, ux, 1.35, uz, 0.05, 0.04, 2.5, segments=6, mat_idx=3)
        add_cylinder_t(bm_pool, ux, 2.55, uz, 1.45, 0.10, 0.42, segments=8, mat_idx=5)

    # Kuzey pergola lounge köşkü + U-oturma + sehpa + sıcak lineer aydınlatma
    for px in (-4.6, 4.6):
        for pz in (-15.0, -12.2):
            add_box_t(bm_pool, px, 1.60, pz, 0.18, 3.1, 0.18, mat_idx=3)
    add_box_t(bm_pool, 0.0, 3.16, -13.6, 9.8, 0.16, 3.2, mat_idx=3)
    for i in range(10):
        add_box_t(bm_pool, -4.3 + i * 0.95, 3.10, -13.6, 0.12, 0.14, 2.9, mat_idx=2)
    add_box_t(bm_pool, 0.0, 3.00, -13.6, 8.6, 0.05, 0.18, mat_idx=4)
    # Pergola içi deck + oturma grubu
    add_box_t(bm_pool, 0.0, 0.12, -13.6, 9.8, 0.16, 3.6, mat_idx=2)
    add_box_t(bm_pool, 0.0, 0.46, -14.5, 5.4, 0.46, 0.85, mat_idx=5)
    add_box_t(bm_pool, 0.0, 0.34, -13.2, 2.4, 0.28, 0.90, mat_idx=3)

    # Yürüyüş yolu oturma bankları (6 adet)
    for bx_p, bz_p, rot in [(-18, -3.0, 0), (18, -3.0, 0), (-30, 3.5, 0), (30, 3.5, 0), (-6.8, 22, math.pi / 2), (6.8, 22, math.pi / 2)]:
        add_box_t(bm_pool, bx_p, 0.44, bz_p, 2.1, 0.10, 0.58, mat_idx=2, rot_y=rot)
        add_box_t(bm_pool, bx_p, 0.22, bz_p, 1.8, 0.36, 0.48, mat_idx=3, rot_y=rot)

    finalize_mesh(
        "SITE_COURTYARD_POOL",
        bm_pool,
        [
            mats["Mat_PoolCoping"],
            mats["Mat_PoolWater"],
            mats["Mat_TimberDeck"],
            mats["Mat_Mullion"],
            mats["Mat_LampGlow"],
            mats["Mat_Fabric"],
            mats["Mat_PoolLight"],
            mats["Mat_Fountain"],
        ],
        col,
        uv_scale=0.35,
    )

    # 3) Ana Bulvar, Çevre Caddeleri, Kaldırımlar, Şeritler, Yaya Geçidi & Otopark (sıfır eş-düzlem çakışma)
    bm_roads = bmesh.new()
    # Katman 1: Doğu-Batı ana bulvar + kuzey caddesi (top = +0.010)
    add_box_t(bm_roads, 0.0, -0.02, 53.0, 480.0, 0.06, 14.5, mat_idx=0)
    add_box_t(bm_roads, 0.0, -0.02, -60.0, 480.0, 0.06, 11.0, mat_idx=0)
    # Kuzey-Güney yan caddeler kavşaklarda bölünerek sıfır Z-fighting ile bağlanır (top = +0.010)
    for side_x in (-58.0, 58.0):
        add_box_t(bm_roads, side_x, -0.02, 118.125, 11.0, 0.06, 115.75, mat_idx=0)
        add_box_t(bm_roads, side_x, -0.02, -4.375, 11.0, 0.06, 100.25, mat_idx=0)
        add_box_t(bm_roads, side_x, -0.02, -124.75, 11.0, 0.06, 118.5, mat_idx=0)

    # Site ana giriş araç rampası (bulvar -> avlu arası kesintisiz, top = +0.098)
    add_box_t(bm_roads, 0.0, 0.068, 43.2, 8.8, 0.06, 6.2, mat_idx=0)

    # Açık misafir otoparkları (çimden tamamen ayrı, podyum üstünde temiz +0.100 asfalt + bordür + +0.123 park çizgileri)
    for side in (-1, 1):
        px_c = side * 38.0
        add_box_t(bm_roads, px_c, 0.075, 37.5, 18.0, 0.05, 8.5, mat_idx=0)
        # Otopark çevre beton bordürleri (kuzey, iç yan, dış yan — top = +0.145)
        add_box_t(bm_roads, px_c, 0.115, 33.15, 18.4, 0.06, 0.24, mat_idx=2)
        add_box_t(bm_roads, px_c - side * 9.12, 0.115, 37.5, 0.24, 0.06, 8.9, mat_idx=2)
        add_box_t(bm_roads, px_c + side * 9.12, 0.115, 37.5, 0.24, 0.06, 8.9, mat_idx=2)
        for i in range(7):
            add_box_t(bm_roads, side * (30.0 + i * 2.65), 0.114, 37.5, 0.14, 0.018, 5.2, mat_idx=1)

    # Kaldırımlar + bordür yükseklikleri (site giriş kapısı x=[-4.6..+4.6] arası açık bırakılır)
    add_box_t(bm_roads, -122.3, 0.08, 44.8, 235.4, 0.14, 2.5, mat_idx=2)
    add_box_t(bm_roads, 122.3, 0.08, 44.8, 235.4, 0.14, 2.5, mat_idx=2)
    add_box_t(bm_roads, 0.0, 0.08, 61.5, 480.0, 0.14, 2.7, mat_idx=2)
    add_box_t(bm_roads, -51.4, 0.08, -4.0, 2.3, 0.14, 106.0, mat_idx=2)
    add_box_t(bm_roads, 51.4, 0.08, -4.0, 2.3, 0.14, 106.0, mat_idx=2)

    # Şerit çizgileri, orta refüj adası, yaya geçitleri (top = +0.047, yol üstünde net ayrım)
    for mx_seg in [(-125.0, 118.0), (-33.0, 42.0), (33.0, 42.0), (125.0, 118.0)]:
        cx_m, len_m = mx_seg
        add_box_t(bm_roads, cx_m, 0.12, 53.0, len_m, 0.20, 1.55, mat_idx=2)
    for x in range(-190, 195, 10):
        if -10 <= x <= 10 or abs(abs(x) - 58) < 9:
            continue
        add_box_t(bm_roads, float(x), 0.035, 49.4, 4.4, 0.024, 0.20, mat_idx=1)
        add_box_t(bm_roads, float(x), 0.035, 56.6, 4.4, 0.024, 0.20, mat_idx=1)
    for z in range(-130, 135, 12):
        if 44 <= z <= 63 or -66 <= z <= -54:
            continue
        add_box_t(bm_roads, -58.0, 0.035, float(z), 0.20, 0.024, 4.6, mat_idx=1)
        add_box_t(bm_roads, 58.0, 0.035, float(z), 0.20, 0.024, 4.6, mat_idx=1)
    for i in range(6):
        add_box_t(bm_roads, -5.0 + i * 2.0, 0.035, 47.4, 0.9, 0.024, 3.2, mat_idx=1)
    # Doğu ve batı kavşak yaya geçitleri
    for side_x in (-58.0, 58.0):
        for i in range(5):
            add_box_t(bm_roads, side_x - 3.6 + i * 1.8, 0.035, 44.0, 0.75, 0.024, 2.8, mat_idx=1)
            add_box_t(bm_roads, side_x - 3.6 + i * 1.8, 0.035, 62.0, 0.75, 0.024, 2.8, mat_idx=1)

    finalize_mesh(
        "SITE_ROADS_AND_PARKING",
        bm_roads,
        [mats["Mat_Asphalt"], mats["Mat_RoadStripe"], mats["Mat_Sidewalk"]],
        col,
        uv_scale=0.18,
    )

    # 4) Site Çevre Duvarı, Modern Güvenlik Kapısı & Bahçe Aydınlatmalı Direkler
    bm_wall = bmesh.new()
    add_box_t(bm_wall, -27.5, 0.65, 43.2, 44.0, 1.3, 0.40, mat_idx=0)
    add_box_t(bm_wall, 27.5, 0.65, 43.2, 44.0, 1.3, 0.40, mat_idx=0)
    add_box_t(bm_wall, 0.0, 0.65, -51.6, 99.6, 1.3, 0.40, mat_idx=0)
    add_box_t(bm_wall, -49.6, 0.65, -4.2, 0.40, 1.3, 95.0, mat_idx=0)
    add_box_t(bm_wall, 49.6, 0.65, -4.2, 0.40, 1.3, 95.0, mat_idx=0)
    add_box_t(bm_wall, -27.5, 1.48, 43.2, 43.6, 0.34, 0.14, mat_idx=1)
    add_box_t(bm_wall, 27.5, 1.48, 43.2, 43.6, 0.34, 0.14, mat_idx=1)

    # Giriş takı + güvenlik ofisi
    add_box_t(bm_wall, 0.0, 4.15, 42.6, 14.0, 0.46, 3.2, mat_idx=2)
    add_box_t(bm_wall, -6.4, 2.05, 42.6, 0.78, 4.1, 2.8, mat_idx=0)
    add_box_t(bm_wall, 6.4, 2.05, 42.6, 0.78, 4.1, 2.8, mat_idx=0)
    add_box_t(bm_wall, 8.8, 1.55, 41.2, 3.8, 3.1, 2.9, mat_idx=2)
    add_box_t(bm_wall, 8.8, 1.75, 42.7, 2.7, 1.65, 0.08, mat_idx=3)
    add_box_t(bm_wall, 0.0, 3.90, 42.6, 11.8, 0.05, 0.26, mat_idx=4)

    finalize_mesh(
        "SITE_PERIMETER_GATE",
        bm_wall,
        [mats["Mat_WallStone"], mats["Mat_WoodAccent"], mats["Mat_Mullion"], mats["Mat_WindowGlass"], mats["Mat_LampGlow"]],
        col,
    )

    # 5) Sokak Lambaları + Site İçi Direkler + Alçak Bollard Yürüyüş Yolu Işıkları
    bm_lamps = bmesh.new()
    lamp_coords: List[Tuple[float, float, float]] = []
    for x in range(-90, 95, 18):
        if not (-10 <= x <= 10):
            lamp_coords.append((float(x), 45.2, 6.4))
        lamp_coords.append((float(x) + 9.0, 61.2, 6.4))
    for z in (-38.0, -24.0, 12.0, 26.0, 36.0):
        lamp_coords.append((-6.8, z, 3.3))
        lamp_coords.append((6.8, z, 3.3))
    for x in (-36.0, -22.0, 22.0, 36.0):
        lamp_coords.append((x, -3.0, 3.3))

    for lx, lz, lh in lamp_coords:
        add_cylinder_t(bm_lamps, lx, lh / 2.0, lz, 0.11, 0.07, lh, segments=6, mat_idx=0)
        head_w = 0.88 if lh > 5.0 else 0.44
        add_box_t(bm_lamps, lx, lh + 0.06, lz, head_w, 0.12, 0.34, mat_idx=0)
        add_box_t(bm_lamps, lx, lh - 0.02, lz, head_w - 0.12, 0.06, 0.24, mat_idx=1)

    # Alçak mimari bollard yürüme ışıkları (0.85m boyunda)
    for bz_b in (-31.0, -17.0, 8.0, 19.0, 31.0):
        for bx_b in (-8.2, 8.2):
            add_box_t(bm_lamps, bx_b, 0.42, bz_b, 0.16, 0.80, 0.16, mat_idx=0)
            add_box_t(bm_lamps, bx_b, 0.72, bz_b, 0.17, 0.16, 0.17, mat_idx=1)

    finalize_mesh("SITE_STREET_LAMPS", bm_lamps, [mats["Mat_LampPole"], mats["Mat_LampGlow"]], col)

    # 6) Peyzaj: 3-Katmanlı Organik Ağaçlar, Akdeniz Servileri & Çalı Şeritleri
    bm_trees = bmesh.new()
    broad_trees: List[Tuple[float, float, float]] = []
    cypress_trees: List[Tuple[float, float, float]] = []

    for x in range(-96, 100, 11):
        if -10 <= x <= 10:
            continue
        broad_trees.append((float(x), 44.6, 0.95 + rng.random() * 0.35))
        if abs(x) <= 78:
            broad_trees.append((float(x) + 5.0, 62.8, 0.90 + rng.random() * 0.38))

    for tx, tz in [
        (-44, 34), (-44, 16), (-44, 2), (-44, -18), (-44, -36), (-44, -46),
        (44, 34), (44, 16), (44, 2), (44, -18), (44, -36), (44, -46),
        (-34, -46), (-18, -46), (18, -46), (34, -46),
        (-36, 4.5), (-22, 4.5), (22, 4.5), (36, 4.5),
        (-36, -10.5), (36, -10.5),
    ]:
        broad_trees.append((tx + rng.uniform(-0.9, 0.9), tz + rng.uniform(-0.9, 0.9), 0.90 + rng.random() * 0.42))

    for _ in range(22):
        broad_trees.append((rng.uniform(76, 116), rng.uniform(-38, 30), 0.95 + rng.random() * 0.55))
    for _ in range(14):
        broad_trees.append((rng.uniform(-117, -79), rng.uniform(3, 45), 0.95 + rng.random() * 0.48))

    for cz in (-11.5, -7.2, 1.0, 5.2):
        cypress_trees.append((-10.5, cz, 0.95 + rng.random() * 0.25))
        cypress_trees.append((10.5, cz, 0.95 + rng.random() * 0.25))
    for cx in (-11.8, -8.8, 8.8, 11.8):
        cypress_trees.append((cx, 39.8, 1.0 + rng.random() * 0.22))

    # 3 kümeli daha dolgun doğal taç
    for tx, tz, sc in broad_trees:
        th = 2.7 * sc
        add_cylinder_t(bm_trees, tx, th / 2.0, tz, 0.23 * sc, 0.13 * sc, th, segments=6, mat_idx=0)
        mat_i = rng.choice([1, 2, 3])
        add_icosphere_t(bm_trees, tx, th + 1.45 * sc, tz, 1.9 * sc, 1.55 * sc, 1.9 * sc, subdivisions=1, mat_idx=mat_i)
        add_icosphere_t(bm_trees, tx + 0.65 * sc, th + 2.15 * sc, tz - 0.40 * sc, 1.3 * sc, 1.15 * sc, 1.3 * sc, subdivisions=1, mat_idx=mat_i)
        add_icosphere_t(bm_trees, tx - 0.60 * sc, th + 1.80 * sc, tz + 0.55 * sc, 1.2 * sc, 1.05 * sc, 1.2 * sc, subdivisions=1, mat_idx=mat_i)

    for tx, tz, sc in cypress_trees:
        add_cylinder_t(bm_trees, tx, 0.7 * sc, tz, 0.14 * sc, 0.09 * sc, 1.4 * sc, segments=5, mat_idx=0)
        add_icosphere_t(bm_trees, tx, 3.7 * sc, tz, 0.78 * sc, 2.85 * sc, 0.78 * sc, subdivisions=1, mat_idx=3)

    for hx, hz, hw, hh, hd in [
        (-28.0, 32.0, 18.0, 0.85, 0.85),
        (28.0, 32.0, 18.0, 0.85, 0.85),
        (-9.6, 23.0, 0.85, 0.85, 18.0),
        (9.6, 23.0, 0.85, 0.85, 18.0),
        (-9.6, -27.0, 0.85, 0.85, 22.0),
        (9.6, -27.0, 0.85, 0.85, 22.0),
    ]:
        add_box_t(bm_trees, hx, hh / 2.0 + 0.04, hz, hw, hh, hd, mat_idx=4)

    finalize_mesh(
        "SITE_TREES_AND_HEDGES",
        bm_trees,
        [mats["Mat_Trunk"], mats["Mat_FoliageLight"], mats["Mat_FoliageMid"], mats["Mat_FoliageDark"], mats["Mat_Hedge"]],
        col,
    )

    # 7) Detaylı Mimari Araçlar (farlar & kırmızı stoplar akşam yanar!)
    bm_cars = bmesh.new()
    # (x, z, rotY, bodyMatIdx [0=light,1=dark,2=silver], isMoving)
    car_placements: List[Tuple[float, float, float, int, bool]] = [
        (-31.3, 37.5, 0.0, 0, False),
        (-36.6, 37.5, math.pi, 1, False),
        (-41.9, 37.5, 0.0, 2, False),
        (31.3, 37.5, math.pi, 1, False),
        (36.6, 37.5, 0.0, 0, False),
        (44.6, 37.5, math.pi, 2, False),
        # Ön bulvar seyir halinde (farlar & stoplar aktif)
        (-34.0, 50.2, math.pi / 2.0, 0, True),
        (28.0, 55.8, -math.pi / 2.0, 1, True),
        (68.0, 50.2, math.pi / 2.0, 2, True),
        (-68.0, 55.8, -math.pi / 2.0, 0, True),
        (-55.6, -12.0, 0.0, 1, True),
        (60.4, 14.0, math.pi, 2, True),
    ]
    for cx, cz, rot_y, body_mat, is_moving in car_placements:
        base_y = 0.0 if is_moving else 0.09
        add_box_t(bm_cars, cx, base_y + 0.56, cz, 1.86, 0.64, 4.45, mat_idx=body_mat, rot_y=rot_y)
        add_box_t(bm_cars, cx, base_y + 1.12, cz, 1.62, 0.52, 2.35, mat_idx=3, rot_y=rot_y)
        add_box_t(bm_cars, cx, base_y + 1.40, cz, 1.54, 0.08, 2.05, mat_idx=body_mat, rot_y=rot_y)
        cos_r, sin_r = math.cos(rot_y), math.sin(rot_y)
        for wx in (-0.88, 0.88):
            for wz in (-1.35, 1.35):
                rx = cx + wx * cos_r + wz * sin_r
                rz = cz - wx * sin_r + wz * cos_r
                add_box_t(bm_cars, rx, base_y + 0.28, rz, 0.24, 0.52, 0.62, mat_idx=4, rot_y=rot_y)
        if is_moving:
            # Ön farlar (+Z lokal) ve arka kırmızı stoplar (-Z lokal)
            for lx_c in (-0.62, 0.62):
                fx = cx + lx_c * cos_r + 2.23 * sin_r
                fz_c = cz - lx_c * sin_r + 2.23 * cos_r
                add_box_t(bm_cars, fx, base_y + 0.60, fz_c, 0.34, 0.16, 0.06, mat_idx=5, rot_y=rot_y)
                bx_c = cx + lx_c * cos_r - 2.23 * sin_r
                bz_c = cz - lx_c * sin_r - 2.23 * cos_r
                add_box_t(bm_cars, bx_c, base_y + 0.62, bz_c, 0.36, 0.14, 0.06, mat_idx=6, rot_y=rot_y)

    finalize_mesh(
        "SITE_CARS",
        bm_cars,
        [
            mats["Mat_CarLight"],
            mats["Mat_CarDark"],
            mats["Mat_CarSilver"],
            mats["Mat_CarGlass"],
            mats["Mat_Wheel"],
            mats["Mat_CarHeadlight"],
            mats["Mat_CarTaillight"],
        ],
        col,
    )

    # 8) Çevre Mahalle Bağlam Yapıları (3 farklı mimari tip: teraslı konut, bulvar ofisi, park villaları)
    bm_ctx = bmesh.new()
    # (x, z, w, d, floors, style: 'res' | 'office' | 'villa')
    context_buildings: List[Tuple[float, float, float, float, int, str]] = [
        # Ön bulvar karşı cephesi (bulvar ticari/ofis + teraslı rezidanslar)
        (-80, 82, 22, 16, 5, "res"), (-44, 82, 24, 15, 6, "office"), (44, 82, 22, 15, 6, "office"),
        (82, 82, 24, 16, 5, "res"), (116, 84, 22, 16, 5, "res"),
        (-62, 114, 26, 18, 7, "res"), (-22, 114, 24, 16, 6, "res"), (24, 114, 28, 18, 8, "res"), (72, 116, 22, 18, 6, "res"),
        # Batı komşu parseller
        (-86, -12, 20, 18, 6, "res"), (-86, -42, 22, 16, 7, "office"), (-84, -84, 24, 18, 5, "res"),
        (-124, 24, 22, 20, 6, "res"), (-124, -16, 24, 20, 8, "res"), (-122, -52, 22, 18, 7, "res"),
        # Doğu park çevresi butik villalar + kuzeydoğu blokları
        (86, -50, 22, 16, 6, "res"), (86, -84, 24, 18, 7, "res"),
        (134, 26, 14, 12, 2, "villa"), (134, 4, 14, 12, 2, "villa"), (134, -18, 14, 12, 2, "villa"),
        (134, -44, 22, 18, 5, "res"),
        # Kuzey arka mahalle
        (-46, -84, 24, 16, 6, "res"), (-14, -86, 22, 18, 8, "office"), (20, -84, 24, 16, 7, "res"), (52, -86, 20, 18, 5, "res"),
        (-34, -118, 26, 18, 7, "res"), (12, -120, 28, 18, 9, "res"), (58, -118, 24, 18, 6, "res"),
    ]

    for idx_b, (cx, cz, cw, cd, cfloors, style) in enumerate(context_buildings):
        ch = cfloors * 3.0
        body_m = 0 if idx_b % 2 == 0 else 1
        add_box_t(bm_ctx, cx, ch / 2.0, cz, cw, ch, cd, mat_idx=body_m)

        if style == "villa":
            # Kırma kiremit çatı efekti (kademeli piramit)
            add_box_t(bm_ctx, cx, ch + 0.55, cz, cw + 0.8, 0.9, cd + 0.8, mat_idx=4)
            add_box_t(bm_ctx, cx, ch + 1.35, cz, cw * 0.65, 0.75, cd * 0.65, mat_idx=4)
            add_box_t(bm_ctx, cx, ch + 1.95, cz, cw * 0.30, 0.55, cd * 0.30, mat_idx=4)
        else:
            # Parapet + kademeli çatı çekme katı + mekanik kutu
            add_box_t(bm_ctx, cx, ch + 0.35, cz, cw + 0.32, 0.72, cd + 0.32, mat_idx=2)
            if cfloors >= 6:
                add_box_t(bm_ctx, cx, ch + 1.65, cz, cw * 0.58, 2.2, cd * 0.54, mat_idx=body_m)
                add_box_t(bm_ctx, cx, ch + 2.85, cz, cw * 0.60, 0.25, cd * 0.56, mat_idx=2)
            else:
                add_box_t(bm_ctx, cx + cw * 0.16, ch + 1.4, cz - cd * 0.12, 4.4, 1.8, 3.6, mat_idx=2)

        win_h = 1.45 if style == "office" else 1.05
        win_w_ratio = 0.86 if style == "office" else 0.74
        for fl in range(1, cfloors):
            fy = fl * 3.0 - 1.1
            lit_front = (idx_b * 3 + fl * 5) % 4 == 0
            lit_back = (idx_b * 7 + fl * 3) % 4 == 0
            add_box_t(bm_ctx, cx, fy, cz + cd / 2.0 + 0.03, cw * win_w_ratio, win_h, 0.06, mat_idx=5 if lit_front else 3)
            add_box_t(bm_ctx, cx, fy, cz - cd / 2.0 - 0.03, cw * win_w_ratio, win_h, 0.06, mat_idx=5 if lit_back else 3)

    finalize_mesh(
        "SITE_CONTEXT_CITY",
        bm_ctx,
        [
            mats["Mat_ContextBuilding"],
            mats["Mat_ContextBuildingAlt"],
            mats["Mat_ContextRoof"],
            mats["Mat_ContextWindow"],
            mats["Mat_VillaRoof"],
            mats["Mat_ContextLitWindow"],
        ],
        col,
        uv_scale=0.12,
    )

    # 9) Bulvar Karşısı Butik Kafe/Ticari Pavyonlar, Otobüs Durağı, Trafik Işıkları, Park Kamelyası & Basketbol Potası
    bm_urban = bmesh.new()
    # İki adet 2 katlı cam cepheli butik kafe/mağaza pavyonu (ön bulvar karşısı, x=-14 ve x=16, z=74)
    for px in (-14.0, 16.0):
        add_box_t(bm_urban, px, 3.2, 74.0, 22.0, 6.4, 11.0, mat_idx=0)
        add_box_t(bm_urban, px, 6.65, 74.0, 22.6, 0.5, 11.6, mat_idx=1)
        # Zemin kat geniş vitrin + sıcak kafe iç ışığı + ahşap tente
        add_box_t(bm_urban, px, 1.75, 68.42, 18.6, 3.1, 0.10, mat_idx=2)
        add_box_t(bm_urban, px, 1.75, 68.58, 18.0, 2.8, 0.08, mat_idx=3)
        add_box_t(bm_urban, px, 3.55, 67.4, 19.8, 0.16, 2.2, mat_idx=4)
        # Üst kat pencere şeridi
        add_box_t(bm_urban, px, 5.0, 68.44, 18.4, 1.4, 0.08, mat_idx=2)
        # Kafe önü açık hava masaları ve şemsiyeler
        for mx in (-6.0, 0.0, 6.0):
            add_cylinder_t(bm_urban, px + mx, 1.35, 65.5, 0.04, 0.04, 2.4, segments=6, mat_idx=1)
            add_cylinder_t(bm_urban, px + mx, 2.45, 65.5, 1.25, 0.08, 0.36, segments=8, mat_idx=5)

    # Modern cam otobüs durağı (z=61.8, x=-28)
    add_box_t(bm_urban, -28.0, 1.45, 62.2, 5.2, 2.6, 0.10, mat_idx=2)
    add_box_t(bm_urban, -28.0, 2.82, 61.5, 5.6, 0.14, 1.8, mat_idx=1)
    add_box_t(bm_urban, -28.0, 0.52, 61.8, 3.6, 0.12, 0.55, mat_idx=4)

    # Doğu ve batı kavşak trafik ışığı direkleri
    for ix, iz, green_on in [(-52.2, 45.8, True), (52.2, 60.4, False), (-52.2, 60.4, False), (52.2, 45.8, True)]:
        add_cylinder_t(bm_urban, ix, 2.7, iz, 0.10, 0.08, 5.4, segments=6, mat_idx=1)
        add_box_t(bm_urban, ix, 5.2, iz, 0.34, 1.05, 0.34, mat_idx=1)
        add_box_t(bm_urban, ix, 5.45, iz + (0.18 if iz < 53 else -0.18), 0.18, 0.18, 0.06, mat_idx=6 if not green_on else 1)
        add_box_t(bm_urban, ix, 4.95, iz + (0.18 if iz < 53 else -0.18), 0.18, 0.18, 0.06, mat_idx=7 if green_on else 1)

    # Doğu mahalle parkı ahşap kameriye + banklar
    for gx_p in (93.2, 98.8):
        for gz_p in (-6.8, -1.2):
            add_box_t(bm_urban, gx_p, 1.5, gz_p, 0.18, 3.0, 0.18, mat_idx=1)
    add_box_t(bm_urban, 96.0, 3.12, -4.0, 6.6, 0.22, 6.6, mat_idx=4)
    add_box_t(bm_urban, 96.0, 0.10, -4.0, 6.8, 0.18, 6.8, mat_idx=4)

    # Batı spor sahası basketbol potası + oyun kulesi
    add_cylinder_t(bm_urban, -44.2, 1.85, -3.0, 0.09, 0.08, 3.6, segments=6, mat_idx=1)
    add_box_t(bm_urban, -43.6, 3.35, -3.0, 0.10, 1.05, 1.65, mat_idx=5)
    add_box_t(bm_urban, -43.25, 3.05, -3.0, 0.45, 0.06, 0.45, mat_idx=6)

    # Orta refüj budanmış çalı şeritleri
    for mx_seg in [(-125.0, 114.0), (-33.0, 38.0), (33.0, 38.0), (125.0, 114.0)]:
        add_box_t(bm_urban, mx_seg[0], 0.50, 53.0, mx_seg[1], 0.56, 0.85, mat_idx=8)

    finalize_mesh(
        "SITE_URBAN_STREETSCAPE",
        bm_urban,
        [
            mats["Mat_ContextBuilding"],
            mats["Mat_Mullion"],
            mats["Mat_WindowGlass"],
            mats["Mat_CafeGlow"],
            mats["Mat_TimberDeck"],
            mats["Mat_Fabric"],
            mats["Mat_TrafficRed"],
            mats["Mat_TrafficGreen"],
            mats["Mat_Hedge"],
        ],
        col,
    )

    # 10) Çevre Vadi Topografyası (r > 148m dışında yumuşak yükselen doğal Ankara tepeleri)
    bm_hills = bmesh.new()
    grid_n = 48
    extent = 330.0
    step = (extent * 2.0) / grid_n
    verts_grid: List[List[bmesh.types.BMVert]] = []
    for iz in range(grid_n + 1):
        row: List[bmesh.types.BMVert] = []
        tz = -extent + iz * step
        for ix in range(grid_n + 1):
            tx = -extent + ix * step
            dist = math.hypot(tx, tz)
            if dist <= 148.0:
                ty = -0.35
            else:
                blend = min(1.0, (dist - 148.0) / 115.0)
                smooth_b = blend * blend * (3.0 - 2.0 * blend)
                wave = (
                    math.sin(tx * 0.017 + 0.6) * math.cos(tz * 0.015 - 0.4) * 14.0
                    + math.sin((tx + tz) * 0.026) * 6.5
                    + math.cos((tx - tz) * 0.032) * 4.0
                    + 13.5
                )
                ty = -0.35 + max(0.0, wave) * smooth_b
            row.append(bm_hills.verts.new(t2b(tx, ty, tz)))
        verts_grid.append(row)

    bm_hills.verts.ensure_lookup_table()
    for iz in range(grid_n):
        for ix in range(grid_n):
            v00 = verts_grid[iz][ix]
            v10 = verts_grid[iz][ix + 1]
            v11 = verts_grid[iz + 1][ix + 1]
            v01 = verts_grid[iz + 1][ix]
            # Sadece iç düz bölgenin dışındaki (veya kenarındaki) yüzeyleri oluştur
            if v00.co.z > -0.34 or v10.co.z > -0.34 or v11.co.z > -0.34 or v01.co.z > -0.34:
                f = bm_hills.faces.new((v00, v10, v11, v01))
                f.smooth = True
                f.material_index = 0

    finalize_mesh("SITE_VALLEY_TERRAIN", bm_hills, [mats["Mat_ValleyHill"]], col, uv_scale=0.04)


def setup_blender_lighting_and_camera(col: bpy.types.Collection) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"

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
    sky.sun_elevation = math.radians(42.0)
    sky.sun_rotation = math.radians(30.0)
    bg.inputs["Strength"].default_value = 0.65
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("VadiSun", type="SUN")
    sun_data.energy = 4.2
    sun_data.angle = math.radians(2.0)
    sun_data.color = (1.0, 0.96, 0.90)
    sun_obj = bpy.data.objects.new("VadiSun", sun_data)
    sun_obj.rotation_euler = (math.radians(46.0), math.radians(12.0), math.radians(-35.0))
    link_obj(sun_obj, col)

    cam_data = bpy.data.cameras.new("VadiOverviewCam")
    cam_data.lens = 35.0
    cam_data.clip_start = 0.5
    cam_data.clip_end = 1000.0
    cam_obj = bpy.data.objects.new("VadiOverviewCam", cam_data)
    cam_pos = t2b(74.0, 58.0, 88.0)
    cam_tgt = t2b(0.0, 12.0, -3.0)
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (cam_tgt - cam_pos).to_track_quat("-Z", "Y").to_euler()
    link_obj(cam_obj, col)
    scene.camera = cam_obj


def verify_scene_contract() -> Dict[str, int]:
    names = set(bpy.data.objects.keys())
    expected_units = sum(b["floorCount"] * 4 for b in BLOCKS)
    found_units = sum(1 for n in names if n.startswith("UNIT_"))
    found_balconies = sum(1 for n in names if n.startswith("BALCONY_"))
    found_slabs = sum(1 for n in names if n.startswith("SLAB_"))
    assert found_units == expected_units, f"UNIT sayisi uyusmuyor: {found_units} != {expected_units}"
    assert "UNIT_D_020" in names, "UNIT_D_020 eksik!"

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
    parser.add_argument("--glb", default="public/models/vadi-rezidans.glb")
    parser.add_argument("--blend", default="blender/vadi_rezidans.blend")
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

    blend_path = Path(args.blend).resolve()
    blend_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))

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
