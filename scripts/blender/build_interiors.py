"""
Vadi Rezidans — Blender 5.3 Ultra-Detaylı Daire İçi Mimari Mobilya & Dekor Kiti (Faz 3.8).

Tek kaynak sözleşmesi (src/domain/floorPlans.ts):
  - Ölçek: 1 Blender Unit = 1 metre
  - Eksen dönüşümü: Three.js (tx, ty, tz) -> Blender (tx, -tz, ty)
    glTF 2.0 `export_yup=True` ile dışa aktarıldığında Three.js iç mekânına birebir oturur.
  - 24 Heykelsi Varlık (`ASSET_*`):
    * Bio-etanol şömineli 18 çıtalı ceviz TV duvarı, pirinç lineer avizeli + servisli yemek takımı,
      espresso makineli & Calacatta mermer mutfak, şelale ada, dikey kanallı otel yatağı,
      konyak deri berjer, LED ışıklı mimari kitaplık, gerçek yapraklı zeytin/ficus ağacı,
      çift katmanlı tül + fon perde, pirinç kollu açık iç kapılar, duvar aplikleri ve Google Flow tabloları.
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
        "boucle": make_mat("MatInt_Boucle", (0.94, 0.91, 0.87, 1.0), roughness=0.92),
        "boucle_alt": make_mat("MatInt_BoucleAlt", (0.87, 0.83, 0.78, 1.0), roughness=0.93),
        "linen": make_mat("MatInt_Linen", (0.94, 0.92, 0.88, 1.0), roughness=0.91),
        "white_fabric": make_mat("MatInt_WhiteFabric", (0.98, 0.98, 0.97, 1.0), roughness=0.88),
        "terracotta": make_mat("MatInt_Terracotta", (0.64, 0.34, 0.24, 1.0), roughness=0.86),
        "olive": make_mat("MatInt_Olive", (0.31, 0.42, 0.31, 1.0), roughness=0.86),
        "taupe": make_mat("MatInt_Taupe", (0.56, 0.48, 0.40, 1.0), roughness=0.88),
        "cognac_leather": make_mat("MatInt_CognacLeather", (0.48, 0.23, 0.11, 1.0), roughness=0.40),
        "walnut": make_mat("MatInt_Walnut", (0.52, 0.36, 0.24, 1.0), roughness=0.52),
        "walnut_light": make_mat("MatInt_WalnutLight", (0.68, 0.50, 0.34, 1.0), roughness=0.54),
        "oak": make_mat("MatInt_Oak", (0.76, 0.60, 0.42, 1.0), roughness=0.50),
        "teak": make_mat("MatInt_Teak", (0.58, 0.40, 0.25, 1.0), roughness=0.58),
        "travertine": make_mat("MatInt_Travertine", (0.88, 0.84, 0.77, 1.0), roughness=0.46),
        "travertine_dark": make_mat("MatInt_TravertineDark", (0.76, 0.71, 0.63, 1.0), roughness=0.60),
        "marble": make_mat("MatInt_Marble", (0.98, 0.97, 0.95, 1.0), roughness=0.20, metallic=0.03),
        "cream_lacquer": make_mat("MatInt_CreamLacquer", (0.90, 0.87, 0.82, 1.0), roughness=0.42),
        "anthracite": make_mat("MatInt_Anthracite", (0.14, 0.15, 0.18, 1.0), roughness=0.46),
        "charcoal": make_mat("MatInt_Charcoal", (0.09, 0.10, 0.12, 1.0), roughness=0.36, metallic=0.38),
        "brass": make_mat("MatInt_Brass", (0.80, 0.64, 0.35, 1.0), roughness=0.24, metallic=0.90),
        "chrome": make_mat("MatInt_Chrome", (0.78, 0.81, 0.84, 1.0), roughness=0.18, metallic=0.92),
        "screen": make_mat("MatInt_Screen", (0.03, 0.04, 0.05, 1.0), roughness=0.07, metallic=0.58),
        "mirror": make_mat("MatInt_Mirror", (0.82, 0.88, 0.93, 1.0), roughness=0.04, metallic=0.94),
        "ceramic_white": make_mat("MatInt_CeramicWhite", (0.95, 0.94, 0.91, 1.0), roughness=0.20),
        "ceramic_sand": make_mat("MatInt_CeramicSand", (0.78, 0.72, 0.64, 1.0), roughness=0.56),
        "book_navy": make_mat("MatInt_BookNavy", (0.16, 0.22, 0.32, 1.0), roughness=0.72),
        "book_ochre": make_mat("MatInt_BookOchre", (0.68, 0.46, 0.22, 1.0), roughness=0.72),
        "foliage_dark": make_mat("MatInt_FoliageDark", (0.19, 0.33, 0.18, 1.0), roughness=0.62),
        "foliage_light": make_mat("MatInt_FoliageLight", (0.29, 0.45, 0.24, 1.0), roughness=0.58),
        "soil": make_mat("MatInt_Soil", (0.18, 0.14, 0.11, 1.0), roughness=0.95),
        "glass": make_mat("MatInt_Glass", (0.76, 0.88, 0.94, 1.0), roughness=0.04, alpha=0.26),
        "sheer": make_mat("MatInt_SheerCurtain", (0.97, 0.95, 0.91, 1.0), roughness=0.90, alpha=0.62),
        "blackout_drape": make_mat("MatInt_BlackoutDrape", (0.64, 0.58, 0.50, 1.0), roughness=0.92),
        "rug": make_mat("MatInt_Rug", (0.96, 0.94, 0.91, 1.0), roughness=0.96),
        "art_living": make_mat("MatInt_ArtLiving", (0.94, 0.92, 0.88, 1.0), roughness=0.70),
        "art_bedroom": make_mat("MatInt_ArtBedroom", (0.94, 0.94, 0.92, 1.0), roughness=0.70),
        "lamp_glow": make_mat(
            "MatInt_LampGlow",
            (1.0, 0.95, 0.84, 1.0),
            roughness=0.50,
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
        "flame_glow": make_mat(
            "MatInt_FlameGlow",
            (1.0, 0.72, 0.28, 1.0),
            roughness=0.25,
            emission=(1.0, 0.52, 0.14),
            emission_strength=2.2,
        ),
        "tv_screen": make_mat(
            "MatInt_TvScreen",
            (0.95, 0.94, 0.92, 1.0),
            roughness=0.14,
            metallic=0.06,
            emission=(1.0, 0.97, 0.92),
            emission_strength=0.25,
        ),
    }


class AssetBuilder:
    """Bmesh tabanlı pahlı (beveled) ve botanik detaylı mimari mobilya kurucusu."""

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
        rx, ry, rz = rot_three
        if rx or ry or rz:
            m_rot = (
                Matrix.Rotation(ry, 4, "Z")
                @ Matrix.Rotation(rx, 4, "X")
                @ Matrix.Rotation(-rz, 4, "Y")
            )
            bmesh.ops.transform(self.bm, matrix=m_rot, verts=verts)
        bmesh.ops.translate(self.bm, vec=t2b(*pos), verts=verts)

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

    def leaf_blade(
        self,
        pos: Tuple[float, float, float],
        length: float,
        width: float,
        rot_three: Tuple[float, float, float],
        mat_key: str,
    ) -> None:
        """Hafif kavisli gerçek botanik yaprak bıçağı (düşük üçgenli, çok doğal görünüm)."""
        hw = width * 0.5
        # Kök -> orta geniş kavis -> sivri uç (6 köşe, 2 dörtgen)
        pts_three = [
            (0.0, 0.0, 0.0),
            (-hw, 0.018, length * 0.42),
            (0.0, 0.032, length * 0.46),
            (hw, 0.018, length * 0.42),
            (-hw * 0.55, 0.014, length * 0.78),
            (hw * 0.55, 0.014, length * 0.78),
            (0.0, -0.012, length),
        ]
        verts = [self.bm.verts.new(t2b(*p)) for p in pts_three]
        slot = self._slot(mat_key)
        faces_idx = [
            (0, 1, 2),
            (0, 2, 3),
            (1, 4, 2),
            (2, 5, 3),
            (4, 6, 5),
            (4, 5, 2),
        ]
        for tri in faces_idx:
            f = self.bm.faces.new(tuple(verts[i] for i in tri))
            f.material_index = slot
            f.smooth = True
        self._apply_xform(verts, pos, rot_three)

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
        """Gerçek sinüzoidal kıvrımlı perde kumaşı."""
        nx = waves * 4
        nz = 6
        grid: List[List[bmesh.types.BMVert]] = []
        for iz in range(nz + 1):
            ty = (iz / nz) * height
            local_amp = amp * (0.68 + 0.48 * (1.0 - iz / nz))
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
        for loop, uv in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
            loop[uv_layer].uv = uv

    def _apply_missing_box_uvs(self, scale: float = 0.85) -> None:
        uv_layer = self.bm.loops.layers.uv.verify()
        for f in self.bm.faces:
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
# 24 Ultra-Detaylı Mimari İç Mekân Varlığı
# ---------------------------------------------------------------------------
def build_rug(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_rug", mats)
    b.box((0, 0.012, 0), (3.40, 0.024, 2.50), "rug", bevel=0.009, segments=2)
    b.build_object(col)


def build_l_sofa(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_l_sofa", mats)
    b.box((0.0, 0.10, -0.02), (2.78, 0.08, 0.92), "walnut", bevel=0.012)
    b.box((-0.90, 0.10, 0.90), (0.94, 0.08, 0.98), "walnut", bevel=0.012)
    for lx, lz in [(-1.30, -0.40), (1.30, -0.40), (1.30, 0.38), (-1.30, 1.32), (-0.48, 1.32)]:
        b.cylinder((lx, 0.035, lz), 0.016, 0.025, 0.07, "brass", segs=10)
    for mx in (-0.86, 0.0, 0.86):
        b.box((mx, 0.28, 0.02), (0.84, 0.28, 0.88), "boucle", bevel=0.058, segments=2, smooth=True)
    b.box((-0.90, 0.28, 0.94), (0.92, 0.28, 0.98), "boucle", bevel=0.058, segments=2, smooth=True)
    b.box((0.0, 0.50, -0.40), (2.84, 0.66, 0.20), "boucle_alt", bevel=0.042, segments=2, smooth=True)
    b.box((1.35, 0.44, 0.0), (0.20, 0.54, 0.98), "boucle_alt", bevel=0.045, segments=2, smooth=True)
    b.box((-1.35, 0.44, 0.46), (0.20, 0.54, 1.92), "boucle_alt", bevel=0.045, segments=2, smooth=True)
    for bx in (-0.82, 0.0, 0.82):
        b.box((bx, 0.61, -0.22), (0.78, 0.42, 0.20), "boucle", bevel=0.068, segments=2, rot=(-0.16, 0, 0), smooth=True)
    b.box((-1.02, 0.57, -0.06), (0.42, 0.36, 0.14), "terracotta", bevel=0.048, segments=2, rot=(-0.22, 0.32, 0.06), smooth=True)
    b.box((0.96, 0.57, -0.06), (0.42, 0.36, 0.14), "olive", bevel=0.048, segments=2, rot=(-0.20, -0.28, -0.05), smooth=True)
    b.cylinder((-0.92, 0.48, 0.58), 0.085, 0.085, 0.48, "taupe", segs=14, rot=(0.0, 0.0, math.pi * 0.5))
    b.box((-0.90, 0.435, 1.24), (0.78, 0.048, 0.40), "terracotta", bevel=0.018, segments=2, smooth=True)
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
    b.box((0.0, 0.36, 0.0), (1.24, 0.065, 0.76), "travertine", bevel=0.024, segments=2, smooth=True)
    for px in (-0.36, 0.36):
        b.cylinder((px, 0.165, 0.0), 0.15, 0.13, 0.33, "travertine_dark", segs=16)
    b.cylinder((0.58, 0.26, 0.34), 0.28, 0.28, 0.04, "walnut", segs=18)
    b.cylinder((0.58, 0.125, 0.34), 0.07, 0.05, 0.24, "charcoal", segs=12)
    # Üst üste iki sanat monografisi
    b.box((-0.28, 0.41, 0.06), (0.31, 0.032, 0.23), "book_navy", bevel=0.004)
    b.box((-0.27, 0.44, 0.05), (0.26, 0.026, 0.20), "linen", bevel=0.004, rot=(0, 0.12, 0))
    # Ceviz servis tepsisi + 2 porselen kahve fincanı
    b.box((0.20, 0.405, 0.12), (0.36, 0.018, 0.26), "walnut", bevel=0.005)
    for fx, fz in [(0.12, 0.10), (0.28, 0.14)]:
        b.cylinder((fx, 0.45, fz), 0.034, 0.038, 0.065, "ceramic_white", segs=12)
    # Heykelsi seramik vazo + kuru dekoratif dallar
    b.cylinder((0.22, 0.48, -0.18), 0.072, 0.042, 0.16, "ceramic_sand", segs=14)
    b.sphere((0.22, 0.46, -0.18), (0.095, 0.075, 0.095), "ceramic_sand", subdiv=2)
    for dx, rx, rz, h in [(0.0, 0.14, 0.12, 0.25), (0.02, -0.12, -0.18, 0.22), (-0.01, 0.08, -0.14, 0.20)]:
        b.cylinder((0.22 + dx, 0.62, -0.18), 0.005, 0.003, h, "walnut_light", segs=6, rot=(rx, 0, rz))
    b.build_object(col)


def build_tv_unit(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_tv_unit", mats)
    # Arka koyu akustik keçe + 18 dikey oluklu ceviz çıta
    b.box((0.0, 1.38, -0.21), (2.60, 2.08, 0.025), "anthracite")
    for i in range(18):
        sx = -1.23 + i * (2.46 / 17.0)
        b.box((sx, 1.38, -0.182), (0.065, 2.04, 0.034), "walnut_light", bevel=0.005, segments=1)
    # Yanlarda gizli sıcak ortam LED şeritleri
    b.box((-1.31, 1.38, -0.20), (0.018, 1.98, 0.018), "led_warm")
    b.box((1.31, 1.38, -0.20), (0.018, 1.98, 0.018), "led_warm")
    # Yüzer ceviz konsol (sol ve sağ dolap kanatları + ORTADA GÖMME BİO-ETANOL ŞÖMİNE!)
    b.box((-0.86, 0.30, 0.02), (0.80, 0.34, 0.44), "walnut", bevel=0.012, segments=2)
    b.box((0.86, 0.30, 0.02), (0.80, 0.34, 0.44), "walnut", bevel=0.012, segments=2)
    # Ortada siyah çelik şömine haznesi + alt taban + cam rüzgar koruyucu + kor/alev şeridi!
    b.box((0.0, 0.16, 0.02), (0.94, 0.06, 0.44), "charcoal", bevel=0.006)
    b.box((0.0, 0.31, -0.17), (0.94, 0.32, 0.04), "charcoal")
    b.box((0.0, 0.21, 0.02), (0.72, 0.035, 0.12), "anthracite")
    # 7 organik parlayan bio-etanol alev dili
    for i, fx in enumerate((-0.26, -0.17, -0.08, 0.0, 0.09, 0.18, 0.26)):
        fh = 0.085 + (i % 3) * 0.026
        b.cylinder((fx, 0.22 + fh * 0.5, 0.02), 0.026, 0.005, fh, "flame_glow", segs=8)
    # Şömine ön koruma camı
    b.box((0.0, 0.29, 0.20), (0.84, 0.18, 0.012), "glass")
    # Calacatta mermer üst tabla + ince soundbar
    b.box((0.0, 0.485, 0.025), (2.54, 0.038, 0.47), "marble", bevel=0.009, segments=2)
    b.box((0.0, 0.54, -0.04), (1.04, 0.055, 0.09), "charcoal", bevel=0.012, segments=2)
    # 65" ultra ince çerçeveli OLED TV (düzlemsel UV kaplı ambiyans galeri ekranı)
    b.box((0.0, 1.38, -0.13), (1.64, 0.94, 0.032), "charcoal", bevel=0.006, segments=1)
    b.uv_quad_front((0.0, 1.38, -0.111), 1.56, 0.86, "tv_screen")
    # Konsol üstü pirinç küre, kitap ve seramik heykel
    b.sphere((-0.96, 0.565, 0.06), (0.065, 0.065, 0.065), "brass", subdiv=2)
    b.box((-0.72, 0.525, 0.06), (0.26, 0.032, 0.19), "book_ochre", bevel=0.004)
    b.cylinder((0.92, 0.56, 0.04), 0.11, 0.075, 0.11, "ceramic_white", segs=14)
    b.build_object(col)


def build_dining_set(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_dining_set", mats)
    b.box((0.0, 0.75, 0.0), (1.84, 0.056, 0.95), "walnut_light", bevel=0.018, segments=2, smooth=True)
    for lx in (-0.64, 0.64):
        b.box((lx, 0.37, -0.32), (0.065, 0.74, 0.065), "charcoal", bevel=0.006, rot=(0.12, 0, 0))
        b.box((lx, 0.37, 0.32), (0.065, 0.74, 0.065), "charcoal", bevel=0.006, rot=(-0.12, 0, 0))
        b.box((lx, 0.68, 0.0), (0.055, 0.05, 0.64), "charcoal")
    b.box((0.0, 0.24, 0.0), (1.26, 0.045, 0.05), "charcoal")
    # Keten masa runner + 4 porselen servis tabağı + kadehler + pirinç şamdan
    b.box((0.0, 0.782, 0.0), (1.72, 0.006, 0.32), "linen")
    b.cylinder((0.0, 0.83, 0.0), 0.11, 0.15, 0.08, "ceramic_sand", segs=16)
    for mx in (-0.28, 0.28):
        b.cylinder((mx, 0.84, 0.0), 0.026, 0.016, 0.11, "brass", segs=10)
        b.cylinder((mx, 0.93, 0.0), 0.014, 0.014, 0.07, "ceramic_white", segs=10)
        b.cylinder((mx, 0.98, 0.0), 0.009, 0.003, 0.028, "flame_glow", segs=8)
    for px, pz in [(-0.46, -0.28), (0.46, -0.28), (-0.46, 0.28), (0.46, 0.28)]:
        b.cylinder((px, 0.788, pz), 0.12, 0.13, 0.014, "ceramic_white", segs=16)
        b.cylinder((px + 0.16, 0.84, pz * 0.72), 0.022, 0.032, 0.10, "glass", segs=10)

    # 4 kavisli modern yemek sandalyesi
    for cx, cz, rot_y in [
        (-0.46, -0.60, 0.0),
        (0.46, -0.60, 0.0),
        (-0.46, 0.60, math.pi),
        (0.46, 0.60, math.pi),
    ]:
        sin_y, cos_y = math.sin(rot_y), math.cos(rot_y)
        def lp(lx: float, ly: float, lz: float) -> Tuple[float, float, float]:
            return (cx + lx * cos_y + lz * sin_y, ly, cz - lx * sin_y + lz * cos_y)

        b.box(lp(0, 0.45, 0), (0.48, 0.065, 0.45), "boucle", bevel=0.024, segments=2, rot=(0, rot_y, 0), smooth=True)
        b.box(lp(0, 0.70, -0.20), (0.48, 0.34, 0.065), "boucle_alt", bevel=0.024, segments=2, rot=(-0.12, rot_y, 0), smooth=True)
        for lx, lz in [(-0.19, -0.18), (0.19, -0.18), (-0.19, 0.18), (0.19, 0.18)]:
            b.cylinder(lp(lx, 0.22, lz), 0.015, 0.022, 0.44, "walnut", segs=8)

    # Masa üzerinde asılı fırçalanmış pirinç lineer avize
    b.box((0.0, 2.18, 0.0), (1.32, 0.048, 0.068), "brass", bevel=0.012, segments=2)
    b.box((0.0, 2.154, 0.0), (1.24, 0.022, 0.048), "lamp_glow")
    for rx in (-0.50, 0.50):
        b.cylinder((rx, 2.50, 0.0), 0.008, 0.008, 0.64, "brass", segs=8)
    b.build_object(col)


def build_kitchen_counter(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_kitchen_counter", mats)
    b.box((-0.26, 0.06, -0.05), (2.78, 0.12, 0.52), "charcoal")
    b.box((-0.26, 0.50, 0.0), (2.82, 0.76, 0.64), "anthracite", bevel=0.008, segments=1)
    # Tam boy ankastre fırın & buzdolabı kulesi
    b.box((1.48, 1.18, 0.0), (0.64, 2.36, 0.65), "anthracite", bevel=0.008, segments=1)
    b.box((1.48, 1.18, 0.335), (0.56, 0.56, 0.025), "screen", bevel=0.006, segments=1)
    b.box((1.48, 1.42, 0.355), (0.44, 0.022, 0.025), "brass")
    # Calacatta mermer tezgah & tam boy tezgah arası
    b.box((-0.26, 0.90, 0.01), (2.86, 0.045, 0.67), "marble", bevel=0.008, segments=2)
    b.box((-0.26, 1.28, -0.305), (2.84, 0.72, 0.025), "marble")
    # İndüksiyon ocak
    b.box((-0.92, 0.93, 0.02), (0.68, 0.014, 0.48), "screen", bevel=0.004)
    # Paslanmaz eviye + pirinç kuğu boynu batarya
    b.box((0.44, 0.926, 0.02), (0.62, 0.014, 0.44), "chrome")
    b.cylinder((0.44, 1.07, -0.21), 0.016, 0.014, 0.28, "brass", segs=10)
    b.box((0.44, 1.20, -0.14), (0.022, 0.022, 0.16), "brass", bevel=0.006)
    b.cylinder((0.44, 1.16, -0.07), 0.011, 0.011, 0.07, "brass", segs=8)
    # Tezgah üstü espresso makinesi + ceviz kesme tahtası + seramik kavanozlar
    b.box((-1.42, 1.09, -0.08), (0.28, 0.34, 0.30), "charcoal", bevel=0.012, segments=2)
    b.box((-1.42, 1.06, 0.08), (0.22, 0.22, 0.04), "chrome", bevel=0.006)
    b.cylinder((-1.46, 0.97, 0.14), 0.028, 0.032, 0.055, "ceramic_white", segs=10)
    b.box((-0.24, 0.938, 0.06), (0.36, 0.024, 0.24), "oak", bevel=0.005)
    for jx, jh in [(0.92, 0.16), (1.04, 0.12)]:
        b.cylinder((jx, 0.925 + jh * 0.5, -0.14), 0.048, 0.048, jh, "ceramic_sand", segs=12)
        b.cylinder((jx, 0.925 + jh + 0.01, -0.14), 0.05, 0.05, 0.018, "walnut", segs=12)
    # Üst ceviz dolaplar + gizli LED şerit
    b.box((-0.26, 2.02, -0.13), (2.82, 0.78, 0.38), "walnut_light", bevel=0.008, segments=1)
    b.box((-0.26, 1.62, -0.04), (2.68, 0.018, 0.045), "led_warm")
    b.build_object(col)


def build_kitchen_island(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_kitchen_island", mats)
    b.box((0.0, 0.45, 0.0), (2.06, 0.88, 0.84), "anthracite", bevel=0.008)
    b.box((0.0, 0.915, 0.0), (2.18, 0.05, 0.94), "marble", bevel=0.01, segments=2)
    b.box((-1.065, 0.46, 0.0), (0.05, 0.92, 0.94), "marble", bevel=0.008, segments=2)
    b.box((1.065, 0.46, 0.0), (0.05, 0.92, 0.94), "marble", bevel=0.008, segments=2)
    for bx in (-0.54, 0.54):
        b.box((bx, 0.65, 0.60), (0.40, 0.06, 0.38), "cognac_leather", bevel=0.024, segments=2, smooth=True)
        b.box((bx, 0.82, 0.77), (0.40, 0.24, 0.055), "cognac_leather", bevel=0.022, segments=2, rot=(0.14, 0, 0), smooth=True)
        for lx, lz in [(-0.15, -0.14), (0.15, -0.14), (-0.15, 0.14), (0.15, 0.14)]:
            b.cylinder((bx + lx, 0.32, 0.60 + lz), 0.012, 0.014, 0.64, "charcoal", segs=8)
        b.box((bx, 0.22, 0.47), (0.30, 0.018, 0.018), "brass")
    b.cylinder((0.28, 0.98, -0.05), 0.14, 0.18, 0.09, "ceramic_white", segs=16)
    b.build_object(col)


def build_double_bed(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_double_bed", mats)
    b.box((0.0, 0.19, 0.02), (2.02, 0.30, 2.18), "boucle_alt", bevel=0.032, segments=2, smooth=True)
    b.box((0.0, 0.74, -1.07), (2.52, 1.12, 0.08), "walnut", bevel=0.012)
    for i in range(7):
        px = -0.99 + i * 0.33
        b.box((px, 0.74, -1.00), (0.30, 1.02, 0.09), "boucle", bevel=0.034, segments=2, smooth=True)
    b.box((0.0, 0.41, 0.0), (1.88, 0.20, 2.02), "white_fabric", bevel=0.04, segments=2, smooth=True)
    b.box((0.0, 0.48, 0.20), (1.92, 0.16, 1.62), "linen", bevel=0.048, segments=2, smooth=True)
    b.box((0.0, 0.55, 0.72), (1.94, 0.08, 0.54), "terracotta", bevel=0.03, segments=2, smooth=True)
    for px in (-0.46, 0.46):
        b.box((px, 0.62, -0.78), (0.72, 0.18, 0.42), "white_fabric", bevel=0.058, segments=2, rot=(0.30, 0, 0), smooth=True)
        b.box((px, 0.58, -0.58), (0.58, 0.14, 0.32), "taupe", bevel=0.048, segments=2, rot=(0.24, 0, 0), smooth=True)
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
    b.box((0.0, 1.04, -0.18), (0.72, 0.36, 0.026), "charcoal", bevel=0.006)
    b.box((0.0, 1.04, -0.165), (0.68, 0.33, 0.008), "screen")
    b.box((0.0, 0.84, -0.20), (0.055, 0.16, 0.03), "chrome")
    b.box((0.0, 0.77, -0.18), (0.24, 0.012, 0.16), "chrome")
    b.cylinder((0.52, 0.78, -0.18), 0.07, 0.06, 0.03, "brass", segs=12)
    b.cylinder((0.52, 0.96, -0.18), 0.012, 0.012, 0.34, "brass", segs=8)
    b.cylinder((0.46, 1.10, -0.14), 0.08, 0.05, 0.08, "lamp_glow", segs=12, rot=(0.2, 0, 0.3))
    b.box((0.0, 0.45, 0.52), (0.48, 0.075, 0.46), "cognac_leather", bevel=0.026, segments=2, smooth=True)
    b.box((0.0, 0.76, 0.73), (0.46, 0.52, 0.07), "cognac_leather", bevel=0.026, segments=2, rot=(0.1, 0, 0), smooth=True)
    b.cylinder((0.0, 0.24, 0.52), 0.028, 0.028, 0.38, "chrome", segs=10)
    b.cylinder((0.0, 0.04, 0.52), 0.28, 0.06, 0.05, "charcoal", segs=10)
    b.build_object(col)


def build_vanity(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_vanity", mats)
    b.box((0.0, 0.66, 0.0), (1.28, 0.46, 0.50), "walnut", bevel=0.012, segments=2)
    b.box((0.0, 0.91, 0.0), (1.32, 0.045, 0.53), "marble", bevel=0.008, segments=2)
    b.cylinder((0.0, 0.99, 0.02), 0.19, 0.23, 0.13, "ceramic_white", segs=18)
    b.cylinder((0.0, 1.12, -0.20), 0.014, 0.014, 0.16, "brass", segs=10)
    b.box((0.0, 1.16, -0.13), (0.022, 0.022, 0.14), "brass")
    b.box((0.0, 1.62, -0.22), (0.94, 0.88, 0.028), "mirror", bevel=0.02, segments=2)
    b.box((0.0, 1.62, -0.245), (1.02, 0.96, 0.018), "mirror_glow", bevel=0.02, segments=2)
    b.build_object(col)


def build_shower(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Mermer duvar bağlantılı, çerçevesiz camlı lüks walk-in yağmur duş kabini (-Z ıslak duvar, -X cam bölme)."""
    b = AssetBuilder("ASSET_shower", mats)
    # Düşük profilli traverten duş teknesi + pirinç lineer süzgeç
    b.box((0.0, 0.035, 0.0), (1.16, 0.07, 1.16), "travertine", bevel=0.01)
    b.box((0.0, 0.072, -0.44), (0.76, 0.008, 0.045), "brass")
    # Çerçevesiz temperli walk-in cam bölme (-X kenarında, +Z tarafında açık giriş bırakır)
    b.box((-0.56, 1.11, -0.18), (0.018, 2.08, 0.78), "glass")
    # İnce pirinç duvar U-profili, alt profil ve üst denge çubuğu
    b.box((-0.56, 1.11, -0.57), (0.026, 2.08, 0.024), "brass")
    b.box((-0.56, 0.075, -0.18), (0.026, 0.02, 0.78), "brass")
    b.box((-0.56, 2.15, -0.18), (0.026, 0.022, 0.78), "brass")
    b.box((-0.56, 2.14, 0.19), (0.022, 0.022, 0.022), "brass")
    # -Z duvarına tam yaslı dikey pirinç duş kolonu + termostatik batarya + yağmur başlığı
    b.cylinder((0.0, 1.56, -0.545), 0.011, 0.011, 1.18, "brass", segs=10)
    b.cylinder((0.0, 2.15, -0.565), 0.028, 0.028, 0.025, "brass", segs=12, rot=(math.pi * 0.5, 0, 0))
    b.cylinder((0.0, 2.15, -0.37), 0.011, 0.011, 0.38, "brass", segs=8, rot=(math.pi * 0.5, 0, 0))
    b.cylinder((0.0, 2.115, -0.19), 0.125, 0.125, 0.018, "brass", segs=18)
    # Termostatik batarya gövdesi (duvara gömülü rozetler + yatay silindir)
    b.box((0.0, 1.08, -0.545), (0.24, 0.042, 0.046), "brass", bevel=0.008, segments=1)
    for mx in (-0.085, 0.085):
        b.cylinder((mx, 1.08, -0.565), 0.026, 0.026, 0.024, "brass", segs=10, rot=(math.pi * 0.5, 0, 0))
    b.build_object(col)


