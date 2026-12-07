"""
Vadi Rezidans — Blender 5.3 Yüksek Detaylı Daire İçi Mobilya & Mimari Dekor Kiti (Faz 3.5).

Tek kaynak sözleşmesi (src/domain/floorPlans.ts):
  - Ölçek: 1 Blender Unit = 1 metre
  - Eksen dönüşümü: Three.js (tx, ty, tz) -> Blender (tx, -tz, ty)
    glTF 2.0 `export_yup=True` ile dışa aktarıldığında Three.js iç mekânına birebir oturur.
  - Nesne adları: ASSET_<kind> (örn. ASSET_l_sofa, ASSET_tv_unit, ASSET_art_living, ASSET_curtain)
  - Materyal adları:
      MatInt_Marble, MatInt_Rug, MatInt_ArtLiving, MatInt_ArtBedroom
      (Three.js tarafında Google Flow AI dokuları bağlanır)
      MatInt_LampGlow, MatInt_LedWarm, MatInt_MirrorGlow
      (24 saatlik NOAA güneş döngüsüyle akşam otomatik parlar)
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def t2b(tx: float, ty: float, tz: float) -> Vector:
    """Three.js (X, Y-up, Z) -> Blender (X, -Z, Y)."""
    return Vector((tx, -tz, ty))


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def make_mat(
    name: str,
    color: Tuple[float, float, float, float],
    roughness: float = 0.65,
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
    bsdf.inputs["Base Color"].default_value = color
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
        "boucle": make_mat("MatInt_Boucle", (0.86, 0.82, 0.76, 1.0), roughness=0.92),
        "boucle_alt": make_mat("MatInt_BoucleAlt", (0.80, 0.75, 0.68, 1.0), roughness=0.93),
        "linen": make_mat("MatInt_Linen", (0.94, 0.92, 0.88, 1.0), roughness=0.91),
        "white_fabric": make_mat("MatInt_WhiteFabric", (0.98, 0.98, 0.97, 1.0), roughness=0.88),
        "terracotta": make_mat("MatInt_Terracotta", (0.64, 0.34, 0.24, 1.0), roughness=0.88),
        "olive": make_mat("MatInt_Olive", (0.31, 0.42, 0.31, 1.0), roughness=0.88),
        "taupe": make_mat("MatInt_Taupe", (0.56, 0.47, 0.38, 1.0), roughness=0.88),
        "walnut": make_mat("MatInt_Walnut", (0.32, 0.20, 0.12, 1.0), roughness=0.56),
        "walnut_light": make_mat("MatInt_WalnutLight", (0.46, 0.30, 0.18, 1.0), roughness=0.58),
        "oak": make_mat("MatInt_Oak", (0.62, 0.46, 0.29, 1.0), roughness=0.54),
        "teak": make_mat("MatInt_Teak", (0.42, 0.26, 0.14, 1.0), roughness=0.62),
        "travertine": make_mat("MatInt_Travertine", (0.88, 0.84, 0.77, 1.0), roughness=0.48),
        "travertine_dark": make_mat("MatInt_TravertineDark", (0.76, 0.71, 0.63, 1.0), roughness=0.62),
        "marble": make_mat("MatInt_Marble", (0.96, 0.95, 0.93, 1.0), roughness=0.22, metallic=0.03),
        "cream_lacquer": make_mat("MatInt_CreamLacquer", (0.89, 0.86, 0.81, 1.0), roughness=0.45),
        "anthracite": make_mat("MatInt_Anthracite", (0.14, 0.15, 0.18, 1.0), roughness=0.48),
        "charcoal": make_mat("MatInt_Charcoal", (0.10, 0.11, 0.13, 1.0), roughness=0.38, metallic=0.35),
        "brass": make_mat("MatInt_Brass", (0.78, 0.62, 0.34, 1.0), roughness=0.28, metallic=0.88),
        "chrome": make_mat("MatInt_Chrome", (0.76, 0.79, 0.82, 1.0), roughness=0.20, metallic=0.90),
        "screen": make_mat("MatInt_Screen", (0.04, 0.05, 0.06, 1.0), roughness=0.10, metallic=0.50),
        "mirror": make_mat("MatInt_Mirror", (0.82, 0.88, 0.93, 1.0), roughness=0.04, metallic=0.92),
        "ceramic_white": make_mat("MatInt_CeramicWhite", (0.95, 0.94, 0.91, 1.0), roughness=0.22),
        "ceramic_sand": make_mat("MatInt_CeramicSand", (0.78, 0.72, 0.64, 1.0), roughness=0.58),
        "foliage_dark": make_mat("MatInt_FoliageDark", (0.24, 0.38, 0.22, 1.0), roughness=0.82),
        "foliage_light": make_mat("MatInt_FoliageLight", (0.33, 0.48, 0.28, 1.0), roughness=0.82),
        "glass": make_mat("MatInt_Glass", (0.76, 0.88, 0.94, 1.0), roughness=0.05, alpha=0.28),
        "sheer": make_mat("MatInt_SheerCurtain", (0.96, 0.94, 0.90, 1.0), roughness=0.92, alpha=0.72),
        "rug": make_mat("MatInt_Rug", (0.92, 0.90, 0.86, 1.0), roughness=0.96),
        "art_living": make_mat("MatInt_ArtLiving", (0.90, 0.85, 0.78, 1.0), roughness=0.72),
        "art_bedroom": make_mat("MatInt_ArtBedroom", (0.88, 0.90, 0.86, 1.0), roughness=0.72),
        "lamp_glow": make_mat(
            "MatInt_LampGlow",
            (1.0, 0.95, 0.84, 1.0),
            roughness=0.55,
            emission=(1.0, 0.74, 0.38),
            emission_strength=0.45,
        ),
        "led_warm": make_mat(
            "MatInt_LedWarm",
            (1.0, 0.94, 0.82, 1.0),
            roughness=0.35,
            emission=(1.0, 0.72, 0.34),
            emission_strength=0.8,
        ),
        "mirror_glow": make_mat(
            "MatInt_MirrorGlow",
            (1.0, 0.95, 0.86, 1.0),
            roughness=0.4,
            emission=(1.0, 0.78, 0.44),
            emission_strength=0.6,
        ),
    }


class AssetBuilder:
    """Bmesh tabanlı pahlı (beveled) mimari mobilya kurucusu."""

    def __init__(self, name: str, mats: Dict[str, bpy.types.Material]) -> None:
        self.name = name
        self.mats = mats
        self.bm = bmesh.new()
        self.mat_list: List[bpy.types.Material] = []
        self.mat_idx: Dict[str, int] = {}

    def _slot(self, mat_key: str) -> int:
        if mat_key not in self.mat_idx:
            self.mat_idx[mat_key] = len(self.mat_list)
            self.mat_list.append(self.mats[mat_key])
        return self.mat_idx[mat_key]

    def _apply_xform(
        self,
        verts: List[bmesh.types.BMVert],
        pos: Tuple[float, float, float],
        rot_three: Tuple[float, float, float] = (0.0, 0.0, 0.0),
    ) -> None:
        # Three.js Euler (rx, ry, rz) -> Blender ekseninde eşdeğer dönüş
        rx, ry, rz = rot_three
        if rx or ry or rz:
            m_rot = (
                Matrix.Rotation(ry, 4, "Z")
                @ Matrix.Rotation(rx, 4, "X")
                @ Matrix.Rotation(-rz, 4, "Y")
            )
            bmesh.ops.transform(self.bm, matrix=m_rot, verts=verts)
        b_pos = t2b(*pos)
        bmesh.ops.translate(self.bm, vec=b_pos, verts=verts)

    def box(
        self,
        pos: Tuple[float, float, float],
        size: Tuple[float, float, float],
        mat_key: str,
        bevel: float = 0.0,
        segments: int = 2,
        rot: Tuple[float, float, float] = (0.0, 0.0, 0.0),
        smooth: bool = False,
    ) -> None:
        sx, sy, sz = size
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res["verts"]
        # Three.js (sx, sy, sz) -> Blender (sx, sz, sy)
        bmesh.ops.scale(self.bm, vec=(sx, sz, sy), verts=verts)
        vset = set(verts)
        edges = [e for e in self.bm.edges if e.verts[0] in vset and e.verts[1] in vset]
        if bevel > 0.0:
            bev = bmesh.ops.bevel(
                self.bm,
                geom=edges,
                offset=min(bevel, min(sx, sy, sz) * 0.42),
                segments=segments,
                affect="EDGES",
                clamp_overlap=True,
            )
            all_v = [v for v in (vset | set(bev["verts"])) if v.is_valid]
        else:
            all_v = verts
        all_vset = set(all_v)
        slot = self._slot(mat_key)
        for f in self.bm.faces:
            if all(v in all_vset for v in f.verts):
                f.material_index = slot
                f.smooth = smooth or bevel > 0.018
        self._apply_xform(all_v, pos, rot)

    def cylinder(
        self,
        pos: Tuple[float, float, float],
        r_bottom: float,
        r_top: float,
        height: float,
        mat_key: str,
        segs: int = 16,
        rot: Tuple[float, float, float] = (0.0, 0.0, 0.0),
        smooth: bool = True,
    ) -> None:
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=r_bottom,
            radius2=r_top,
            depth=height,
        )
        verts = res["verts"]
        vset = set(verts)
        slot = self._slot(mat_key)
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = slot
                # Yan yüzeyler yumuşak, alt/üst kapaklar düz
                f.smooth = smooth and abs(f.normal.z) < 0.85
        self._apply_xform(verts, pos, rot)

    def sphere(
        self,
        pos: Tuple[float, float, float],
        radius: Tuple[float, float, float],
        mat_key: str,
        subdiv: int = 2,
        smooth: bool = True,
    ) -> None:
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=subdiv, radius=1.0)
        verts = res["verts"]
        rx, ry, rz = radius
        bmesh.ops.scale(self.bm, vec=(rx, rz, ry), verts=verts)
        vset = set(verts)
        slot = self._slot(mat_key)
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = slot
                f.smooth = smooth
        self._apply_xform(verts, pos)

    def curtain_panel(
        self,
        x_start: float,
        x_end: float,
        height: float,
        z_center: float,
        mat_key: str,
        waves: int = 7,
        amp: float = 0.055,
    ) -> None:
        """Gerçek sinüzoidal kıvrımlı tül perde kumaşı."""
        nx = waves * 4
        nz = 6
        grid: List[List[bmesh.types.BMVert]] = []
        for iz in range(nz + 1):
            ty = (iz / nz) * height
            # Üstte daha dar pile, altta hafif dökümlü kıvrım
            local_amp = amp * (0.7 + 0.45 * (1.0 - iz / nz))
            row: List[bmesh.types.BMVert] = []
            for ix in range(nx + 1):
                u = ix / nx
                tx = x_start + (x_end - x_start) * u
                tz = z_center + math.sin(u * waves * math.pi * 2.0) * local_amp
                row.append(self.bm.verts.new(t2b(tx, ty, tz)))
            grid.append(row)
        slot = self._slot(mat_key)
        for iz in range(nz):
            for ix in range(nx):
                f = self.bm.faces.new(
                    (grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix])
                )
                f.material_index = slot
                f.smooth = True

    def uv_quad_front(
        self,
        pos: Tuple[float, float, float],
        width: float,
        height: float,
        mat_key: str,
    ) -> None:
        """Tablo tuvali için [0..1] düzlemsel UV kaplı ön yüz (+Z yönüne bakar)."""
        cx, cy, cz = pos
        hw, hh = width * 0.5, height * 0.5
        v0 = self.bm.verts.new(t2b(cx - hw, cy - hh, cz))
        v1 = self.bm.verts.new(t2b(cx + hw, cy - hh, cz))
        v2 = self.bm.verts.new(t2b(cx + hw, cy + hh, cz))
        v3 = self.bm.verts.new(t2b(cx - hw, cy + hh, cz))
        f = self.bm.faces.new((v0, v1, v2, v3))
        f.material_index = self._slot(mat_key)
        f.smooth = False
        uv_layer = self.bm.loops.layers.uv.verify()
        uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv

    def _apply_missing_box_uvs(self, scale: float = 0.8) -> None:
        uv_layer = self.bm.loops.layers.uv.verify()
        for f in self.bm.faces:
            # Tablo tuvalleri gibi özel [0..1] UV atanmış yüzleri koru
            if any(loop[uv_layer].uv.length_squared > 1e-6 for loop in f.loops):
                continue
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    u, v = co.x * scale, co.y * scale
                elif ax >= ay:
                    u, v = co.y * scale, co.z * scale
                else:
                    u, v = co.x * scale, co.z * scale
                loop[uv_layer].uv = (u, v)

    def build_object(self, col: bpy.types.Collection) -> bpy.types.Object:
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self._apply_missing_box_uvs()
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in self.mat_list:
            mesh.materials.append(m)
        obj = bpy.data.objects.new(self.name, mesh)
        col.objects.link(obj)
        return obj


# ---------------------------------------------------------------------------
# 20 Heykelsi Mimari İç Mekân Varlığı
# ---------------------------------------------------------------------------
def build_rug(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_rug", mats)
    b.box((0, 0.012, 0), (3.35, 0.024, 2.45), "rug", bevel=0.008, segments=2)
    b.build_object(col)


def build_l_sofa(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_l_sofa", mats)
    # Ceviz baza + pirinç konik ayaklar
    b.box((0.0, 0.10, -0.02), (2.76, 0.08, 0.92), "walnut", bevel=0.012)
    b.box((-0.90, 0.10, 0.90), (0.94, 0.08, 0.98), "walnut", bevel=0.012)
    for lx, lz in [(-1.30, -0.40), (1.30, -0.40), (1.30, 0.38), (-1.30, 1.32), (-0.48, 1.32)]:
        b.cylinder((lx, 0.035, lz), 0.018, 0.026, 0.07, "brass", segs=10)
    # 3 ayrı yumuşak pahlı bukle oturma minderi + L uzanma minderi
    for mx in (-0.86, 0.0, 0.86):
        b.box((mx, 0.28, 0.02), (0.84, 0.28, 0.88), "boucle", bevel=0.055, segments=2, smooth=True)
    b.box((-0.90, 0.28, 0.94), (0.92, 0.28, 0.98), "boucle", bevel=0.055, segments=2, smooth=True)
    # Dış gövde sırt + yumuşak kolçaklar
    b.box((0.0, 0.50, -0.40), (2.82, 0.66, 0.20), "boucle_alt", bevel=0.04, segments=2, smooth=True)
    b.box((1.34, 0.44, 0.0), (0.20, 0.54, 0.98), "boucle_alt", bevel=0.045, segments=2, smooth=True)
    b.box((-1.34, 0.44, 0.46), (0.20, 0.54, 1.92), "boucle_alt", bevel=0.045, segments=2, smooth=True)
    # 3 dolgun sırt yastığı (hafif yatık)
    for bx in (-0.82, 0.0, 0.82):
        b.box((bx, 0.61, -0.22), (0.78, 0.42, 0.20), "boucle", bevel=0.065, segments=2, rot=(-0.16, 0, 0), smooth=True)
    # Dekoratif terakota & zeytin yeşili kırlentler + silindir yastık
    b.box((-1.02, 0.57, -0.06), (0.42, 0.36, 0.14), "terracotta", bevel=0.045, segments=2, rot=(-0.22, 0.32, 0.06), smooth=True)
    b.box((0.96, 0.57, -0.06), (0.42, 0.36, 0.14), "olive", bevel=0.045, segments=2, rot=(-0.20, -0.28, -0.05), smooth=True)
    b.cylinder((-0.92, 0.48, 0.58), 0.085, 0.085, 0.48, "taupe", segs=14, rot=(0.0, 0.0, math.pi * 0.5))
    # Chaise ucunda katlı yün battaniye
    b.box((-0.90, 0.43, 1.24), (0.76, 0.045, 0.38), "terracotta", bevel=0.015, segments=2, smooth=True)
    b.build_object(col)


def build_sofa(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_sofa", mats)
    b.box((0, 0.10, 0), (2.22, 0.08, 0.88), "walnut", bevel=0.012)
    for lx, lz in [(-1.02, -0.36), (1.02, -0.36), (-1.02, 0.36), (1.02, 0.36)]:
        b.cylinder((lx, 0.035, lz), 0.018, 0.025, 0.07, "brass", segs=10)
    for mx in (-0.52, 0.52):
        b.box((mx, 0.28, 0.02), (0.98, 0.28, 0.84), "boucle", bevel=0.055, segments=2, smooth=True)
    b.box((0, 0.50, -0.38), (2.26, 0.64, 0.18), "boucle_alt", bevel=0.04, segments=2, smooth=True)
    for sx in (-1.08, 1.08):
        b.box((sx, 0.44, 0), (0.18, 0.52, 0.92), "boucle_alt", bevel=0.04, segments=2, smooth=True)
    b.box((-0.72, 0.56, -0.10), (0.38, 0.34, 0.13), "terracotta", bevel=0.04, rot=(-0.2, 0.25, 0), smooth=True)
    b.box((0.72, 0.56, -0.10), (0.38, 0.34, 0.13), "olive", bevel=0.04, rot=(-0.2, -0.25, 0), smooth=True)
    b.build_object(col)


def build_coffee_table(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_coffee_table", mats)
    # Traverten pahlı ana tabla + 2 oluklu silindir ayak
    b.box((0.0, 0.36, 0.0), (1.22, 0.065, 0.76), "travertine", bevel=0.022, segments=2, smooth=True)
    for px in (-0.36, 0.36):
        b.cylinder((px, 0.165, 0.0), 0.15, 0.13, 0.33, "travertine_dark", segs=16)
    # Yan alçak ceviz sehpa katmanı (iç içe modern ikili sehpa)
    b.cylinder((0.58, 0.26, 0.34), 0.28, 0.28, 0.04, "walnut", segs=18)
    b.cylinder((0.58, 0.125, 0.34), 0.07, 0.05, 0.24, "charcoal", segs=12)
    # Üst üste iki mimarlık kitabı
    b.box((-0.26, 0.41, 0.06), (0.30, 0.032, 0.23), "charcoal", bevel=0.004)
    b.box((-0.25, 0.44, 0.05), (0.26, 0.026, 0.20), "linen", bevel=0.004, rot=(0, 0.12, 0))
    # Heykelsi seramik vazo + kuru dekoratif dallar
    b.cylinder((0.24, 0.47, -0.06), 0.075, 0.045, 0.16, "ceramic_sand", segs=14)
    b.sphere((0.24, 0.45, -0.06), (0.095, 0.075, 0.095), "ceramic_sand", subdiv=2)
    b.cylinder((0.24, 0.62, -0.06), 0.006, 0.004, 0.24, "walnut_light", segs=6, rot=(0.14, 0, 0.12))
    b.cylinder((0.26, 0.61, -0.04), 0.006, 0.004, 0.21, "walnut_light", segs=6, rot=(-0.12, 0, -0.18))
    b.build_object(col)


def build_tv_unit(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_tv_unit", mats)
    # Arka koyu akustik keçe fon + 18 dikey oluklu ceviz çıta (fluted slat wall!)
    b.box((0.0, 1.32, -0.21), (2.56, 2.02, 0.025), "anthracite")
    for i in range(18):
        sx = -1.21 + i * (2.42 / 17.0)
        b.box((sx, 1.32, -0.182), (0.065, 1.98, 0.032), "walnut_light", bevel=0.005, segments=1)
    # Yanlarda gizli sıcak ortam LED şeritleri
    b.box((-1.29, 1.32, -0.20), (0.018, 1.92, 0.018), "led_warm")
    b.box((1.29, 1.32, -0.20), (0.018, 1.92, 0.018), "led_warm")
    # Yüzer ceviz TV konsolu + Calacatta mermer üst tabla + gölge derzleri
    b.box((0.0, 0.30, 0.02), (2.48, 0.34, 0.44), "walnut", bevel=0.012, segments=2)
    b.box((0.0, 0.485, 0.025), (2.52, 0.035, 0.46), "marble", bevel=0.008, segments=2)
    for dx in (-0.62, 0.0, 0.62):
        b.box((dx, 0.30, 0.245), (0.014, 0.30, 0.012), "charcoal")
    # 65" ultra ince çerçeveli OLED TV
    b.box((0.0, 1.32, -0.13), (1.62, 0.92, 0.032), "charcoal", bevel=0.006, segments=1)
    b.box((0.0, 1.32, -0.112), (1.56, 0.87, 0.01), "screen")
    # Konsol üstü dekoratif pirinç küre & seramik kase
    b.sphere((-0.92, 0.56, 0.06), (0.065, 0.065, 0.065), "brass", subdiv=2)
    b.cylinder((0.88, 0.55, 0.04), 0.11, 0.08, 0.09, "ceramic_white", segs=14)
    b.build_object(col)


def build_dining_set(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_dining_set", mats)
    # Pahlı ceviz yemek masası tablası + mimari A-ayaklar
    b.box((0.0, 0.75, 0.0), (1.82, 0.055, 0.94), "walnut_light", bevel=0.016, segments=2, smooth=True)
    for lx in (-0.64, 0.64):
        b.box((lx, 0.37, -0.32), (0.065, 0.74, 0.065), "charcoal", bevel=0.006, rot=(0.12, 0, 0))
        b.box((lx, 0.37, 0.32), (0.065, 0.74, 0.065), "charcoal", bevel=0.006, rot=(-0.12, 0, 0))
        b.box((lx, 0.68, 0.0), (0.055, 0.05, 0.64), "charcoal")
    b.box((0.0, 0.24, 0.0), (1.26, 0.045, 0.05), "charcoal")
    # Masa ortası seramik kase
    b.cylinder((0.0, 0.82, 0.0), 0.12, 0.16, 0.08, "ceramic_sand", segs=16)

    # 4 kavisli modern yemek sandalyesi (konik ahşap ayaklı)
    for cx, cz, rot_y in [
        (-0.46, -0.60, 0.0),
        (0.46, -0.60, 0.0),
        (-0.46, 0.60, math.pi),
        (0.46, 0.60, math.pi),
    ]:
        sin_y, cos_y = math.sin(rot_y), math.cos(rot_y)
        def lp(lx: float, ly: float, lz: float) -> Tuple[float, float, float]:
            return (cx + lx * cos_y + lz * sin_y, ly, cz - lx * sin_y + lz * cos_y)

        b.box(lp(0, 0.45, 0), (0.48, 0.065, 0.45), "boucle", bevel=0.022, segments=2, rot=(0, rot_y, 0), smooth=True)
        b.box(lp(0, 0.70, -0.20), (0.48, 0.34, 0.065), "boucle_alt", bevel=0.024, segments=2, rot=(-0.12, rot_y, 0), smooth=True)
        for lx, lz in [(-0.19, -0.18), (0.19, -0.18), (-0.19, 0.18), (0.19, 0.18)]:
            b.cylinder(lp(lx, 0.22, lz), 0.015, 0.022, 0.44, "walnut", segs=8)

    # Masa üzerinde asılı fırçalanmış pirinç lineer avize (y = 2.18 m)
    b.box((0.0, 2.18, 0.0), (1.28, 0.045, 0.065), "brass", bevel=0.012, segments=2)
    b.box((0.0, 2.155, 0.0), (1.22, 0.022, 0.045), "lamp_glow")
    for rx in (-0.48, 0.48):
        b.cylinder((rx, 2.50, 0.0), 0.008, 0.008, 0.64, "brass", segs=8)
    b.build_object(col)


def build_kitchen_counter(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_kitchen_counter", mats)
    # Alt mat antrasit dolaplar + çekilmiş süpürgelik (toe-kick)
    b.box((-0.26, 0.06, -0.05), (2.78, 0.12, 0.52), "charcoal")
    b.box((-0.26, 0.50, 0.0), (2.82, 0.76, 0.64), "anthracite", bevel=0.008, segments=1)
    # Sağ uçta tam boy ankastre fırın & buzdolabı kulesi
    b.box((1.48, 1.18, 0.0), (0.64, 2.36, 0.65), "anthracite", bevel=0.008, segments=1)
    b.box((1.48, 1.18, 0.335), (0.56, 0.56, 0.025), "screen", bevel=0.006, segments=1)
    b.box((1.48, 1.42, 0.355), (0.44, 0.022, 0.025), "brass")
    # Calacatta Gold mermer tezgah + tam boy mermer tezgah arası (backsplash)
    b.box((-0.26, 0.90, 0.01), (2.86, 0.045, 0.67), "marble", bevel=0.008, segments=2)
    b.box((-0.26, 1.28, -0.305), (2.84, 0.72, 0.025), "marble")
    # İndüksiyon ocak
    b.box((-0.92, 0.93, 0.02), (0.68, 0.014, 0.48), "screen", bevel=0.004)
    # Gömme paslanmaz eviye + fırçalanmış pirinç kuğu boynu batarya
    b.box((0.44, 0.926, 0.02), (0.62, 0.014, 0.44), "chrome")
    b.cylinder((0.44, 1.07, -0.21), 0.016, 0.014, 0.28, "brass", segs=10)
    b.box((0.44, 1.20, -0.14), (0.022, 0.022, 0.16), "brass", bevel=0.006)
    b.cylinder((0.44, 1.16, -0.07), 0.011, 0.011, 0.07, "brass", segs=8)
    # Üst sıcak ceviz dolaplar + gizli tezgah altı LED
    b.box((-0.26, 2.02, -0.13), (2.82, 0.78, 0.38), "walnut_light", bevel=0.008, segments=1)
    b.box((-0.26, 1.62, -0.04), (2.68, 0.018, 0.045), "led_warm")
    b.build_object(col)


def build_kitchen_island(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_kitchen_island", mats)
    # Şelale (waterfall) Calacatta mermer ada + oluklu ceviz ön yüzey
    b.box((0.0, 0.45, 0.0), (2.06, 0.88, 0.84), "anthracite", bevel=0.008)
    b.box((0.0, 0.915, 0.0), (2.18, 0.05, 0.94), "marble", bevel=0.01, segments=2)
    b.box((-1.065, 0.46, 0.0), (0.05, 0.92, 0.94), "marble", bevel=0.008, segments=2)
    b.box((1.065, 0.46, 0.0), (0.05, 0.92, 0.94), "marble", bevel=0.008, segments=2)
    # 2 modern kavisli bar taburesi + pirinç ayak desteği
    for bx in (-0.54, 0.54):
        b.box((bx, 0.65, 0.60), (0.40, 0.06, 0.38), "boucle", bevel=0.024, segments=2, smooth=True)
        b.box((bx, 0.82, 0.77), (0.40, 0.24, 0.055), "boucle_alt", bevel=0.022, segments=2, rot=(0.14, 0, 0), smooth=True)
        for lx, lz in [(-0.15, -0.14), (0.15, -0.14), (-0.15, 0.14), (0.15, 0.14)]:
            b.cylinder((bx + lx, 0.32, 0.60 + lz), 0.012, 0.014, 0.64, "charcoal", segs=8)
        b.box((bx, 0.22, 0.47), (0.30, 0.018, 0.018), "brass")
    b.cylinder((0.28, 0.98, -0.05), 0.14, 0.18, 0.09, "ceramic_white", segs=16)
    b.build_object(col)


def build_double_bed(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_double_bed", mats)
    # Döşemeli baza + dikey kanallı (channel-tufted) lüks otel yatak başlığı
    b.box((0.0, 0.19, 0.02), (2.02, 0.30, 2.18), "boucle_alt", bevel=0.03, segments=2, smooth=True)
    b.box((0.0, 0.74, -1.07), (2.48, 1.12, 0.08), "walnut", bevel=0.012)
    for i in range(7):
        px = -0.99 + i * 0.33
        b.box((px, 0.74, -1.00), (0.30, 1.02, 0.09), "boucle", bevel=0.032, segments=2, smooth=True)
    # Yatak + yumuşak pahlı keten yorgan + katlı üst kıvrım + terakota yatak örtüsü
    b.box((0.0, 0.41, 0.0), (1.88, 0.20, 2.02), "white_fabric", bevel=0.04, segments=2, smooth=True)
    b.box((0.0, 0.48, 0.20), (1.92, 0.16, 1.62), "linen", bevel=0.045, segments=2, smooth=True)
    b.box((0.0, 0.55, 0.72), (1.94, 0.08, 0.54), "terracotta", bevel=0.028, segments=2, smooth=True)
    # 4 dolgun yastık (2 arka + 2 ön)
    for px in (-0.46, 0.46):
        b.box((px, 0.62, -0.78), (0.72, 0.18, 0.42), "white_fabric", bevel=0.055, segments=2, rot=(0.30, 0, 0), smooth=True)
        b.box((px, 0.58, -0.58), (0.58, 0.14, 0.32), "taupe", bevel=0.045, segments=2, rot=(0.24, 0, 0), smooth=True)
    # 2 yüzer ceviz komodin + pirinç tabanlı sıcak başucu abajuru
    for nx in (-1.36, 1.36):
        b.box((nx, 0.30, -0.80), (0.50, 0.28, 0.42), "walnut", bevel=0.014, segments=2)
        b.box((nx, 0.45, -0.80), (0.52, 0.025, 0.44), "marble", bevel=0.006)
        b.cylinder((nx, 0.50, -0.82), 0.065, 0.05, 0.09, "brass", segs=12)
        b.cylinder((nx, 0.66, -0.82), 0.125, 0.095, 0.22, "lamp_glow", segs=14)
    b.build_object(col)


def build_single_bed(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_single_bed", mats)
    b.box((0.0, 0.19, 0.0), (1.18, 0.30, 2.06), "oak", bevel=0.02, segments=2)
    b.box((0.0, 0.68, -1.00), (1.24, 0.96, 0.09), "walnut_light", bevel=0.018, segments=2)
    b.box((0.0, 0.43, 0.12), (1.10, 0.19, 1.72), "linen", bevel=0.045, segments=2, smooth=True)
    b.box((0.0, 0.52, 0.68), (1.12, 0.07, 0.46), "olive", bevel=0.02, segments=2, smooth=True)
    b.box((0.0, 0.57, -0.74), (0.68, 0.16, 0.38), "white_fabric", bevel=0.05, segments=2, rot=(0.24, 0, 0), smooth=True)
    b.box((-0.82, 0.30, -0.78), (0.42, 0.32, 0.38), "walnut", bevel=0.012)
    b.cylinder((-0.82, 0.58, -0.78), 0.10, 0.08, 0.20, "lamp_glow", segs=12)
    b.build_object(col)


def build_wardrobe(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_wardrobe", mats)
    # Özel yapım tavan boyu gardırop (krem lake + orta ceviz çıta vurgusu + pirinç kulplar)
    b.box((0.0, 1.24, 0.0), (2.16, 2.48, 0.62), "cream_lacquer", bevel=0.008, segments=1)
    b.box((0.0, 1.24, 0.312), (0.52, 2.38, 0.02), "walnut_light", bevel=0.004)
    for dx in (-1.04, -0.52, 0.0, 0.52, 1.04):
        b.box((dx, 1.24, 0.316), (0.012, 2.38, 0.014), "charcoal")
    for hx in (-0.56, -0.48, 0.48, 0.56):
        b.box((hx, 1.18, 0.328), (0.014, 0.58, 0.022), "brass", bevel=0.003)
    b.build_object(col)


def build_desk_set(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_desk_set", mats)
    b.box((0.0, 0.74, 0.0), (1.46, 0.048, 0.70), "walnut_light", bevel=0.014, segments=2)
    for lx in (-0.64, 0.64):
        b.box((lx, 0.37, 0.0), (0.048, 0.74, 0.62), "charcoal", bevel=0.006)
    # Geniş ekran monitör + alüminyum ayak
    b.box((0.0, 1.04, -0.18), (0.72, 0.36, 0.026), "charcoal", bevel=0.006)
    b.box((0.0, 1.04, -0.165), (0.68, 0.33, 0.008), "screen")
    b.box((0.0, 0.84, -0.20), (0.055, 0.16, 0.03), "chrome")
    b.box((0.0, 0.77, -0.18), (0.24, 0.012, 0.16), "chrome")
    # Masa lambası
    b.cylinder((0.52, 0.78, -0.18), 0.07, 0.06, 0.03, "brass", segs=12)
    b.cylinder((0.52, 0.96, -0.18), 0.012, 0.012, 0.34, "brass", segs=8)
    b.cylinder((0.46, 1.10, -0.14), 0.08, 0.05, 0.08, "lamp_glow", segs=12, rot=(0.2, 0, 0.3))
    # Ergonomik çalışma koltuğu
    b.box((0.0, 0.45, 0.52), (0.48, 0.075, 0.46), "anthracite", bevel=0.026, segments=2, smooth=True)
    b.box((0.0, 0.76, 0.73), (0.46, 0.52, 0.07), "anthracite", bevel=0.026, segments=2, rot=(0.1, 0, 0), smooth=True)
    b.cylinder((0.0, 0.24, 0.52), 0.028, 0.028, 0.38, "chrome", segs=10)
    b.cylinder((0.0, 0.04, 0.52), 0.28, 0.06, 0.05, "charcoal", segs=10)
    b.build_object(col)


def build_vanity(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_vanity", mats)
    # Yüzer oluklu ceviz banyo dolabı + Calacatta mermer + oval çanak lavabo + kemerli ışıklı ayna
    b.box((0.0, 0.66, 0.0), (1.28, 0.46, 0.50), "walnut", bevel=0.012, segments=2)
    b.box((0.0, 0.91, 0.0), (1.32, 0.045, 0.53), "marble", bevel=0.008, segments=2)
    b.cylinder((0.0, 0.99, 0.02), 0.19, 0.23, 0.13, "ceramic_white", segs=18)
    b.cylinder((0.0, 1.12, -0.20), 0.014, 0.014, 0.16, "brass", segs=10)
    b.box((0.0, 1.16, -0.13), (0.022, 0.022, 0.14), "brass")
    # Kemerli arkadan LED aydınlatmalı banyo aynası
    b.box((0.0, 1.62, -0.22), (0.94, 0.88, 0.028), "mirror", bevel=0.02, segments=2)
    b.box((0.0, 1.62, -0.245), (1.02, 0.96, 0.018), "mirror_glow", bevel=0.02, segments=2)
    b.build_object(col)


def build_shower(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_shower", mats)
    b.box((0.0, 0.04, 0.0), (1.16, 0.08, 1.16), "travertine", bevel=0.01)
    b.box((-0.56, 1.10, 0.0), (0.024, 2.12, 1.14), "glass")
    b.box((-0.56, 2.16, 0.0), (0.032, 0.03, 1.16), "brass")
    b.box((-0.56, 1.10, -0.57), (0.032, 2.12, 0.03), "brass")
    # Yağmur duş başlığı & pirinç armatür
    b.cylinder((0.0, 2.18, -0.26), 0.012, 0.012, 0.42, "brass", segs=8, rot=(math.pi * 0.5, 0, 0))
    b.cylinder((0.0, 2.14, -0.04), 0.14, 0.14, 0.02, "brass", segs=16)
    b.cylinder((0.0, 1.15, -0.48), 0.055, 0.055, 0.04, "brass", segs=12, rot=(math.pi * 0.5, 0, 0))
    b.build_object(col)


def build_floor_lamp(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_floor_lamp", mats)
    b.cylinder((0.0, 0.045, 0.0), 0.19, 0.18, 0.09, "travertine_dark", segs=16)
    b.cylinder((0.0, 0.94, 0.0), 0.016, 0.014, 1.72, "brass", segs=10)
    b.cylinder((0.0, 1.80, 0.0), 0.24, 0.18, 0.30, "lamp_glow", segs=18)
    b.cylinder((0.0, 1.95, 0.0), 0.185, 0.185, 0.014, "brass", segs=16)
    b.build_object(col)


def build_plant(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_plant", mats)
    # Traverten saksı + organik zeytin/ficus gövdesi ve katmanlı yaprak tacı
    b.cylinder((0.0, 0.24, 0.0), 0.16, 0.23, 0.48, "travertine", segs=16)
    b.cylinder((0.0, 0.47, 0.0), 0.20, 0.20, 0.02, "walnut", segs=14)
    b.cylinder((0.0, 0.72, 0.0), 0.032, 0.022, 0.56, "walnut", segs=8, rot=(0.06, 0, 0.08))
    b.cylinder((0.10, 0.96, -0.05), 0.018, 0.012, 0.38, "walnut", segs=6, rot=(-0.22, 0, -0.35))
    b.cylinder((-0.09, 0.92, 0.06), 0.016, 0.010, 0.32, "walnut", segs=6, rot=(0.24, 0, 0.32))
    # Katmanlı yaprak kümeleri
    for pos, rad, mk in [
        ((0.0, 1.12, 0.0), (0.34, 0.28, 0.32), "foliage_dark"),
        ((0.22, 1.24, -0.10), (0.24, 0.22, 0.24), "foliage_light"),
        ((-0.20, 1.06, 0.12), (0.23, 0.20, 0.22), "foliage_light"),
        ((0.06, 1.38, 0.04), (0.21, 0.18, 0.20), "foliage_dark"),
        ((-0.08, 1.26, -0.14), (0.18, 0.16, 0.18), "foliage_dark"),
    ]:
        b.sphere(pos, rad, mk, subdiv=1, smooth=False)
    b.build_object(col)


def build_balcony_lounge(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_balcony_lounge", mats)
    for cx, yaw in [(-1.12, 0.32), (1.12, -0.32)]:
        sin_y, cos_y = math.sin(yaw), math.cos(yaw)
        def lp(lx: float, ly: float, lz: float) -> Tuple[float, float, float]:
            return (cx + lx * cos_y + lz * sin_y, ly, -lx * sin_y + lz * cos_y)

        # Teak ahşap kasa + yumuşak pahlı dış mekan minderleri
        b.box(lp(0, 0.14, 0), (0.80, 0.08, 0.78), "teak", bevel=0.012, rot=(0, yaw, 0))
        b.box(lp(0, 0.29, 0.02), (0.74, 0.20, 0.72), "boucle", bevel=0.045, segments=2, rot=(0, yaw, 0), smooth=True)
        b.box(lp(0, 0.56, -0.32), (0.78, 0.42, 0.10), "teak", bevel=0.015, rot=(-0.14, yaw, 0))
        b.box(lp(0, 0.56, -0.22), (0.68, 0.34, 0.14), "boucle_alt", bevel=0.04, segments=2, rot=(-0.16, yaw, 0), smooth=True)
        for sx in (-0.37, 0.37):
            b.box(lp(sx, 0.36, 0), (0.06, 0.44, 0.74), "teak", bevel=0.01, rot=(0, yaw, 0))
    # Yuvarlak teak orta sehpa + sıcak balkon feneri
    b.cylinder((0.0, 0.36, 0.05), 0.38, 0.36, 0.05, "teak", segs=18)
    b.cylinder((0.0, 0.18, 0.05), 0.09, 0.14, 0.34, "charcoal", segs=12)
    b.cylinder((0.0, 0.49, 0.05), 0.075, 0.075, 0.20, "lamp_glow", segs=12)
    b.cylinder((0.0, 0.59, 0.05), 0.082, 0.082, 0.018, "brass", segs=12)
    b.build_object(col)


def build_curtain(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_curtain", mats)
    # Tavan rayı + sağ/sol kıvrımlı keten tül paneller (toplam 3.8m panoramik açıklık)
    b.box((0.0, 2.81, 0.0), (4.10, 0.035, 0.055), "charcoal")
    b.curtain_panel(-2.05, -1.18, 2.78, 0.0, "sheer", waves=6, amp=0.055)
    b.curtain_panel(1.18, 2.05, 2.78, 0.0, "sheer", waves=6, amp=0.055)
    b.build_object(col)


def build_wall_art(name: str, mat_key: str, mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder(name, mats)
    # Ceviz galeri çerçeve (1.64m × 0.94m) + derin gölge paspartu + Google Flow tuval
    w, h = 1.64, 0.94
    t = 0.042
    b.box((0.0, 0.0, -0.012), (w + 0.06, h + 0.06, 0.025), "walnut", bevel=0.005)
    b.box((0.0, h * 0.5 + 0.018, 0.012), (w + 0.06, 0.032, t), "walnut", bevel=0.004)
    b.box((0.0, -h * 0.5 - 0.018, 0.012), (w + 0.06, 0.032, t), "walnut", bevel=0.004)
    b.box((-w * 0.5 - 0.018, 0.0, 0.012), (0.032, h + 0.06, t), "walnut", bevel=0.004)
    b.box((w * 0.5 + 0.018, 0.0, 0.012), (0.032, h + 0.06, t), "walnut", bevel=0.004)
    b.uv_quad_front((0.0, 0.0, 0.008), w - 0.02, h - 0.02, mat_key)
    b.build_object(col)


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Vadi Rezidans Blender 5.3 Interior Asset Kit")
    parser.add_argument("--glb", default="public/models/interior-kit.glb")
    parser.add_argument("--blend", default="blender/vadi_interior_kit.blend")
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    reset_scene()
    col = bpy.data.collections.new("InteriorKit")
    bpy.context.scene.collection.children.link(col)
    mats = build_materials()

    build_rug(mats, col)
    build_l_sofa(mats, col)
    build_sofa(mats, col)
    build_coffee_table(mats, col)
    build_tv_unit(mats, col)
    build_dining_set(mats, col)
    build_kitchen_counter(mats, col)
    build_kitchen_island(mats, col)
    build_double_bed(mats, col)
    build_single_bed(mats, col)
    build_wardrobe(mats, col)
    build_desk_set(mats, col)
    build_vanity(mats, col)
    build_shower(mats, col)
    build_floor_lamp(mats, col)
    build_plant(mats, col)
    build_balcony_lounge(mats, col)
    build_curtain(mats, col)
    build_wall_art("ASSET_art_living", "art_living", mats, col)
    build_wall_art("ASSET_art_bedroom", "art_bedroom", mats, col)

    glb_path = Path(args.glb).resolve()
    blend_path = Path(args.blend).resolve()
    glb_path.parent.mkdir(parents=True, exist_ok=True)
    blend_path.parent.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )

    total_tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
        for obj in col.objects
        if obj.type == "MESH"
    )
    size_kb = os.path.getsize(glb_path) / 1024.0
    print(f"[build_interiors] OK: {len(col.objects)} assets, {total_tris} tris, {size_kb:.1f} KB -> {glb_path}")


if __name__ == "__main__":
    main()
