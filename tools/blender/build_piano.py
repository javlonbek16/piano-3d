# Konsert royali (grand piano) — to'liq protsedurali, tarmoqdan hech narsa olinmaydi.
# Ishga tushirish (repo ildizidan):
#   blender -b --python tools/blender/build_piano.py
# Natija: public/models/grand-piano.glb
#
# Koordinatalar (Blender, Z yuqoriga; glTF'da Y yuqoriga, Blender -Y = three +Z):
#   X — klaviatura bo'ylab (bass = -X), ijrochi -Y tomonda o'tiradi, korpus +Y ga cho'ziladi.
#   Klavish pivot chizig'i: Y=0, Z=0 (oq klavish usti). Pol: Z = -0.72.
# Node nomlari (docs/architecture.md §5): key_021…key_108, pedal_soft|sostenuto|sustain,
#   origin = pivot, mahalliy X — aylanish o'qi (+X burilish = old uchi pastga).
import bpy, bmesh, json, struct, sys, tempfile, os
from math import radians, hypot, sin, cos, pi, exp, log
from pathlib import Path
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'models' / 'grand-piano.glb'

# ---------- o'lchamlar (metr) ----------
FLOOR = -0.72
PITCH = 0.0235          # oq klavish qadami (oktava 164.5 mm)
W_W, W_L, W_H = 0.0225, 0.150, 0.022
W_HEAD = 0.052          # oq klavishning keng old qismi
B_W, B_L = 0.013, 0.095
B_TOP, B_BOT = 0.012, -0.010
KB_HALF = 26 * PITCH    # 0.611
BLACK_SHIFT = {1: -0.0025, 3: 0.0025, 6: -0.0035, 8: 0.0, 10: 0.0035}
BLACK_PC = set(BLACK_SHIFT)

HW = 0.75               # korpus yarim eni
RIM_T = 0.045
RIM_TOP, RIM_BOT, ARM_TOP = 0.19, -0.13, 0.085
FRONT = -0.175
Z_BOARD = 0.03          # deka (soundboard)
Z_PLATE0, Z_PLATE1 = 0.063, 0.075
Z_STEEL, Z_BASS = 0.085, 0.100
AGR_Y = 0.42
LID_ANGLE = radians(38)
LID_T = 0.022
SMOOTH = radians(50)

# ---------- sahna ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection


def make_mat(name, color, rough, metal=0.0, coat=0.0, coat_rough=0.03, sheen=0.0, cull=True):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    def setv(key, val):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = val
        else:
            print('WARN: principled input yo\'q:', key)
    setv('Base Color', (*color, 1.0))
    setv('Roughness', rough)
    setv('Metallic', metal)
    if coat:
        setv('Coat Weight', coat)
        setv('Coat Roughness', coat_rough)
    if sheen:
        setv('Sheen Weight', sheen)
        setv('Sheen Roughness', 0.6)
    m.use_backface_culling = cull
    return m


MATS = {
    'lacquer': make_mat('lacquer_black', (0.010, 0.010, 0.012), 0.22, coat=1.0, coat_rough=0.03),
    'satin': make_mat('satin_black', (0.015, 0.015, 0.016), 0.6),
    'white': make_mat('key_white', (0.86, 0.82, 0.70), 0.32, coat=0.3, coat_rough=0.2),
    'black': make_mat('key_black', (0.012, 0.012, 0.013), 0.36, coat=0.4, coat_rough=0.25),
    'brass': make_mat('brass', (0.83, 0.62, 0.28), 0.24, metal=1.0),
    'felt': make_mat('felt_red', (0.22, 0.008, 0.014), 0.95, cull=False),
    'plate': make_mat('iron_plate_gold', (0.56, 0.38, 0.13), 0.45, metal=0.9, cull=False),
    'wood': make_mat('soundboard_spruce', (0.80, 0.60, 0.33), 0.5, coat=0.3, coat_rough=0.2, cull=False),
    'steel': make_mat('string_steel', (0.75, 0.76, 0.78), 0.3, metal=1.0),
    'copper': make_mat('string_copper', (0.72, 0.40, 0.22), 0.4, metal=1.0),
}


