# GLB'ni qayta import qilib (eksport tekshiruvi) EEVEE'da preview render qiladi.
#   blender -b --python tools/blender/render_previews.py [-- view1 view2 ...]
# Natija: docs/model-previews/*.png (960x540). Tarmoqdan hech narsa olinmaydi.
import bpy, sys
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
GLB = ROOT / 'public' / 'models' / 'grand-piano.glb'
OUTDIR = ROOT / 'docs' / 'model-previews'
FLOOR = -0.72

VIEWS = {   # nom: (kamera, nishon, linza mm)
    'keys-front': ((0.0, -1.55, 0.85), (0.0, 0.15, -0.05), 32),
    'three-quarter': ((2.5, -2.7, 1.25), (-0.1, 0.9, -0.05), 35),
    'inside-top': ((1.9, 0.2, 1.9), (-0.1, 1.05, 0.0), 30),
    'keys-close': ((0.42, -0.50, 0.26), (0.12, -0.04, -0.01), 35),
}
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
views = argv or list(VIEWS)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(GLB))
scene = bpy.context.scene

# pol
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

# muhit: protsedurali gradient (pastda qorong'i, tepada yorug')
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
    for k, v in (('From Min', -0.05), ('From Max', 0.9), ('To Min', 0.04), ('To Max', 0.55)):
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


area('key', (-1.5, -2.5, 3.0), (0, 0.5, 0), 3.0, 600, (1.0, 0.96, 0.9))
area('top', (0.8, 1.2, 3.5), (0, 1.0, 0), 4.0, 400)
area('rim', (3.0, 3.5, 2.0), (0, 1.0, 0), 2.0, 500, (0.85, 0.9, 1.0))

for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        scene.render.engine = eng
        break
    except Exception:
        continue
print('ENGINE', scene.render.engine)
for attr, val in (('taa_render_samples', 32), ('use_raytracing', True), ('use_gtao', True)):
    try:
        setattr(scene.eevee, attr, val)
    except Exception:
        pass
scene.render.resolution_x, scene.render.resolution_y = 960, 540
scene.render.image_settings.file_format = 'PNG'
try:
    scene.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    pass

cam_d = bpy.data.cameras.new('cam')
cam = bpy.data.objects.new('cam', cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
OUTDIR.mkdir(parents=True, exist_ok=True)
for v in views:
    loc, tgt, lens = VIEWS[v]
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam_d.lens = lens
    scene.render.filepath = str(OUTDIR / (v + '.png'))
    bpy.ops.render.render(write_still=True)
    print('RENDERED', v)
