# Royal + pianinochi GLB'larini qayta import qilib (eksport tekshiruvi) EEVEE'da preview render qiladi.
#   blender -b --python tools/blender/render_pianist_previews.py [-- view1 view2 ... [pose=curl|lap] [out=dir]]
# Natija: docs/pianist-previews/*.png (1280x720). Tarmoqdan hech narsa olinmaydi.
import bpy, sys
from math import radians
from pathlib import Path
from mathutils import Vector, Euler

ROOT = Path(__file__).resolve().parents[2]
PIANO = ROOT / 'public' / 'models' / 'grand-piano.glb'
PIANIST = ROOT / 'public' / 'models' / 'pianist.glb'
OUTDIR = ROOT / 'docs' / 'pianist-previews'
FLOOR = -0.72
CX = -0.05875

VIEWS = {   # nom: (kamera, nishon, linza mm)
    'three-quarter': ((CX + 1.55, 0.55, 0.55), (CX, -0.52, 0.05), 38),
    'side': ((CX + 2.45, -0.55, 0.05), (CX, -0.48, -0.12), 40),
    'back': ((CX - 1.30, -2.30, 0.95), (CX + 0.05, -0.30, -0.02), 35),
    'face': ((CX + 0.30, 0.10, 0.62), (CX, -0.47, 0.56), 60),
    'face-front': ((CX + 0.0, 0.05, 0.24), (CX, -0.453, 0.464), 75),
    'face-34': ((CX + 0.33, -0.02, 0.30), (CX, -0.45, 0.47), 75),
    'hands': ((CX + 0.62, -0.02, 0.34), (CX - 0.02, -0.20, 0.03), 40),
    'hand-close': ((CX + 0.38, -0.05, 0.16), (CX + 0.14, -0.20, 0.03), 50),
    'nails': ((CX + 0.22, 0.02, 0.20), (CX + 0.16, -0.17, 0.01), 70),
    'collar': ((CX + 0.30, -0.95, 0.62), (CX + 0.0, -0.62, 0.42), 55),
    'elbow': ((CX + 0.75, -0.25, 0.35), (CX + 0.24, -0.50, 0.10), 45),
    'tips-front': ((CX + 0.20, 0.12, 0.03), (CX + 0.17, -0.19, 0.0), 80),
    'ear': ((CX + 0.45, -0.35, 0.50), (CX + 0.06, -0.55, 0.46), 70),
}
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opts = dict(a.split('=', 1) for a in argv if '=' in a)
views = [a for a in argv if '=' not in a] or ['three-quarter', 'side', 'back']
if 'out' in opts:
    OUTDIR = Path(opts['out'])

bpy.ops.wm.read_factory_settings(use_empty=True)
if 'nopiano' not in opts:
    bpy.ops.import_scene.gltf(filepath=str(PIANO))
bpy.ops.import_scene.gltf(filepath=str(PIANIST))
scene = bpy.context.scene

# test pozasi: barmoqlarni bukish (skinning tekshiruvi)
arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
if arm:   # importer birinchi klipni faol qilib qo'yadi — dam (rest) holatiga qaytaramiz
    if arm.animation_data:
        arm.animation_data.action = None
        for tr in arm.animation_data.nla_tracks:
            tr.mute = True
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)
pose = opts.get('pose')
if arm and pose:
    for pb in arm.pose.bones:
        pb.rotation_mode = 'XYZ'
        n = pb.name
        if pose == 'curl' and any(n.startswith(f) for f in ('index', 'middle', 'ring', 'pinky')):
            pb.rotation_euler = Euler((radians(35), 0, 0))
        if pose == 'curl' and n.startswith('thumb_0'):
            pb.rotation_euler = Euler((radians(25), 0, 0))
        if pose == 'curl' and n.startswith('hand_'):
            pb.rotation_euler = Euler((radians(-25), 0, 0))
if arm and opts.get('anim'):
    nm = opts['anim']
    act = next((a for a in bpy.data.actions if a.name == nm), None)
    if act is None:
        act = next((a for a in bpy.data.actions if a.name.startswith(nm)), None)
    print('ACTIONS', [a.name for a in bpy.data.actions], '->', act)
    if act is not None:
        arm.animation_data_create()
        for tr in list(arm.animation_data.nla_tracks):
            tr.mute = True
        arm.animation_data.action = act
        try:
            arm.animation_data.action_slot = act.slots[0]
        except Exception:
            pass
        scene.frame_set(int(float(opts.get('frame', '0'))))
