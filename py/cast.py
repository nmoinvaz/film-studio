"""Build rigged people from a JSON file with Blender and MPFB (MakeHuman), of any age and build, for three.js films.

    blender -b --python py/cast.py -- film/cast/people.json             # everyone in the file
    blender -b --python py/cast.py -- film/cast/people.json kid gran    # just these

people.json names each person, and each is written beside it as <name>.glb, with <name>.json listing its textures and where the
eyes turn, and the textures in tex/:

    { "kid": {
        "years": 9, "gender": 1, "weight": 0.5, "muscle": 0.5, "height": 0.5, "proportions": 0.6,
        "race": { "caucasian": 1, "asian": 0, "african": 0 },
        "targets": { "head/head-round": 0.2 },
        "skin": "young_caucasian_male/young_caucasian_male.mhmat", "eye": "brown", "eyebrows": "eyebrow001", "hair": "short02",
        "clothes": ["male_casualsuit01", "shoes03"] } }

gender runs from 0, a woman, to 1, a man, and the rest from 0 to 1 with 0.5 the average. years is a real age, from 1 to 90. targets are
MakeHuman's own, by group and name, for faces and builds. A part with only a name is <name>/<name>.mhclo. fringe, 0 to 1, keeps that much
of the hair in front of the face.

Every figure has the game-engine rig (53 bones with fingers) and the 52 ARKit face units on its body, brows and lashes, so js/mocap.js,
js/body.js and the rest take any of them. Skin under the clothes is cut away. Someone under 18 is never built without clothes.
MakeHuman's own assets are CC0.
"""
import glob
import json
import os
import shutil
import sys

import bmesh
import bpy
import numpy as np
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
from mathutils import Matrix, Vector

USER = str(LocationService.get_user_data())
SYS = str(LocationService.get_mpfb_data())
FACE_DIR = os.path.join(USER, "targets", "faceunits")
FACEUNITS = sorted(os.path.basename(p)[: -len(".target")] for p in glob.glob(os.path.join(FACE_DIR, "*.target")))


def aged(years):
    """MakeHuman's age, which runs from 0 at 1 year through 0.1875 at 10 and 0.5 at 25 to 1 at 90."""
    return float(np.interp(years, [1, 10, 25, 90], [0, 0.1875, 0.5, 1]))


def whole(spec, name):
    """A person's spec with every part filled in the way MPFB takes it."""
    s = {"gender": 0.5, "years": 30, "muscle": 0.5, "weight": 0.5, "proportions": 0.5, "height": 0.5, "race": {"caucasian": 1 / 3, "asian": 1 / 3, "african": 1 / 3}, "targets": {}, "clothes": [], "eye": "brown", "hair": None, **spec}
    if s["years"] < 18 and not s["clothes"]:
        sys.exit(f"cast: {name} is under 18 and has no clothes listed")
    part = lambda p: p if "/" in p else f"{p}/{p}.mhclo"
    s["phenotype"] = {"gender": s["gender"], "age": aged(s["years"]), "muscle": s["muscle"], "weight": s["weight"], "proportions": s["proportions"], "height": s["height"], "cupsize": s.get("cupsize", 0.45), "firmness": s.get("firmness", 0.5), "race": s["race"]}
    s["clothes"], s["eyebrows"], s["hair"] = [part(c) for c in s["clothes"]], part(s["eyebrows"]), s["hair"] and part(s["hair"])
    return s


def coords(seq, n):
    """The co of every item in a shape key's data or a mesh's vertices, as an n x 3 array."""
    a = np.empty(n * 3)
    seq.foreach_get("co", a)
    return a.reshape(-1, 3)


def bake_shape(obj, keep):
    """Bake every shape key but the kept ones into the mesh, and rebuild the kept ones on the new basis."""
    kb = obj.data.shape_keys.key_blocks
    n = len(obj.data.vertices)
    basis = coords(kb[0].data, n)
    mixed, deltas = basis.copy(), {}
    for k in kb[1:]:
        assert k.relative_key == kb[0], k.name
        c = coords(k.data, n)
        if keep(k.name): deltas[k.name] = c - basis
        else: mixed += k.value * (c - basis)
    obj.shape_key_clear()
    obj.data.vertices.foreach_set("co", mixed.ravel())
    obj.shape_key_add(name="Basis")
    for name, d in deltas.items():
        k = obj.shape_key_add(name=name, from_mix=False)
        k.data.foreach_set("co", (mixed + d).ravel())
    obj.data.update()