def wood_texture(mat):
    """Deka uchun protsedurali yog'och tolasi (numpy) — fayl yuklanmaydi."""
    try:
        import numpy as np
        W, H = 1024, 256
        rng = np.random.default_rng(7)
        x = np.linspace(0, 1, W)[None, :]
        y = np.linspace(0, 1, H)[:, None]
        wob = 0.004 * np.sin(2 * pi * (y * 1.5 + 0.3)) + 0.002 * np.sin(2 * pi * (y * 4.1))
        g = np.zeros((H, W))
        for f, a in ((60, 0.5), (143, 0.3), (310, 0.2)):
            g += a * np.sin(2 * pi * f * (x + wob) + rng.uniform(0, 6.28))
        col_noise = np.convolve(rng.normal(0, 1, W), np.ones(5) / 5, mode='same')[None, :]
        g = 0.5 + 0.35 * g + 0.12 * col_noise
        plank = (np.abs(((x * 12) % 1.0) - 0.5) > 0.49) * -0.25   # taxta choklari
        tone = 0.92 + 0.08 * np.sin(2 * pi * np.floor(x * 12) * 0.37)
        v = (0.80 + 0.22 * g + plank) * tone
        base = np.array([0.80, 0.60, 0.33])
        img_a = np.clip(v[:, :, None] * base[None, None, :], 0, 1)
        rgba = np.concatenate([img_a, np.ones((H, W, 1))], axis=2).astype(np.float32)
        img = bpy.data.images.new('soundboard_wood', W, H, alpha=False)
        img.pixels.foreach_set(rgba.ravel())
        path = os.path.join(tempfile.mkdtemp(prefix='piano3d_'), 'soundboard_wood.png')
        img.filepath_raw = path
        img.file_format = 'PNG'
        img.save()
        img2 = bpy.data.images.load(path)
        img2.pack()
        nt = mat.node_tree
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img2
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    except Exception as e:  # tekstura bo'lmasa ham model yig'iladi
        print('WARN: yog\'och teksturasi yasalmadi:', e)


wood_texture(MATS['wood'])

# ---------- geometriya yordamchilari ----------
ACC = {}   # material kaliti -> bmesh (statik qismlar material bo'yicha birlashtiriladi)


def acc(key):
    if key not in ACC:
        ACC[key] = bmesh.new()
    return ACC[key]


def emit(bm, key):
    bm.normal_update()
    tmp = bpy.data.meshes.new('tmp')
    bm.to_mesh(tmp)
    bm.free()
    acc(key).from_mesh(tmp)
    bpy.data.meshes.remove(tmp)


def bevel(bm, w, segs=2, min_angle=30):
    bm.normal_update()
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle() > radians(min_angle)]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=w, offset_type='OFFSET', segments=segs,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm


def box(x0, x1, y0, y1, z0, z1, bev=0.0, segs=2):
    bm = bmesh.new()
    M = Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ \
        Matrix.Diagonal((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=M)
    if bev:
        bevel(bm, bev, segs)
    return bm


def track(p0, p1):
    v = Vector(p1) - Vector(p0)
    M = Matrix.Translation((Vector(p0) + Vector(p1)) / 2) @ v.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    return M, v.length


def cyl(p0, p1, r, segs=8, caps=True, r2=None, bm=None):
    bm = bm or bmesh.new()
    M, L = track(p0, p1)
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=segs,
                          radius1=r, radius2=r if r2 is None else r2, depth=L, matrix=M)
    return bm


def bar(p0, p1, w, h, bev=0.0):
    M, L = track(p0, p1)
    bm = box(-w / 2, w / 2, -h / 2, h / 2, -L / 2, L / 2, bev)
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts[:])
    return bm


def dedupe(loop, eps=1e-6):
    out = []
    for p in loop:
        if not out or hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > eps:
            out.append((p[0], p[1]))
    if len(out) > 1 and hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) <= eps:
        out.pop()
    return out