# three.js COLOR_0 ni skin materialida ko'paytiradi — preview'da ham ulaymiz
for m in bpy.data.materials:
    if m.name.startswith('pianist_skin') and m.node_tree:
        bs = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bs and not bs.inputs['Base Color'].is_linked:
            ca = m.node_tree.nodes.new('ShaderNodeVertexColor')
            ca.layer_name = 'Color'
            m.node_tree.links.new(ca.outputs['Color'], bs.inputs['Base Color'])
if 'novcol' in opts:   # tashxis: faqat geometriya/normal (vertex rangsiz)
    for m in bpy.data.materials:
        if m.name.startswith('pianist_skin') and m.node_tree:
            bs = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            for l in list(bs.inputs['Base Color'].links):
                m.node_tree.links.remove(l)
            bs.inputs['Base Color'].default_value = (0.62, 0.375, 0.27, 1)
for m in bpy.data.materials:   # qosh kartasi (BLEND) to'liq soya tashlamasin — GLB importi buni yo'qotadi
    if m.name.startswith('pianist_brow'):
        if 'nobrow' in opts:   # tashxis: qoshsiz
            bs_ = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            for l in list(bs_.inputs['Alpha'].links):
                m.node_tree.links.remove(l)
            bs_.inputs['Alpha'].default_value = 0.0
        for attr, val in (('use_transparent_shadow', True), ('shadow_method', 'HASHED')):
            try:
                setattr(m, attr, val)
            except Exception:
                pass
heads = [o for o in scene.objects if o.type == 'MESH' and o.data.shape_keys]
for o in heads:
    for kb in o.data.shape_keys.key_blocks:
        if kb.name in opts.get('shape', '').split(','):
            kb.value = 1.0

bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, FLOOR))
fm = bpy.data.materials.new('floor')
try:
    fm.use_nodes = True
except Exception:
    pass
b = next(n for n in fm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
b.inputs['Base Color'].default_value = (0.10, 0.075, 0.055, 1)
b.inputs['Roughness'].default_value = 0.35
bpy.context.object.data.materials.append(fm)

world = bpy.data.worlds.new('w')
scene.world = world
try:
    world.use_nodes = True
except Exception:
    pass
nt = world.node_tree
bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
try:
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.interpolation_type = 'SMOOTHSTEP'
    for k, v in (('From Min', -0.05), ('From Max', 0.9), ('To Min', 0.05), ('To Max', 0.6)):
        mr.inputs[k].default_value = v
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], bg.inputs['Strength'])
except Exception as e:
    print('WARN world:', e)
    bg.inputs['Strength'].default_value = 0.5
bg.inputs['Color'].default_value = (0.9, 0.92, 1.0, 1)


def area(name, loc, target, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, 'AREA')
    d.size = size
    d.energy = power
    d.color = color
    o = bpy.data.objects.new(name, d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


area('key', (1.2, 0.8, 2.6), (CX, -0.5, 0.3), 2.5, 380, (1.0, 0.95, 0.88))
area('fill', (-1.8, -1.6, 1.6), (CX, -0.5, 0.2), 3.0, 220, (0.9, 0.93, 1.0))
area('top', (0.8, 1.2, 3.5), (0, 1.0, 0), 4.0, 300)
area('rim', (-0.6, -2.6, 2.2), (CX, -0.6, 0.4), 2.0, 260, (0.85, 0.9, 1.0))
area('face_fill', (CX + 0.18, -0.08, 0.30), (CX, -0.47, 0.47), 0.6, 3.0, (1.0, 0.96, 0.92))   # royal va yuz orasida, tokcha to'smaydi   # yumshoq old fill (yuz ko'z kosasi soyasi)

for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        scene.render.engine = eng
        break
    except Exception:
        continue
for attr, val in (('taa_render_samples', 32), ('use_raytracing', True), ('use_gtao', True)):
    try:
        setattr(scene.eevee, attr, val)
    except Exception:
        pass
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.image_settings.file_format = 'PNG'
try:
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    pass

cam_d = bpy.data.cameras.new('cam')
cam = bpy.data.objects.new('cam', cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam_d.clip_start = 0.02
OUTDIR.mkdir(parents=True, exist_ok=True)
suffix = opts.get('suffix', '')
for v in views:
    loc, tgt, lens = VIEWS[v]
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam_d.lens = lens
    scene.render.filepath = str(OUTDIR / (v + suffix + '.png'))
    bpy.ops.render.render(write_still=True)
    print('RENDERED', v)