def apply_masks(obj):
    """Delete what the mask modifiers hide (helper geometry, skin under clothes) so shape keys survive export."""
    groups = {g.name: g.index for g in obj.vertex_groups}
    drop = np.zeros(len(obj.data.vertices), bool)
    for m in [m for m in obj.modifiers if m.type == 'MASK']:
        gi = groups.get(m.vertex_group)
        inside = np.zeros(len(obj.data.vertices), bool)
        if gi is not None:
            for v in obj.data.vertices:
                for e in v.groups:
                    if e.group == gi and e.weight > m.threshold: inside[v.index] = True
        drop |= inside if m.invert_vertex_group else ~inside
        obj.modifiers.remove(m)
    bm = bmesh.new(); bm.from_mesh(obj.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(drop)[0]], context='VERTS')
    bm.to_mesh(obj.data); bm.free()
    obj.data.update()


def follow_face(body, proxies, names):
    """Give brows and lashes the body's face units, so a blink or a frown carries them along."""
    for p in proxies:
        mod = p.modifiers.new("follow", 'SURFACE_DEFORM'); mod.target = body
        with bpy.context.temp_override(object=p, active_object=p, selected_objects=[p]):
            bpy.ops.object.surfacedeform_bind(modifier="follow")
        p.shape_key_add(name="Basis")
        n = len(p.data.vertices)
        for name in names:
            body.data.shape_keys.key_blocks[name].value = 1.0
            dg = bpy.context.evaluated_depsgraph_get(); dg.update()
            ev = p.evaluated_get(dg); me = ev.to_mesh()
            a = np.empty(n * 3); me.vertices.foreach_get("co", a)
            ev.to_mesh_clear()
            body.data.shape_keys.key_blocks[name].value = 0.0
            k = p.shape_key_add(name=name, from_mix=False); k.data.foreach_set("co", a)
        p.modifiers.remove(mod)


def split_eyes(eyes, arm):
    """Cut the eyes into left and right, each pivoting on its own centre and riding the head bone, so they can look."""
    out = {}
    co = coords(eyes.data.vertices, len(eyes.data.vertices))
    for side, sel in (("l", co[:, 0] > 0), ("r", co[:, 0] < 0)):
        e = eyes.copy(); e.data = eyes.data.copy(); e.name = eyes.name.replace("high-poly", "eye_" + side)
        bpy.context.collection.objects.link(e)
        bm = bmesh.new(); bm.from_mesh(e.data); bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(~sel)[0]], context='VERTS')
        bm.to_mesh(e.data); bm.free()
        for m in list(e.modifiers): e.modifiers.remove(m)
        e.vertex_groups.clear()
        c = coords(e.data.vertices, len(e.data.vertices))
        centre = (c.min(0) + c.max(0)) / 2
        e.data.transform(Matrix.Translation(-Vector(centre)))
        mw = arm.matrix_world @ Matrix.Translation(Vector(centre))
        e.parent = arm; e.parent_type = 'BONE'; e.parent_bone = "head"
        e.matrix_world = mw
        out[side] = [float(v) for v in centre]
    bpy.data.objects.remove(eyes)
    return out


def trim_fringe(hair, brows, keep):
    """Shorten the fringe: hair hanging in front of the face below a line just over the brows is drawn up toward that
    line, keeping `keep` of its length, and eased forward a little so it stays clear of the forehead."""
    co = coords(hair.data.vertices, len(hair.data.vertices))
    bc = coords(brows.data.vertices, len(brows.data.vertices))
    line = bc[:, 2].max() + 0.035
    front = bc[:, 1].min() + 0.03          # Blender's -y is the front of the face
    below = np.clip(line - co[:, 2], 0, None)
    infront = np.clip((front - co[:, 1]) / 0.03 + 0.5, 0, 1)
    lift = below * (1 - keep) * infront
    co[:, 2] += lift
    co[:, 1] -= lift * 0.12
    hair.data.vertices.foreach_set("co", co.ravel())
    hair.data.update()


def mhmat(path):
    """The textures and flags of a MakeHuman material file, with texture paths made absolute."""
    info, base = {}, os.path.dirname(path)
    for line in open(path):
        parts = line.split(None, 1)
        if len(parts) < 2: continue
        k, v = parts[0], parts[1].strip()
        if k in ("diffuseTexture", "normalmapTexture"):
            for root in (base, USER, SYS):
                p = os.path.join(root, v)
                if os.path.exists(p): info[k] = p; break
        elif k in ("diffuseColor",): info[k] = [float(x) for x in v.split()]
        elif k in ("transparent", "backfaceCull"): info[k] = v == "True"
    return info