def prism(loops, z0, z1):
    """Yopiq konturlar (birinchisi tashqi, qolganlari teshik) -> z0..z1 prizma."""
    bm = bmesh.new()
    edges = []
    for loop in loops:
        vs = [bm.verts.new((x, y, z1)) for x, y in dedupe(loop)]
        for i in range(len(vs)):
            edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=(0, 0, 1))
    top = bm.faces[:]
    bedges = [e for e in bm.edges if len(e.link_faces) == 1]
    low = {v: bm.verts.new((v.co.x, v.co.y, z0)) for v in bm.verts[:]}
    for f in top:
        bm.faces.new([low[v] for v in reversed(f.verts)])
    for e in bedges:
        a, b = e.verts
        bm.faces.new((a, b, low[b], low[a]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def normals2d(path):
    """Har nuqta uchun o'ng normal (soat strelkasi bo'yicha yo'lda — ichkariga)."""
    n = len(path)
    out = []
    for i in range(n):
        a, b = path[max(i - 1, 0)], path[min(i + 1, n - 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        l = hypot(tx, ty) or 1.0
        out.append((ty / l, -tx / l))
    return out


def offset(path, d):
    return [(p[0] + n[0] * d, p[1] + n[1] * d) for p, n in zip(path, normals2d(path))]


def sweep(path, profile):
    """Ochiq yo'l bo'ylab kesim (profile(i) -> [(d, z)...], d — o'ng normal bo'yicha)."""
    bm = bmesh.new()
    nrm = normals2d(path)
    rings = []
    for i, (p, n) in enumerate(zip(path, nrm)):
        rings.append([bm.verts.new((p[0] + n[0] * d, p[1] + n[1] * d, z)) for d, z in profile(i)])
    m = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(m):
            bm.faces.new((r0[j], r0[(j + 1) % m], r1[(j + 1) % m], r1[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def rect_profile(d0, d1, z0, z1):
    return lambda i: [(d0, z0), (d0, z1), (d1, z1), (d1, z0)]


def bez(p0, c1, c2, p1, n):
    out = []
    for k in range(1, n + 1):
        t = k / n
        a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
        out.append((a * p0[0] + b * c1[0] + c * c2[0] + d * p1[0], a * p0[1] + b * c1[1] + c * c2[1] + d * p1[1]))
    return out


def smoothstep(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def make_obj(name, mesh, mat, loc=(0, 0, 0), weighted=True):
    ob = bpy.data.objects.new(name, mesh)
    ob.location = loc
    COL.objects.link(ob)
    if weighted:
        try:
            m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
            m.keep_sharp = True
            m.weight = 100
        except Exception as e:
            print('WARN weighted normal:', e)
    return ob


def to_mesh(bm, name, mat):
    bm.normal_update()
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    try:
        me.set_sharp_from_angle(angle=SMOOTH)
    except Exception as e:
        print('WARN set_sharp_from_angle:', e)
    me.materials.append(mat)
    return me


# ---------- korpus konturi (yuqoridan, soat strelkasi bo'yicha: spine -> dum -> bentside) ----------
side_ys = [FRONT, FRONT + 0.004, -0.12, -0.07, -0.06, -0.05, -0.04, -0.03, -0.02, -0.01, 0.0, 0.2, 0.45, 0.55]
PATH = [(-HW, y) for y in side_ys] + [(-HW, y) for y in (0.9, 1.3, 1.7, 2.0, 2.30)]
PATH += bez((-HW, 2.30), (-HW, 2.50), (-0.62, 2.57), (-0.40, 2.57), 14)
PATH += bez((-0.40, 2.57), (-0.15, 2.57), (-0.015, 2.40), (0.02, 2.20), 14)
PATH += bez((0.02, 2.20), (0.08, 1.85), (0.22, 1.50), (0.45, 1.30), 18)
PATH += bez((0.45, 1.30), (0.62, 1.10), (HW, 0.95), (HW, 0.55), 16)
PATH += [(HW, y) for y in reversed(side_ys[:-1])]
NP = len(PATH)


def rim_profile(i):
    y = PATH[i][1]
    zt = ARM_TOP + (RIM_TOP - ARM_TOP) * smoothstep((y + 0.07) / 0.07)
    zb, t, r, c = RIM_BOT, RIM_T, 0.008, 0.0
    if i in (0, NP - 1):   # old uchlarda faska
        c = 0.004
    return [(r + c, zb + c), (0.3 * r + c, zb + 0.3 * r + c), (c, zb + r), (c, zt - r), (0.3 * r + c, zt - 0.3 * r - c), (r + c, zt - c),
            (t - r - c, zt - c), (t - 0.3 * r - c, zt - 0.3 * r - c), (t - c, zt - r), (t - c, zb + c)]


emit(sweep(PATH, rim_profile), 'lacquer')

INNER = offset(PATH, RIM_T - 0.002)
XI = HW - RIM_T + 0.002


def inner_loop(ymin):
    return [(-XI, ymin)] + [p for p in INNER if p[1] > ymin + 0.005] + [(XI, ymin)]


# taglik va klaviatura osti
emit(prism([offset(PATH, 0.02)], RIM_BOT, RIM_BOT + 0.025), 'satin')
emit(box(-XI, XI, FRONT + 0.004, 0.0, RIM_BOT + 0.02, -W_H - 0.002), 'satin')     # keybed
emit(box(-XI, XI, 0.03, 0.212, RIM_BOT + 0.02, 0.07), 'satin')                    # mexanika qopqog'i
emit(box(-XI, XI, FRONT - 0.003, -W_L - 0.003, RIM_BOT, -0.012, 0.007, 3), 'lacquer')  # key slip
emit(box(-HW + 0.002, HW - 0.002, FRONT - 0.007, FRONT + 0.004, RIM_BOT - 0.004, RIM_BOT + 0.022, 0.005, 3), 'lacquer')  # pastki old profil
for s in (-1, 1):   # yon bloklar (cheek)
    x0, x1 = sorted((s * (KB_HALF + 0.0012), s * XI))
    emit(box(x0, x1, -W_L - 0.003, 0.003, RIM_BOT + 0.02, 0.035, 0.008, 3), 'lacquer')
emit(box(-XI, XI, 0.0025, 0.030, -0.006, RIM_TOP - 0.002, 0.004), 'lacquer')      # fallboard
emit(box(-KB_HALF, KB_HALF, 0.0, 0.0022, -0.002, 0.0135), 'felt')                  # klavish ortidagi kigiz

# ---------- klavishlar ----------
KEY_MESH = {}


def white_mesh(pc, left, right):
    k = (pc, left, right)
    if k not in KEY_MESH:
        xl, xr = -W_W / 2, W_W / 2
        tl, tr = xl, xr
        gap = 0.0008
        if left:
            tl = -PITCH / 2 + BLACK_SHIFT[(pc - 1) % 12] + B_W / 2 + gap
        if right:
            tr = PITCH / 2 + BLACK_SHIFT[(pc + 1) % 12] - B_W / 2 - gap
        yh = -(W_L - W_HEAD)
        loop = [(xl, -W_L), (xr, -W_L), (xr, yh), (tr, yh), (tr, 0), (tl, 0), (tl, yh), (xl, yh)]
        bm = bevel(prism([loop], -W_H, 0.0), 0.0007, 2)
        KEY_MESH[k] = to_mesh(bm, 'key_white_%d_%d%d' % k, MATS['white'])
    return KEY_MESH[k]


def black_mesh():
    if 'b' not in KEY_MESH:
        bm = bmesh.new()
        hb, ht = B_W / 2, 0.0047
        vs = [bm.verts.new(c) for c in (
            (-hb, 0, B_BOT), (hb, 0, B_BOT), (hb, -B_L, B_BOT), (-hb, -B_L, B_BOT),
            (-ht, 0, B_TOP), (ht, 0, B_TOP), (ht, -B_L + 0.007, B_TOP), (-ht, -B_L + 0.007, B_TOP))]
        for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            bm.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bevel(bm, 0.0013, 2)
        KEY_MESH['b'] = to_mesh(bm, 'key_black', MATS['black'])
    return KEY_MESH['b']


wi = 0
x_first = -KB_HALF + PITCH / 2
for midi in range(21, 109):
    pc = midi % 12
    name = 'key_%03d' % midi
    if pc in BLACK_PC:
        x = x_first + (wi - 0.5) * PITCH + BLACK_SHIFT[pc]
        make_obj(name, black_mesh(), MATS['black'], (x, 0, 0))
    else:
        left = midi > 21 and (pc - 1) % 12 in BLACK_PC
        right = midi < 108 and (pc + 1) % 12 in BLACK_PC
        make_obj(name, white_mesh(pc, left, right), MATS['white'], (x_first + wi * PITCH, 0, 0))
        wi += 1

# ---------- ichki qism: deka, cho'yan rama, torlar ----------
def steel(n):   # 41..108: (agraffe, ko'prik, yo'nalish)
    u = (n - 41) / 67
    A = Vector((-0.33 + 0.93 * u, AGR_Y))
    Bp = Vector((A.x - 0.18 * (1 - u) ** 1.5, AGR_Y + 0.055 * exp(log(1.55 / 0.055) * (1 - u))))
    return A, Bp, (Bp - A).normalized()


def bass(n):    # 21..40 (ustidan diagonal o'tadi)
    u = (n - 21) / 19
    A = Vector((-0.60 + 0.255 * u, AGR_Y))
    E = Vector((-0.42 + 0.34 * u, 2.36 - 0.56 * u))
    d = (E - A).normalized()
    return A, E - 0.16 * d, d, E


def perp(d):
    return Vector((d.y, -d.x))


emit(prism([inner_loop(0.21)], Z_BOARD - 0.008, Z_BOARD), 'wood')

window = [(-0.66, AGR_Y + 0.005), (0.64, AGR_Y + 0.005)]
for n in range(108, 40, -1):
    A, Bp, d = steel(n)
    window.append(tuple(Bp + 0.03 * d + 0.012 * perp(d)))
wy = window[-1][1]
window += [(-0.60, wy + 0.01), (-0.66, wy - 0.05)]
A1, B1, d1, E1 = bass(21)
A2, B2, d2, E2 = bass(40)
bass_hole = [tuple(E1 - 0.24 * d1 - 0.03 * perp(d1)), tuple(E1 - 0.10 * d1 - 0.03 * perp(d1)),
             tuple(E2 - 0.10 * d2 + 0.03 * perp(d2)), tuple(E2 - 0.24 * d2 + 0.03 * perp(d2))]
holes = [[(cx + r * cos(a * 2 * pi / 20), cy + r * sin(a * 2 * pi / 20)) for a in range(20)]
         for cx, cy, r in ((0.45, 0.85, 0.06), (0.27, 1.12, 0.065), (0.10, 1.42, 0.065), (-0.02, 1.15, 0.05))]
emit(prism([inner_loop(0.21), window, bass_hole] + holes, Z_PLATE0, Z_PLATE1), 'plate')

# ko'priklar (yog'och) va kigiz tasmalar
steel_bridge = [tuple(steel(n)[1]) for n in range(41, 109)]
emit(sweep(steel_bridge, rect_profile(-0.013, 0.013, Z_BOARD, Z_STEEL - 0.0012)), 'wood')
emit(sweep([tuple(B1 - 0.02 * perp(d1)), tuple(B2 + 0.02 * perp(d2))],
           rect_profile(-0.016, 0.016, Z_BOARD, Z_BASS - 0.002)), 'wood')
emit(sweep([tuple(steel(n)[1] + 0.05 * steel(n)[2]) for n in range(41, 109)],
           rect_profile(-0.008, 0.008, Z_PLATE1 - 0.001, Z_PLATE1 + 0.0035)), 'felt')
emit(sweep([tuple(E1 - 0.05 * d1), tuple(E2 - 0.05 * d2)],
           rect_profile(-0.008, 0.008, Z_PLATE1 - 0.001, Z_PLATE1 + 0.0035)), 'felt')
emit(box(-0.63, 0.63, 0.385, 0.405, Z_PLATE1 - 0.001, Z_PLATE1 + 0.0035), 'felt')

STRUT_NOTES = (41, 58, 74, 90)
skip_damper = {n for s in STRUT_NOTES for n in (s - 1, s)}
steel_bm, copper_bm, brass_bm, lac_bm, white_bm = acc('steel'), acc('copper'), acc('brass'), acc('lacquer'), acc('white')


def add_note_strings(n):
    if n <= 40:
        A, Bp, d, E = bass(n)
        count, r, z, bm = (1 if n <= 28 else 2), (0.0022 if n <= 28 else 0.0016), Z_BASS, copper_bm
    else:
        A, Bp, d = steel(n)
        E = Bp + 0.07 * d
        count, r, z, bm = 3, 0.0007, Z_STEEL, steel_bm
    px = perp(d)
    for k in range(count):
        o = (k - (count - 1) / 2) * 0.0034
        a = Vector((A.x + o, A.y, z))
        e = Vector((E.x + px.x * o, E.y + px.y * o, z))
        pin = Vector((A.x + o * 1.1, 0.262 + 0.03 * k + 0.015 * (n % 2), Z_PLATE1 + 0.017))
        cyl(pin, a, min(r, 0.0012), 4, False, bm=bm)
        cyl(a, e, r, 4, False, bm=bm)
        cyl((pin.x, pin.y, Z_PLATE1 - 0.003), (pin.x, pin.y, Z_PLATE1 + 0.02), 0.0032, 6, bm=steel_bm)
        cyl((e.x, e.y, Z_PLATE1 - 0.003), (e.x, e.y, z + 0.003), 0.002, 5, bm=steel_bm)
    cyl((A.x, A.y - 0.004, Z_PLATE1 - 0.003), (A.x, A.y - 0.004, z + 0.004), 0.0045, 6, bm=brass_bm)   # agraffe
    if n <= 88 and n not in skip_damper:   # demper: kigiz + lak kallak
        c = Vector((A.x, A.y)) + d * 0.055
        ln = 0.022 if n > 70 else 0.03
        f = box(c.x - 0.005, c.x + 0.005, c.y - ln, c.y + ln, z + 0.001, z + 0.009)
        h = box(c.x - 0.0055, c.x + 0.0055, c.y - ln, c.y + ln, z + 0.009, z + 0.023, 0.002, 1)
        emit(f, 'white')
        emit(h, 'lacquer')


for n in range(21, 109):
    add_note_strings(n)

for n in STRUT_NOTES:   # cho'yan rama tirgaklari (torlar ustidan)
    A, Bp, d = steel(n)
    p0 = Vector((A.x - 0.007, 0.30, 0.123))
    e = Bp + 0.10 * d
    p1 = Vector((e.x - 0.007, e.y, 0.123))
    emit(bar(p0, p1, 0.028, 0.03, 0.006), 'plate')
    for p in (p0, p1):
        emit(cyl((p.x, p.y, Z_PLATE1 - 0.002), (p.x, p.y, 0.125), 0.02, 12, r2=0.014), 'plate')

# ---------- qopqoq (alohida node, origin = oshiq-moshiq o'qi) ----------
LID_OUT = offset(PATH, -0.006)
lid_loop = [(-HW - 0.006, 0.45)] + [p for p in LID_OUT if p[1] > 0.46] + [(HW + 0.006, 0.45)]
lid_bm = bevel(prism([[(x + HW, y) for x, y in lid_loop]], 0.0, LID_T), 0.008, 3)
flap = box(0.0, 2 * HW + 0.006, 0.452, 0.90, LID_T + 0.0005, 2 * LID_T + 0.0005, 0.008, 3)
tmp = bpy.data.meshes.new('tmp')
flap.to_mesh(tmp)
flap.free()
lid_bm.from_mesh(tmp)
bpy.data.meshes.remove(tmp)
HINGE = Vector((-HW, 0.0, RIM_TOP + 0.002))
lid = make_obj('lid', to_mesh(lid_bm, 'lid', MATS['lacquer']), MATS['lacquer'], HINGE)
lid.rotation_euler = (0.0, -LID_ANGLE, 0.0)

for y in (0.75, 1.35, 1.95):   # oshiq-moshiqlar: 3 bo'g'imli o'q + korpusdagi plastina
    for k in (-1, 0, 1):
        cyl((-HW - 0.005, y + k * 0.027 - 0.0125, RIM_TOP + 0.002), (-HW - 0.005, y + k * 0.027 + 0.0125, RIM_TOP + 0.002),
            0.006 if k == 0 else 0.0052, 10, bm=brass_bm)
    emit(box(-HW - 0.0025, -HW + 0.0005, y - 0.04, y + 0.04, RIM_TOP - 0.042, RIM_TOP - 0.006, 0.0008, 1), 'brass')
# qopqoq tirgagi
d_prop = 1.30
top = HINGE + Vector((d_prop * cos(LID_ANGLE), 0.80, d_prop * sin(LID_ANGLE)))
base = Vector((0.62, 0.80, RIM_TOP - 0.03))
emit(bar(base, top, 0.022, 0.016, 0.004), 'lacquer')
cyl(top - Vector((0, 0, 0.012)), top + Vector((0, 0, 0.002)), 0.016, 12, bm=brass_bm)
emit(box(0.59, 0.70, 0.77, 0.83, RIM_TOP - 0.05, RIM_TOP - 0.03, 0.003), 'lacquer')

# ---------- nota tokchasi ----------
for y0, y1 in ((0.034, 0.07), (0.165, 0.20)):
    emit(box(-XI, XI, y0, y1, RIM_TOP - 0.02, RIM_TOP, 0.004, 3), 'lacquer')
emit(box(-0.47, 0.47, 0.034, 0.20, RIM_TOP, RIM_TOP + 0.014, 0.005, 3), 'lacquer')
emit(box(-0.41, 0.41, 0.058, 0.10, RIM_TOP + 0.014, RIM_TOP + 0.026, 0.004, 3), 'lacquer')    # tokcha
emit(box(-0.41, 0.41, 0.058, 0.066, RIM_TOP + 0.024, RIM_TOP + 0.038, 0.0025, 2), 'lacquer')  # labi
emit(bar((0.0, 0.167, RIM_TOP + 0.166), (0.0, 0.192, RIM_TOP + 0.016), 0.03, 0.008, 0.002), 'lacquer')  # orqa tirgak
for s_ in (-1, 1):
    cyl((s_ * 0.30 - 0.025, 0.113, RIM_TOP + 0.016), (s_ * 0.30 + 0.025, 0.113, RIM_TOP + 0.016), 0.005, 10, bm=brass_bm)
dw, dh, dr = 0.42, 0.25, 0.035
arc = [(dw - dr + dr * cos(k * pi / 12), dh - dr + dr * sin(k * pi / 12)) for k in range(7)]
arch = [(x, dh + 0.03 * (1 - (x / (dw - dr)) ** 2)) for x in ((dw - dr) * (1 - 2 * k / 20) for k in range(1, 20))]
desk_loop = [(-dw, 0.0), (dw, 0.0)] + arc + arch + [(-x, z) for x, z in reversed(arc)]
desk_bm = bevel(prism([desk_loop], 0.0, 0.014), 0.005, 3, 40)
bmesh.ops.transform(desk_bm, matrix=Matrix.Rotation(radians(90), 4, 'X'), verts=desk_bm.verts[:])  # XY -> XZ
desk = make_obj('music_desk', to_mesh(desk_bm, 'music_desk', MATS['lacquer']), MATS['lacquer'],
                (0.0, 0.112, RIM_TOP + 0.014))
desk.rotation_euler = (radians(-18), 0.0, 0.0)

# ---------- oyoqlar va g'ildiraklar ----------
def leg(x, y):
    bm = bmesh.new()
    secs = [(RIM_BOT, 0.075), (-0.25, 0.075), (-0.262, 0.058), (-0.60, 0.042), (-0.61, 0.052), (-0.64, 0.052)]
    rings = [[bm.verts.new((x + sx * h, y + sy * h, z)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for z, h in secs]
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(4):
            bm.faces.new((r0[j], r0[(j + 1) % 4], r1[(j + 1) % 4], r1[j]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    emit(bevel(bm, 0.006, 2, 20), 'lacquer')
    wr = 0.03
    za = FLOOR + wr
    cyl((x, y, -0.655), (x, y, -0.64), 0.034, 16, bm=brass_bm)             # kosa
    cyl((x, y, za + 0.01), (x, y, -0.655), 0.012, 10, bm=brass_bm)        # o'q
    emit(box(x - 0.008, x + 0.008, y - 0.012, y + 0.03, za - 0.008, za + 0.02, 0.003), 'brass')   # vilka
    for s in (-1, 1):
        cyl((x + s * 0.009, y + 0.018, za), (x + s * 0.027, y + 0.018, za), wr, 20, bm=brass_bm)


leg(-0.60, 0.13)
leg(0.60, 0.13)
leg(-0.33, 2.26)

# ---------- lira va pedallar ----------
LY, PZ = 0.10, FLOOR + 0.07
emit(box(-0.15, 0.15, LY - 0.055, LY + 0.055, FLOOR + 0.032, FLOOR + 0.112, 0.012, 3), 'lacquer')   # pedal qutisi
emit(box(-0.165, 0.165, LY - 0.062, LY + 0.062, FLOOR + 0.112, FLOOR + 0.124, 0.004, 2), 'lacquer')  # ustki profil
emit(box(-0.19, 0.19, LY - 0.06, LY + 0.06, RIM_BOT - 0.045, RIM_BOT, 0.008, 3), 'lacquer')          # yuqori blok
ZL0, ZL1 = FLOOR + 0.12, RIM_BOT - 0.04
for s_ in (-1, 1):   # egri yog'och ustunlar (old ko'rinishda lira shakli)
    Lp, Rp = [], []
    for k in range(17):
        t = k / 16
        z = ZL0 + (ZL1 - ZL0) * t
        cx = 0.075 + 0.075 * t ** 1.6 + 0.018 * sin(pi * t)
        w = 0.021 + 0.012 * t - 0.006 * sin(pi * t)
        Lp.append((s_ * (cx - w), z))
        Rp.append((s_ * (cx + w), z))
    post = bevel(prism([Lp + Rp[::-1]], 0.0, 0.05), 0.007, 2, 40)
    bmesh.ops.transform(post, matrix=Matrix.Translation((0, LY + 0.025, 0)) @ Matrix.Rotation(radians(90), 4, 'X'),
                        verts=post.verts[:])
    emit(post, 'lacquer')
    emit(bar((s_ * 0.10, LY + 0.05, FLOOR + 0.10), (s_ * 0.10, 0.52, RIM_BOT + 0.005), 0.02, 0.02, 0.004), 'lacquer')  # orqa tirgak
for x in (-0.035, 0.0, 0.035):
    cyl((x, LY + 0.02, FLOOR + 0.12), (x, LY + 0.02, ZL1), 0.004, 6, bm=brass_bm)
emit(box(-0.12, 0.12, LY - 0.058, LY - 0.054, FLOOR + 0.046, FLOOR + 0.094, 0.001, 1), 'brass')

half = [(0.011, 0.0), (0.011, -0.09), (0.014, -0.115), (0.021, -0.14), (0.023, -0.16),
        (0.019, -0.178), (0.010, -0.188)]
pedal_loop = [(-x, y) for x, y in half] + [(0.0, -0.191)] + list(reversed(half))
pedal_mesh = to_mesh(bevel(prism([pedal_loop], -0.006, 0.006), 0.003, 2, 40), 'pedal', MATS['brass'])
for nm, x in (('soft', -0.065), ('sostenuto', 0.0), ('sustain', 0.065)):
    make_obj('pedal_' + nm, pedal_mesh, MATS['brass'], (x, LY + 0.03, PZ))

# ---------- statik qismlarni obyektga aylantirish ----------
for key, bm in ACC.items():
    me = to_mesh(bm, 'piano_' + key, MATS[key])
    if key == 'wood':   # yuqoridan proyeksiya UV
        uv = me.uv_layers.new(name='UVMap')
        for li, l in enumerate(me.loops):
            co = me.vertices[l.vertex_index].co
            uv.data[li].uv = ((co.x + HW) / (2 * HW), co.y / 2.7)
    make_obj('piano_' + key, me, MATS[key], weighted=key in ('lacquer', 'brass', 'plate'))

# ---------- statistika va eksport ----------
dg = bpy.context.evaluated_depsgraph_get()
tris = 0
for ob in COL.objects:
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    tris += len(me.loop_triangles)
    ev.to_mesh_clear()

OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False, export_animations=False,
                          export_tangents=False)

with open(OUT, 'rb') as fh:
    fh.read(12)
    ln, _ = struct.unpack('<II', fh.read(8))
    gltf = json.loads(fh.read(ln))
names = {n.get('name') for n in gltf['nodes']}
need = ['key_%03d' % m for m in range(21, 109)] + ['pedal_soft', 'pedal_sostenuto', 'pedal_sustain']
missing = [n for n in need if n not in names]
size_mb = OUT.stat().st_size / 1e6
print('PIANO_STATS', json.dumps({
    'triangles': tris, 'size_mb': round(size_mb, 2), 'materials': len(gltf.get('materials', [])),
    'nodes': len(gltf['nodes']), 'missing': missing,
    'extensions': gltf.get('extensionsUsed', []),
    'other_nodes': sorted(n for n in names if n and not n.startswith('key_'))}))
ok = not missing and tris <= 300000 and size_mb <= 15 and len(gltf.get('materials', [])) <= 12
print('PIANO_OK' if ok else 'PIANO_FAIL')
if not ok:
    sys.exit(1)