def build_floor_lamp(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_floor_lamp", mats)
    b.cylinder((0.0, 0.045, 0.0), 0.19, 0.18, 0.09, "travertine_dark", segs=16)
    b.cylinder((0.0, 0.94, 0.0), 0.016, 0.014, 1.72, "brass", segs=10)
    b.cylinder((0.0, 1.80, 0.0), 0.24, 0.18, 0.30, "lamp_glow", segs=18)
    b.cylinder((0.0, 1.95, 0.0), 0.185, 0.185, 0.014, "brass", segs=16)
    b.build_object(col)


def build_plant(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Gerçek kavisli yaprak bıçaklı çok gövdeli iç mekân zeytin/ficus ağacı (sıfır poligon top!)."""
    b = AssetBuilder("ASSET_plant", mats)
    rng = random.Random(42)
    # Oluklu traverten saksı + pirinç ağız halkası + toprak
    b.cylinder((0.0, 0.25, 0.0), 0.17, 0.24, 0.50, "travertine", segs=18)
    b.cylinder((0.0, 0.505, 0.0), 0.242, 0.242, 0.018, "brass", segs=18)
    b.cylinder((0.0, 0.48, 0.0), 0.21, 0.21, 0.02, "soil", segs=14)
    # Doğal kıvrımlı gövde & 6 ana dal
    b.cylinder((0.0, 0.80, 0.0), 0.030, 0.019, 0.68, "walnut", segs=8, rot=(0.05, 0, 0.06))
    branch_tips = [
        (0.02, 1.56, 0.02, (0.04, 0, -0.05), 0.46),
        (0.24, 1.40, -0.12, (-0.28, 0.2, -0.45), 0.44),
        (-0.22, 1.34, 0.14, (0.30, -0.1, 0.42), 0.42),
        (0.14, 1.24, 0.22, (0.40, 0.1, -0.25), 0.38),
        (-0.18, 1.46, -0.16, (-0.34, -0.2, 0.32), 0.40),
        (0.0, 1.12, -0.20, (-0.42, 0.0, 0.08), 0.34),
    ]
    for bx, by, bz, brot, blen in branch_tips:
        mx, my, mz = bx * 0.5, (0.98 + by) * 0.5, bz * 0.5
        b.cylinder((mx, my, mz), 0.014, 0.008, blen, "walnut", segs=6, rot=brot)
        # Her dalın ucunda 16 kavisli gerçek botanik yaprak bıçağı
        for k in range(16):
            ang = (k / 16.0) * math.pi * 2.0 + rng.uniform(-0.2, 0.2)
            tier = (k % 3) * 0.06
            rad_off = 0.02 + (k % 4) * 0.035
            lx = bx + math.cos(ang) * rad_off
            ly = by - 0.10 + tier + rng.uniform(-0.04, 0.08)
            lz = bz + math.sin(ang) * rad_off
            pitch = rng.uniform(-0.45, 0.35)
            roll = rng.uniform(-0.25, 0.25)
            leaf_len = rng.uniform(0.14, 0.21)
            leaf_w = leaf_len * 0.44
            mk = "foliage_dark" if k % 2 == 0 else "foliage_light"
            b.leaf_blade((lx, ly, lz), leaf_len, leaf_w, (pitch, ang, roll), mk)
    b.build_object(col)


def build_balcony_lounge(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder("ASSET_balcony_lounge", mats)
    for cx, yaw in [(-1.12, 0.32), (1.12, -0.32)]:
        sin_y, cos_y = math.sin(yaw), math.cos(yaw)
        def lp(lx: float, ly: float, lz: float) -> Tuple[float, float, float]:
            return (cx + lx * cos_y + lz * sin_y, ly, -lx * sin_y + lz * cos_y)

        b.box(lp(0, 0.14, 0), (0.80, 0.08, 0.78), "teak", bevel=0.012, rot=(0, yaw, 0))
        b.box(lp(0, 0.29, 0.02), (0.74, 0.20, 0.72), "boucle", bevel=0.045, segments=2, rot=(0, yaw, 0), smooth=True)
        b.box(lp(0, 0.56, -0.32), (0.78, 0.42, 0.10), "teak", bevel=0.015, rot=(-0.14, yaw, 0))
        b.box(lp(0, 0.56, -0.22), (0.68, 0.34, 0.14), "boucle_alt", bevel=0.04, segments=2, rot=(-0.16, yaw, 0), smooth=True)
        for sx in (-0.37, 0.37):
            b.box(lp(sx, 0.36, 0), (0.06, 0.44, 0.74), "teak", bevel=0.01, rot=(0, yaw, 0))
    b.cylinder((0.0, 0.36, 0.05), 0.38, 0.36, 0.05, "teak", segs=18)
    b.cylinder((0.0, 0.18, 0.05), 0.09, 0.14, 0.34, "charcoal", segs=12)
    b.cylinder((0.0, 0.49, 0.05), 0.075, 0.075, 0.20, "lamp_glow", segs=12)
    b.cylinder((0.0, 0.59, 0.05), 0.082, 0.082, 0.018, "brass", segs=12)
    b.build_object(col)


def build_curtain(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Çift katmanlı lüks perde: iç şeffaf keten tül + dış kenarlarda kalın fon perde."""
    b = AssetBuilder("ASSET_curtain", mats)
    b.box((0.0, 2.81, 0.0), (4.20, 0.04, 0.09), "charcoal")
    # İç şeffaf tül kanatlar
    b.curtain_panel(-1.82, -1.06, 2.78, 0.025, "sheer", waves=5, amp=0.048)
    b.curtain_panel(1.06, 1.82, 2.78, 0.025, "sheer", waves=5, amp=0.048)
    # Dış kenarlarda ağır sıcak taupe keten fon perdeler
    b.curtain_panel(-2.12, -1.68, 2.78, -0.045, "blackout_drape", waves=4, amp=0.062)
    b.curtain_panel(1.68, 2.12, 2.78, -0.045, "blackout_drape", waves=4, amp=0.062)
    b.build_object(col)


def build_accent_chair(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Konyak deri & ceviz iskeletli heykelsi tasarım berjer."""
    b = AssetBuilder("ASSET_accent_chair", mats)
    # Ceviz kolçak ve konik iskelet
    for sx in (-0.36, 0.36):
        b.box((sx, 0.56, 0.0), (0.055, 0.045, 0.68), "walnut", bevel=0.012)
        b.cylinder((sx, 0.28, 0.28), 0.018, 0.024, 0.56, "walnut", segs=8, rot=(-0.10, 0, 0))
        b.cylinder((sx, 0.28, -0.28), 0.018, 0.024, 0.56, "walnut", segs=8, rot=(0.14, 0, 0))
    # Konyak deri oturma ve yatık sırt minderi
    b.box((0.0, 0.37, 0.04), (0.68, 0.14, 0.64), "cognac_leather", bevel=0.042, segments=2, rot=(-0.08, 0, 0), smooth=True)
    b.box((0.0, 0.68, -0.25), (0.68, 0.48, 0.13), "cognac_leather", bevel=0.042, segments=2, rot=(-0.22, 0, 0), smooth=True)
    b.box((0.0, 0.53, -0.10), (0.44, 0.24, 0.11), "boucle", bevel=0.038, segments=2, rot=(-0.20, 0, 0), smooth=True)
    b.build_object(col)


def build_bookshelf(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Sıcak LED şeritli mimari ceviz & siyah çelik tasarım kitaplık."""
    b = AssetBuilder("ASSET_bookshelf", mats)
    w, d, h = 1.48, 0.36, 2.32
    # Siyah çelik dikey dikmeler
    for sx in (-w * 0.5, 0.0, w * 0.5):
        for sz in (-d * 0.44, d * 0.44):
            b.box((sx, h * 0.5, sz), (0.028, h, 0.028), "charcoal")
    # 5 ceviz raf + her raf altında gizli sıcak LED
    shelf_ys = (0.28, 0.78, 1.28, 1.78, 2.26)
    for sy in shelf_ys:
        b.box((0.0, sy, 0.0), (w + 0.02, 0.032, d), "walnut_light", bevel=0.005)
        if sy > 0.5:
            b.box((0.0, sy - 0.022, -d * 0.35), (w - 0.08, 0.012, 0.018), "led_warm")
    # Küratörlü kitaplar & seramik objeler
    b.box((-0.44, 0.94, 0.0), (0.045, 0.28, 0.22), "book_navy", bevel=0.003)
    b.box((-0.38, 0.93, 0.0), (0.04, 0.26, 0.21), "linen", bevel=0.003)
    b.box((-0.32, 0.95, 0.0), (0.048, 0.30, 0.22), "book_ochre", bevel=0.003)
    b.cylinder((0.36, 0.92, 0.0), 0.09, 0.06, 0.24, "ceramic_white", segs=14)
    b.box((0.36, 1.36, 0.0), (0.30, 0.08, 0.22), "travertine", bevel=0.008)
    b.sphere((-0.36, 1.40, 0.0), (0.095, 0.095, 0.095), "ceramic_sand", subdiv=2)
    b.box((-0.40, 1.92, 0.0), (0.05, 0.26, 0.21), "terracotta", bevel=0.003)
    b.box((-0.33, 1.93, 0.0), (0.045, 0.28, 0.21), "book_navy", bevel=0.003)
    b.cylinder((0.38, 1.92, 0.0), 0.075, 0.075, 0.24, "brass", segs=12)
    b.build_object(col)


def build_door_leaf(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Pirinç kollu, modern gizli derzli ceviz iç oda kapı kanadı (menteşe x=0)."""
    b = AssetBuilder("ASSET_door_leaf", mats)
    w, h, t = 0.76, 2.09, 0.042
    b.box((w * 0.5, h * 0.5, 0.0), (w, h, t), "walnut", bevel=0.005, segments=1)
    # Minimalist dikey pirinç kakma şerit + her iki yüzde kapı kolu
    b.box((w * 0.78, h * 0.5, t * 0.5 + 0.002), (0.012, h - 0.16, 0.004), "brass")
    b.box((w * 0.78, h * 0.5, -t * 0.5 - 0.002), (0.012, h - 0.16, 0.004), "brass")
    for side in (-1.0, 1.0):
        b.cylinder((w - 0.08, 1.02, side * (t * 0.5 + 0.025)), 0.024, 0.024, 0.05, "brass", segs=10, rot=(math.pi * 0.5, 0, 0))
        b.box((w - 0.14, 1.02, side * (t * 0.5 + 0.055)), (0.13, 0.018, 0.018), "brass", bevel=0.004)
    b.build_object(col)


def build_wall_sconce(mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    """Fırçalanmış pirinç & sıcak opal camlı mimari duvar apliği."""
    b = AssetBuilder("ASSET_wall_sconce", mats)
    b.box((0.0, 0.0, 0.015), (0.075, 0.24, 0.03), "brass", bevel=0.006)
    b.cylinder((0.0, 0.0, 0.075), 0.032, 0.032, 0.34, "lamp_glow", segs=14)
    b.cylinder((0.0, 0.175, 0.075), 0.036, 0.036, 0.02, "brass", segs=14)
    b.cylinder((0.0, -0.175, 0.075), 0.036, 0.036, 0.02, "brass", segs=14)
    b.build_object(col)


def build_wall_art(name: str, mat_key: str, mats: Dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    b = AssetBuilder(name, mats)
    w, h = 1.64, 0.94
    t = 0.044
    b.box((0.0, 0.0, -0.012), (w + 0.06, h + 0.06, 0.025), "walnut", bevel=0.005)
    b.box((0.0, h * 0.5 + 0.018, 0.012), (w + 0.06, 0.032, t), "walnut", bevel=0.004)
    b.box((0.0, -h * 0.5 - 0.018, 0.012), (w + 0.06, 0.032, t), "walnut", bevel=0.004)
    b.box((-w * 0.5 - 0.018, 0.0, 0.012), (0.032, h + 0.06, t), "walnut", bevel=0.004)
    b.box((w * 0.5 + 0.018, 0.0, 0.012), (0.032, h + 0.06, t), "walnut", bevel=0.004)
    b.uv_quad_front((0.0, 0.0, 0.008), w - 0.02, h - 0.02, mat_key)
    b.build_object(col)


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Vadi Rezidans Blender 5.3 Ultra-Detail Interior Kit")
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
    build_accent_chair(mats, col)
    build_bookshelf(mats, col)
    build_door_leaf(mats, col)
    build_wall_sconce(mats, col)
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