def asset_mhmat(kind, ref):
    name = ref.split("/")[0]
    for root in (USER, SYS):
        p = os.path.join(root, kind, name, name + ".mhmat")
        if os.path.exists(p): return p
        ps = glob.glob(os.path.join(root, kind, name, "*.mhmat")) + glob.glob(os.path.join(root, kind, name, "materials", "*.mhmat"))
        if ps: return sorted(ps)[0]
    return None


def build(name, spec, folder):
    clothes, hair = spec["clothes"], spec["hair"]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    info = HumanService._create_default_human_info_dict()
    info.update({
        "name": name, "phenotype": spec["phenotype"],
        "targets": [{"target": k.split("/")[-1], "value": v} for k, v in spec["targets"].items()],
        "rig": "game_engine", "eyes": "high-poly/high-poly.mhclo", "eyebrows": spec["eyebrows"],
        "eyelashes": "eyelashes02/eyelashes02.mhclo", "teeth": "teeth_base/teeth_base.mhclo", "tongue": "tongue01/tongue01.mhclo",
        "hair": hair or "", "clothes": clothes, "skin_mhmat": spec["skin"],
        "skin_material_type": "MAKESKIN", "eyes_material_type": "MAKESKIN",
    })
    settings = HumanService.get_default_deserialization_settings()
    settings["subdiv_levels"] = 0
    HumanService.deserialize_from_dict(info, settings)
    arm = bpy.data.objects[name]
    body = bpy.data.objects[name + ".body"]
    for fu in FACEUNITS:
        TargetService.load_target(body, os.path.join(FACE_DIR, fu + ".target"), weight=0.0, name="fu_" + fu)
    bake_shape(body, keep=lambda n: n.startswith("fu_"))
    for k in body.data.shape_keys.key_blocks[1:]: k.name = k.name[3:]
    apply_masks(body)
    if "fringe" in spec and hair:
        trim_fringe(bpy.data.objects[name + "." + spec["hair"].split("/")[0]],
                    bpy.data.objects[name + "." + spec["eyebrows"].split("/")[0]], spec["fringe"])
    brows = bpy.data.objects[name + "." + spec["eyebrows"].split("/")[0]]
    lashes = bpy.data.objects[name + ".eyelashes02"]
    follow_face(body, [brows, lashes], FACEUNITS)
    eyes = split_eyes(bpy.data.objects[name + ".high-poly"], arm)

    # each mesh's textures, copied beside the glb
    tex_dir = os.path.join(folder, "tex"); os.makedirs(tex_dir, exist_ok=True)
    sources = {name + ".body": os.path.join(USER, "skins", spec["skin"])}
    for kind, refs in (("eyebrows", [spec["eyebrows"]]), ("eyelashes", ["eyelashes02/"]), ("hair", [hair] if hair else []),
                       ("clothes", clothes), ("teeth", ["teeth_base/"]), ("tongue", ["tongue01/"]), ("eyes", ["high-poly/"])):
        for ref in refs:
            p = asset_mhmat(kind, ref)
            obj = ref.split("/")[0]
            if kind == "eyes":
                for side in "lr": sources[name + ".eye_" + side] = os.path.join(USER, "eyes", "materials", spec["eye"] + ".mhmat")
            else: sources[name + "." + obj] = p
    mats = {}
    for obj, path in sources.items():
        if not path or not os.path.exists(path): print("NO MATERIAL", obj, path); continue
        m = mhmat(path)
        for k in ("diffuseTexture", "normalmapTexture"):
            if k in m:
                dst = os.path.join(tex_dir, os.path.basename(m[k]))
                if not os.path.exists(dst): shutil.copy(m[k], dst)
                m[k] = "tex/" + os.path.basename(m[k])
        mats[obj] = m

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    for o in arm.children_recursive: o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    out = os.path.join(folder, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=False, export_skins=True, export_morph=True, export_morph_normal=False,
                              export_try_sparse_sk=True, export_image_format='NONE', export_materials='EXPORT',
                              export_yup=True, export_all_influences=False, export_def_bones=False)
    meta = {"materials": mats, "eyes": eyes, "faceunits": FACEUNITS,
            "objects": {o.name: {"verts": len(o.data.vertices), "keys": len(o.data.shape_keys.key_blocks) - 1 if o.data.shape_keys else 0}
                        for o in arm.children_recursive if o.type == 'MESH'}}
    json.dump(meta, open(os.path.join(folder, name + ".json"), "w"), indent=1)
    print("BUILT", name, os.path.getsize(out) // 1024, "KB", json.dumps(meta["objects"]))


if __name__ == "__main__":
    path, *only = sys.argv[sys.argv.index("--") + 1 :]
    everyone = json.load(open(path))
    for who in only or everyone:
        build(who, whole(everyone[who], who), os.path.dirname(os.path.abspath(path)))
