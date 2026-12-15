"""
Vadi Rezidans — Blender 5.3 Studio Hero Asset Pipeline.

Imports real studio 3D furniture & decor assets (Khronos glTF-Sample-Assets + Poly Haven CC0),
normalizes orientation, scale, and pivot (bottom at Y=0 in Three.js, except pendant lamp top at Y=0),
decimates heavy meshes for real-time WebGL performance while preserving UVs and material slots,
downscales textures to <= 512px, and exports a single optimized GLB (`public/models/interior-hero.glb`).

Usage:
  blender --background --factory-startup --python-exit-code 1 --python scripts/blender/build_hero_assets.py
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

import bpy
from mathutils import Euler, Matrix, Vector


PROJECT_ROOT = Path(__file__).resolve().parents[2]
VENDOR_ROOT = PROJECT_ROOT / "scripts" / "blender" / "vendor_assets"


@dataclass(frozen=True)
class AssetSpec:
    name: str
    rel_path: str
    # Target dimension in meters (Three.js space: X=width, Y=height, Z=depth)
    target_height: Optional[float] = None
    target_width: Optional[float] = None
    # Rotation around Blender Z axis (radians) before normalization
    rot_z_deg: float = 0.0
    # Anchor vertical pivot: "bottom" -> min_z = 0 (Three.js Y=0), "top" -> max_z = 0 (Three.js Y=0)
    anchor_y: str = "bottom"
    # Optional allowlist/blocklist of imported mesh object name prefixes (case-insensitive)
    keep_prefixes: Optional[Tuple[str, ...]] = None
    drop_prefixes: Tuple[str, ...] = ()
    # Target triangle budget per mesh (or default cap if not overridden)
    default_max_tris: int = 3200
    per_mesh_max_tris: Dict[str, int] = field(default_factory=dict)
    # Strip unused emission link (e.g. firefly emission texture on plant pot material)
    strip_emission_on_mats: Tuple[str, ...] = ()


ASSET_SPECS: List[AssetSpec] = [
    AssetSpec(
        name="HERO_lounge_chair",
        rel_path="polyhaven/mid_century_lounge_chair/mid_century_lounge_chair.gltf",
        target_height=0.88,
        rot_z_deg=0.0,  # Backrest already at Blender +Y -> faces +Z in Three.js
        anchor_y="bottom",
        default_max_tris=3000,
    ),
    AssetSpec(
        name="HERO_coffee_table",
        rel_path="polyhaven/modern_coffee_table_01/modern_coffee_table_01.gltf",
        target_width=1.25,  # Uniform scale also puts height at ~0.406m
        rot_z_deg=90.0,  # Long axis (1.202m) along X (width) in Three.js
        anchor_y="bottom",
        default_max_tris=2600,
    ),
    AssetSpec(
        name="HERO_pendant_lamp",
        rel_path="polyhaven/modern_ceiling_lamp_01/modern_ceiling_lamp_01.gltf",
        target_height=0.90,
        rot_z_deg=0.0,
        anchor_y="top",  # Top canopy at Y=0, hangs down to Y=-0.90m
        default_max_tris=2800,
    ),
    AssetSpec(
        name="HERO_study_chair",
        rel_path="polyhaven/modern_arm_chair_01/modern_arm_chair_01.gltf",
        target_height=0.84,
        rot_z_deg=0.0,  # Faces +Z in Three.js
        anchor_y="bottom",
        default_max_tris=3200,
    ),
    AssetSpec(
        name="HERO_sheen_chair",
        rel_path="SheenChair.glb",
        target_height=0.84,
        rot_z_deg=0.0,  # Faces +Z in Three.js
        anchor_y="bottom",
        drop_prefixes=("sheenchair_label",),
        default_max_tris=2000,
        per_mesh_max_tris={
            "sheenchair_fabric": 2100,
            "sheenchair_wood": 800,
            "sheenchair_metal": 450,
        },
    ),
    AssetSpec(
        name="HERO_dining_chair",
        rel_path="polyhaven/dining_chair_02/dining_chair_02.gltf",
        target_height=0.82,
        rot_z_deg=0.0,  # Faces +Z in Three.js
        anchor_y="bottom",
        default_max_tris=3200,
    ),
    AssetSpec(
        name="HERO_plant",
        rel_path="DiffuseTransmissionPlant.glb",
        target_height=1.35,
        rot_z_deg=0.0,
        anchor_y="bottom",
        drop_prefixes=("firefly",),
        default_max_tris=2000,
        per_mesh_max_tris={
            "leaves": 2400,
            "pot": 800,
            "dirt": 300,
        },
        strip_emission_on_mats=("base",),
    ),
    AssetSpec(
        name="HERO_flower_vase",
        rel_path="GlassVaseFlowers.glb",
        target_height=0.38,
        rot_z_deg=0.0,
        anchor_y="bottom",
        # GlassVaseFlowers.glb is a dual side-by-side comparison; keep one clean vase
        keep_prefixes=("flowers1", "glassalpha"),
        default_max_tris=2000,
        per_mesh_max_tris={
            "flowers1": 2000,
            "glassalpha": 900,
        },
    ),
    AssetSpec(
        name="HERO_ceramic_vase",
        rel_path="polyhaven/ceramic_vase_01/ceramic_vase_01.gltf",
        target_height=0.34,
        rot_z_deg=0.0,
        anchor_y="bottom",
        default_max_tris=1800,
    ),
]


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def count_mesh_tris(mesh: bpy.types.Mesh) -> int:
    return sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)


def set_active_only(obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def bake_world_transform_and_unparent(obj: bpy.types.Object) -> None:
    """Bake full world matrix directly into mesh geometry and reset object transform to identity."""
    deps = bpy.context.evaluated_depsgraph_get()
    world_mat = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    if obj.type == "MESH" and obj.data is not None:
        # Ensure single-user mesh data before mutating
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        obj.data.transform(world_mat)
        obj.data.update()
    _ = deps


def decimate_mesh_object(obj: bpy.types.Object, target_tris: int) -> None:
    """Decimate mesh while preserving UVs, material boundaries, and smooth shading."""
    current_tris = count_mesh_tris(obj.data)
    if current_tris <= target_tris:
        return

    ratio = max(0.01, min(1.0, target_tris / float(current_tris)))
    set_active_only(obj)

    # First pass: preserve UV & material seams cleanly
    mod = obj.modifiers.new(name="HeroDecimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = False
    mod.delimit = {"UV", "MATERIAL"}
    bpy.ops.object.modifier_apply(modifier=mod.name)

    after_tris = count_mesh_tris(obj.data)
    # Fallback pass if heavy UV seams prevented reaching target (allow collapsing across UV seams only if still way over)
    if after_tris > int(target_tris * 1.25):
        ratio2 = max(0.01, min(1.0, target_tris / float(after_tris)))
        mod2 = obj.modifiers.new(name="HeroDecimateFallback", type="DECIMATE")
        mod2.decimate_type = "COLLAPSE"
        mod2.ratio = ratio2
        mod2.use_collapse_triangulate = False
        mod2.delimit = {"MATERIAL"}
        bpy.ops.object.modifier_apply(modifier=mod2.name)

    # Ensure smooth shading on curved organic/upholstery surfaces stays valid
    if obj.data.polygons:
        obj.data.update()


def world_bounds_of_meshes(objs: List[bpy.types.Object]) -> Tuple[Vector, Vector]:
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        for v in obj.data.vertices:
            p = obj.matrix_world @ v.co
            mn.x = min(mn.x, p.x)
            mn.y = min(mn.y, p.y)
            mn.z = min(mn.z, p.z)
            mx.x = max(mx.x, p.x)
            mx.y = max(mx.y, p.y)
            mx.z = max(mx.z, p.z)
    return mn, mx


def process_asset(spec: AssetSpec, hero_col: bpy.types.Collection) -> bpy.types.Object:
    src_path = (VENDOR_ROOT / spec.rel_path).resolve()
    if not src_path.exists():
        raise FileNotFoundError(f"Vendor asset not found: {src_path}")

    existing_objs: Set[bpy.types.Object] = set(bpy.data.objects)
    existing_mats: Set[bpy.types.Material] = set(bpy.data.materials)
    existing_imgs: Set[bpy.types.Image] = set(bpy.data.images)

    bpy.ops.import_scene.gltf(filepath=str(src_path))
    bpy.context.view_layer.update()

    new_objs = [o for o in bpy.data.objects if o not in existing_objs]
    new_mats = [m for m in bpy.data.materials if m not in existing_mats]
    new_imgs = [i for i in bpy.data.images if i not in existing_imgs]

    # Namespace newly imported materials and images to prevent cross-asset collisions
    for idx, mat in enumerate(new_mats):
        orig_lower = mat.name.lower()
        mat.name = f"{spec.name}__{mat.name}"
        if spec.strip_emission_on_mats and any(
            orig_lower == key or orig_lower.startswith(f"{key}.") for key in spec.strip_emission_on_mats
        ):
            if mat.node_tree:
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf and "Emission Color" in bsdf.inputs:
                    for link in list(bsdf.inputs["Emission Color"].links):
                        mat.node_tree.links.remove(link)
                    bsdf.inputs["Emission Color"].default_value = (0.0, 0.0, 0.0, 1.0)
                if bsdf and "Emission Strength" in bsdf.inputs:
                    bsdf.inputs["Emission Strength"].default_value = 0.0
        _ = idx

    for img in new_imgs:
        img.name = f"{spec.name}__{img.name}"

    # Filter meshes according to allowlist/blocklist; remove empties/lights/cameras/excluded meshes
    kept_meshes: List[bpy.types.Object] = []
    to_remove: List[bpy.types.Object] = []

    for obj in new_objs:
        if obj.type != "MESH":
            to_remove.append(obj)
            continue
        lname = obj.name.lower()
        if spec.keep_prefixes is not None:
            if not any(lname.startswith(p) for p in spec.keep_prefixes):
                to_remove.append(obj)
                continue
        if spec.drop_prefixes and any(lname.startswith(p) for p in spec.drop_prefixes):
            to_remove.append(obj)
            continue
        kept_meshes.append(obj)

    if not kept_meshes:
        raise RuntimeError(f"No meshes kept for {spec.name} from {src_path}")

    # Bake world transforms on kept meshes BEFORE removing parent empties
    for obj in kept_meshes:
        bake_world_transform_and_unparent(obj)

    for obj in to_remove:
        bpy.data.objects.remove(obj, do_unlink=True)

    # Decimate each mesh individually before joining (preserves relative detail across parts)
    for obj in kept_meshes:
        lname = obj.name.lower()
        budget = spec.default_max_tris
        for prefix, custom_budget in spec.per_mesh_max_tris.items():
            if lname.startswith(prefix):
                budget = custom_budget
                break
        decimate_mesh_object(obj, budget)

    # Join all kept meshes into a single clean object
    if len(kept_meshes) > 1:
        # Ensure consistent UV layer names before join (keep existing names when already matching)
        bpy.ops.object.select_all(action="DESELECT")
        for obj in kept_meshes:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = kept_meshes[0]
        bpy.ops.object.join()
        hero_obj = bpy.context.view_layer.objects.active
    else:
        hero_obj = kept_meshes[0]

    hero_obj.name = spec.name
    hero_obj.data.name = f"{spec.name}_Mesh"

    # Ensure object lives exclusively in the HeroAssets collection
    for col in list(hero_obj.users_collection):
        col.objects.unlink(hero_obj)
    hero_col.objects.link(hero_obj)

    # Apply optional Z rotation directly into geometry
    if abs(spec.rot_z_deg) > 1e-6:
        rot_mat = Euler((0.0, 0.0, math.radians(spec.rot_z_deg)), "XYZ").to_matrix().to_4x4()
        hero_obj.data.transform(rot_mat)
        hero_obj.data.update()

    # Compute bounds, uniform scale to target dimension, and normalize pivot
    mn, mx = world_bounds_of_meshes([hero_obj])
    size = mx - mn

    if spec.target_width is not None and size.x > 1e-6:
        scale_factor = spec.target_width / size.x
    elif spec.target_height is not None and size.z > 1e-6:
        scale_factor = spec.target_height / size.z
    else:
        scale_factor = 1.0

    cx = 0.5 * (mn.x + mx.x)
    cy = 0.5 * (mn.y + mx.y)
    anchor_z = mx.z if spec.anchor_y == "top" else mn.z

    # Translate pivot to origin then uniformly scale -> bake cleanly into mesh vertices
    norm_mat = Matrix.Diagonal((scale_factor, scale_factor, scale_factor, 1.0)) @ Matrix.Translation(
        (-cx, -cy, -anchor_z)
    )
    hero_obj.data.transform(norm_mat)
    hero_obj.data.update()
    hero_obj.matrix_world = Matrix.Identity(4)

    # Verify normalized bounds
    f_mn, f_mx = world_bounds_of_meshes([hero_obj])
    f_sz = f_mx - f_mn
    tris = count_mesh_tris(hero_obj.data)
    print(
        f"  [{spec.name}] tris={tris:5d} | mats={len(hero_obj.data.materials)} | "
        f"Three.js size(W,H,D)=({f_sz.x:.3f}, {f_sz.z:.3f}, {f_sz.y:.3f})m | "
        f"Y=[{f_mn.z:.3f}, {f_mx.z:.3f}]"
    )
    return hero_obj


def collect_used_images(hero_objs: List[bpy.types.Object]) -> Set[bpy.types.Image]:
    used: Set[bpy.types.Image] = set()
    for obj in hero_objs:
        for slot in obj.material_slots:
            mat = slot.material
            if mat and mat.node_tree:
                for node in mat.node_tree.nodes:
                    if node.type == "TEX_IMAGE" and node.image is not None:
                        used.add(node.image)
    return used


def purge_unused_data(hero_objs: List[bpy.types.Object]) -> None:
    """Remove unused materials, images, meshes, and KHR_materials_variants metadata."""
    # Clear glTF material variants if any were imported (e.g. SheenChair)
    scene = bpy.context.scene
    if hasattr(scene, "gltf2_KHR_materials_variants_variants"):
        scene.gltf2_KHR_materials_variants_variants.clear()

    used_mats: Set[bpy.types.Material] = set()
    for obj in hero_objs:
        for slot in obj.material_slots:
            if slot.material is not None:
                used_mats.add(slot.material)

    for mat in list(bpy.data.materials):
        if mat not in used_mats:
            bpy.data.materials.remove(mat, do_unlink=True)

    used_imgs = collect_used_images(hero_objs)
    for img in list(bpy.data.images):
        if img not in used_imgs:
            bpy.data.images.remove(img, do_unlink=True)

    for _ in range(3):
        bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)


def downscale_and_pack_images(max_dim: int = 512) -> None:
    """Scale any image larger than max_dim proportionally and pack resized pixel buffers."""
    resized = 0
    for img in bpy.data.images:
        if img.source not in {"FILE", "GENERATED"}:
            continue
        # Force pixel buffer load
        try:
            _ = img.size[0]
            if img.size[0] == 0 or img.size[1] == 0:
                img.reload()
        except Exception:
            continue

        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            continue

        if max(w, h) > max_dim:
            if w >= h:
                new_w = max_dim
                new_h = max(1, int(round(h * (max_dim / float(w)))))
            else:
                new_h = max_dim
                new_w = max(1, int(round(w * (max_dim / float(h)))))

            # Guarantee pixel buffer is decoded in memory before unpacking/scaling
            _ = len(img.pixels)
            if img.packed_file is not None:
                img.unpack(method="REMOVE")
            img.scale(new_w, new_h)
            img.pack()
            resized += 1
            print(f"  [tex] {img.name}: {w}x{h} -> {new_w}x{new_h}")
        else:
            if img.packed_file is None:
                img.pack()

    print(f"[build_hero_assets] Downscaled {resized} textures (total images: {len(bpy.data.images)})")


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Vadi Rezidans Blender 5.3 Hero Asset Pipeline")
    parser.add_argument("--glb", default="public/models/interior-hero.glb")
    parser.add_argument("--max-tex", type=int, default=512)
    parser.add_argument("--jpeg-quality", type=int, default=82)
    return parser.parse_args(argv)


def main() -> None:
    args = parse_args()
    reset_scene()

    hero_col = bpy.data.collections.new("HeroAssets")
    bpy.context.scene.collection.children.link(hero_col)

    print("[build_hero_assets] Processing 9 studio hero assets...")
    hero_objs: List[bpy.types.Object] = []
    for spec in ASSET_SPECS:
        hero_objs.append(process_asset(spec, hero_col))

    purge_unused_data(hero_objs)
    downscale_and_pack_images(max_dim=args.max_tex)

    glb_path = (PROJECT_ROOT / args.glb).resolve() if not os.path.isabs(args.glb) else Path(args.glb)
    glb_path.parent.mkdir(parents=True, exist_ok=True)

    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
        export_image_format="JPEG",
        export_jpeg_quality=args.jpeg_quality,
        export_unused_images=False,
        export_unused_textures=False,
    )

    total_tris = sum(count_mesh_tris(o.data) for o in hero_objs)
    size_bytes = os.path.getsize(glb_path)
    size_mb = size_bytes / (1024.0 * 1024.0)
    print(
        f"[build_hero_assets] OK: {len(hero_objs)} hero assets, {total_tris} total tris, "
        f"{size_mb:.2f} MB ({size_bytes / 1024.0:.1f} KB) -> {glb_path}"
    )


if __name__ == "__main__":
    main()
