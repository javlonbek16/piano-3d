# Pianinochi (royal oldida banketkada o'tirgan, rig'li odam) — to'liq protsedurali, tarmoqdan hech narsa olinmaydi.
# Ishga tushirish (repo ildizidan):
#   blender -b --python tools/blender/build_pianist.py
# Natija: public/models/pianist.glb; oxirida PIANIST_STATS {...} va PIANIST_OK / PIANIST_FAIL.
#
# Koordinatalar royal bilan bir xil (tools/blender/build_piano.py): Blender Z yuqoriga, glTF'da Y yuqoriga.
#   X — klaviatura bo'ylab (bass = -X), ijrochi -Y tomonda o'tirib +Y ga qaraydi (three: -Z ga).
#   Klavish yuzasi Z=0, old qirrasi Y=-0.15, pol Z=-0.72. Pianinochining o'ng tomoni = +X.
# Konvensiya: docs/pianist-animation.md §3 (suyak, empty, shape key va klip nomlari).
import bpy, bmesh, json, struct, sys
import numpy as np
from math import radians, sin, cos, pi, sqrt, atan2
from pathlib import Path
from mathutils import Vector, Matrix, Quaternion

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'models' / 'pianist.glb'

FLOOR = -0.72
CX = -0.05875           # key_060 (C4) markazi — ko'krak shu ro'parada
SEAT_TOP = -0.23        # banketka yuzasi (poldan 0.49)
BENCH_Y = -0.78
FPS = 30

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
COL = scene.collection


def V(x, y, z):
    """pianinochi markaziga nisbatan X (CX qo'shiladi)."""
    return np.array([CX + x, y, z], float)


def nrm(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def smooth(e0, e1, x):
    t = np.clip((np.asarray(x, float) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gauss(dx, dz, sx, sz):
    return np.exp(-(dx / sx) ** 2 - (dz / sz) ** 2)


# ---------- materiallar (≤10) ----------
def make_mat(name, color, rough, metal=0.0, sheen=0.0, coat=0.0, cull=True, spec=None, sheen_tint=None, sheen_rough=0.5):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    def setv(k, v):
        if k in b.inputs:
            b.inputs[k].default_value = v
    setv('Base Color', (*color, 1.0))
    setv('Roughness', rough)
    setv('Metallic', metal)
    if spec is not None:
        setv('Specular IOR Level', spec)          # KHR_materials_specular (mato — kam yaltiraydi)
    if sheen:
        setv('Sheen Weight', sheen)
        setv('Sheen Roughness', sheen_rough)
        if sheen_tint is not None:
            setv('Sheen Tint', (*sheen_tint, 1.0))
    if coat:
        setv('Coat Weight', coat)
        setv('Coat Roughness', 0.08)
    m.use_backface_culling = cull
    return m


# realizm 4 (30.12): jun pidjak (sheen, kam spekulyar), satin latskan/babochka, soch kartalari (MASK) + qosh bitta atlasda
MAT_NAMES = ['skin', 'suit', 'satin', 'black_gloss', 'shirt', 'hair', 'hair_card', 'eye_white', 'iris', 'leather']
MATS = {
    'skin': make_mat('pianist_skin', (0.70, 0.43, 0.32), 0.55, spec=0.45),
    'suit': make_mat('pianist_suit', (0.014, 0.014, 0.017), 0.86, spec=0.25, sheen=1.0, sheen_tint=(0.065, 0.065, 0.075), sheen_rough=0.55),
    'satin': make_mat('pianist_satin', (0.010, 0.010, 0.012), 0.30, spec=0.55, sheen=1.0, sheen_tint=(0.22, 0.22, 0.24), sheen_rough=0.30),
    'black_gloss': make_mat('pianist_black_gloss', (0.010, 0.010, 0.011), 0.22, coat=0.5),
    'shirt': make_mat('pianist_shirt', (0.80, 0.80, 0.78), 0.70, spec=0.35, sheen=0.6, sheen_tint=(0.5, 0.5, 0.5), sheen_rough=0.4),
    'hair': make_mat('pianist_hair', (0.035, 0.022, 0.014), 0.76, cull=False, spec=0.35),
    'hair_card': make_mat('pianist_hair_card', (0.035, 0.022, 0.014), 0.72, cull=False, spec=0.35),
    'eye_white': make_mat('pianist_eye_white', (0.78, 0.76, 0.72), 0.12),
    'iris': make_mat('pianist_iris', (0.040, 0.022, 0.012), 0.10),
    'leather': make_mat('bench_leather', (0.018, 0.016, 0.015), 0.42),
}
MI = {k: i for i, k in enumerate(MAT_NAMES)}
SKIN_RGB = np.array([0.62, 0.375, 0.27])


def skin_uses_vcol(mat):
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    ca = nt.nodes.new('ShaderNodeVertexColor')
    ca.layer_name = 'Color'
    nt.links.new(ca.outputs['Color'], b.inputs['Base Color'])


skin_uses_vcol(MATS['skin'])     # bake uchun; bake_look() keyin teksturaga almashtiradi
HAIR_REPEAT = 3.0


def hair_texture(mat, W=1024, H=256, seed=7):
    """soch tolalari: rang + normal xarita (numpy, tarmoqsiz)."""
    rng = np.random.default_rng(seed)
    u = np.linspace(0, 1, W, endpoint=False)[None, :]
    v = np.linspace(0, 1, H)[:, None]
    h = np.zeros((H, W))
    for _ in range(90):
        f = rng.integers(20, 260)
        ph = rng.random() * 2 * pi
        wob = rng.random() * 0.6
        h += np.sin(2 * pi * f * (u + wob * 0.004 * np.sin(2 * pi * v * rng.integers(1, 4) + ph)) + ph) / sqrt(f)
    h = (h - h.min()) / (h.max() - h.min())
    low = 0.5 + 0.5 * np.sin(2 * pi * (u * 7 + v * 0.6) + 1.3) * np.sin(2 * pi * u * 3 + 0.4)
    col = np.array([0.088, 0.062, 0.044]) * (0.45 + 0.9 * h[..., None]) * (0.8 + 0.35 * low[..., None])
    # soch chizig'i: qobiqning pastki ~9 % (UV v) tolalar bo'ylab siyraklashadi (MASK) — qattiq qirra yo'qoladi
    vu = 1.0 - v                                           # rgba[::-1] tufayli: UV v = 1 - v
    fine = np.zeros((1, W))
    for _ in range(40):
        fine = fine + np.sin(2 * pi * rng.integers(180, 420) * u + rng.random() * 2 * pi)
    fine = (fine - fine.min()) / (fine.max() - fine.min())
    edge = np.clip(vu / 0.06, 0, 1) ** 1.5 * (0.45 + 1.1 * fine)
    alpha = np.where(vu > 0.06, 1.0, np.clip(edge, 0, 1))
    rgba = np.concatenate([np.clip(col, 0, 1), alpha[..., None] * np.ones((H, W, 1))], 2)
    img = bpy.data.images.new('pianist_hair_color', W, H, alpha=True)
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())
    img.pack()
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    k = 1.1
    nx, ny, nz = -gx * k, -gy * k, np.ones_like(h)
    ln = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    nm = np.stack([nx / ln * 0.5 + 0.5, ny / ln * 0.5 + 0.5, nz / ln * 0.5 + 0.5, np.ones_like(h)], -1)
    img2 = bpy.data.images.new('pianist_hair_normal', W, H, is_data=True)
    try:
        img2.colorspace_settings.name = 'Non-Color'
    except Exception:
        pass
    img2.pixels.foreach_set(nm[::-1].astype(np.float32).ravel())
    img2.pack()
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t1 = nt.nodes.new('ShaderNodeTexImage')
    t1.image = img
    nt.links.new(t1.outputs['Color'], b.inputs['Base Color'])
    t2 = nt.nodes.new('ShaderNodeTexImage')
    t2.image = img2
    nt.nodes.remove(t2)                            # realizm 4: qobiq ustida kartalar — normal xarita kerak emas (GLB hajmi)
    bpy.data.images.remove(img2)
    lt = nt.nodes.new('ShaderNodeMath')            # glTF MASK
    lt.operation = 'LESS_THAN'
    lt.inputs[1].default_value = 0.5
    nt.links.new(t1.outputs['Alpha'], lt.inputs[0])
    inv = nt.nodes.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1.0
    nt.links.new(lt.outputs[0], inv.inputs[1])
    nt.links.new(inv.outputs[0], b.inputs['Alpha'])


hair_texture(MATS['hair'])


ATLAS_N = 1024
CARD_V0, BROW_V1 = 0.256, 0.246      # atlas: pastki chorak — qosh, qolgani — 4 ta soch tutami (ustun)


def _splat(acc, px, py, w):
    """bilinear nuqtalar (anti-alias chiziq uchun)."""
    H, W = acc.shape
    x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int)
    fx, fy = px - x0, py - y0
    for dx, dy, ww in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        xi, yi = x0 + dx, y0 + dy
        ok = (xi >= 0) & (xi < W) & (yi >= 0) & (yi < H)
        np.add.at(acc, (yi[ok], xi[ok]), (w * ww)[ok])


def hair_atlas(mat, seed=5):
    """soch kartalari va qosh uchun bitta RGBA atlas (numpy, tarmoqsiz).
    Qatorlar 0..255 — qosh (u: ichki uch -> dum), 256..1023 — 4 ustun soch tutami (v: ildiz -> uch)."""
    N = ATLAS_N
    rng = np.random.default_rng(seed)
    acc = np.zeros((N, N))
    lum = np.zeros((N, N))
    # --- soch tutamlari ---
    y_root, y_tip = CARD_V0 * (N - 1), N - 1.0
    cw = N / 4
    for c in range(4):
        centers = rng.normal(0, 0.16, 3)
        for _ in range(300):
            xr = float(np.clip(rng.normal(0, 0.17), -0.42, 0.42))
            Ls = 0.50 + 0.50 * rng.random() ** 0.6
            t0 = rng.random() * 0.06
            xc = float(np.clip(rng.choice(centers) + rng.normal(0, 0.04), -0.38, 0.38))
            ph, fq = rng.random() * 2 * pi, 1.0 + 2.0 * rng.random()
            t = np.linspace(t0, Ls, 900)
            k = smooth(0.25 * Ls, Ls, t)
            x = xr + (xc - xr) * 0.65 * k + 0.012 * np.sin(2 * pi * fq * t + ph)
            px = (c + 0.5 + x) * cw
            py = y_root + t * (y_tip - y_root)
            a = 0.55 * smooth(Ls, 0.70 * Ls, t) * (0.35 + 0.65 * smooth(0.0, 0.10, t))
            br = 0.65 + 0.7 * rng.random()
            _splat(acc, px, py, a)
            _splat(lum, px, py, a * br)
    # --- qosh ---
    Hb = int(BROW_V1 * (N - 1))
    yy, xx = np.mgrid[0:Hb, 0:N]
    bacc = np.zeros((Hb, N))

    def shape(u):
        th = 0.70 - 0.42 * u ** 1.3
        vc = 0.48 + 0.05 * np.sin(np.pi * np.clip(u * 1.25, 0, 1))
        return th, vc
    for _ in range(2600):
        u0 = rng.random() ** 0.85
        th, vc = shape(u0)
        v0 = vc + (rng.random() - 0.5) * th * 0.95
        ang = radians(68 - 60 * min(u0 * 1.4, 1.0) + rng.normal(0, 8))
        ln = (0.05 + 0.04 * rng.random()) * (1 - 0.5 * u0)
        tt = np.linspace(0, 1, 24)
        px = (u0 + cos(ang) * ln * 0.25 * tt) * (N - 1)
        py = (v0 + sin(ang) * ln * tt) * (Hb - 1)
        _splat(bacc, px, py, 0.55 * (1 - 0.35 * tt))
    k1 = np.exp(-np.arange(-3, 4) ** 2 / 2.0)
    k1 /= k1.sum()
    for ax_ in (0, 1):
        bacc = np.apply_along_axis(lambda r: np.convolve(r, k1, mode='same'), ax_, bacc)
    u = xx / (N - 1)
    v = yy / (Hb - 1)
    th, vc = shape(u)
    edge = smooth(th / 2 + 0.06, th / 2 - 0.08, np.abs(v - vc)) * smooth(0.0, 0.06, u) * smooth(1.0, 0.86, u)
    acc[:Hb] = np.clip(bacc * 1.05, 0, 1) * edge
    lum[:Hb] = acc[:Hb] * 1.5
    alpha = np.clip(acc * 1.6, 0, 1)
    br = np.where(acc > 1e-4, lum / np.maximum(acc, 1e-4), 1.0)
    br = np.round(br * 8) / 8                                   # 8 pog'ona — PNG siqilishi uchun
    base = np.array([0.112, 0.080, 0.058])                     # sRGB, to'q jigarrang
    col = base * np.clip(br, 0.5, 1.6)[..., None]
    rgba = np.concatenate([np.clip(col, 0, 1), alpha[..., None]], 2)
    img = bpy.data.images.new('pianist_hair_atlas', N, N, alpha=True)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())     # qator 0 = past (v=0)
    img.pack()
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t1 = nt.nodes.new('ShaderNodeTexImage')
    t1.image = img
    nt.links.new(t1.outputs['Color'], b.inputs['Base Color'])
    lt = nt.nodes.new('ShaderNodeMath')            # glTF MASK: 1 - (alpha < cutoff)
    lt.operation = 'LESS_THAN'
    lt.inputs[1].default_value = 0.40
    nt.links.new(t1.outputs['Alpha'], lt.inputs[0])
    inv = nt.nodes.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1.0
    nt.links.new(lt.outputs[0], inv.inputs[1])
    nt.links.new(inv.outputs[0], b.inputs['Alpha'])


hair_atlas(MATS['hair_card'])


# ---------- geometriya yig'uvchi ----------
class Acc:
    def __init__(self):
        self.v, self.f, self.m, self.w = [], [], [], []
        self.fc = []           # yuz bo'yicha rang (None — material bo'yicha standart)
        self.uv = None
        self.col = None
        self.cn = None          # (boshlanish, normallar) — maxsus vertex normallari
        self.uvl = []           # vertex bo'yicha UV (add(uv=...)); self.uv berilmasa shu ishlatiladi

    def add(self, verts, faces, mats, weights, fcol=None, uv=None):
        o = len(self.v)
        self.uvl += [tuple(map(float, q)) for q in uv] if uv is not None else [(0.0, 0.0)] * len(verts)
        verts = [tuple(map(float, p)) for p in verts]
        assert len(weights) == len(verts)
        self.v += verts
        self.f += [tuple(int(i) + o for i in f) for f in faces]
        if isinstance(mats, str):
            mats = [mats] * len(faces)
        self.m += list(mats)
        self.w += list(weights)
        self.fc += list(fcol) if fcol is not None else [None] * len(faces)
        return o


def catmull(ctrl, nseg):
    P = np.asarray(ctrl, float)
    K = len(P)
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out, idx = [], []
    for i in range(K - 1):
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        n = nseg[i] if hasattr(nseg, '__len__') else nseg
        idx.append(len(out))
        for j in range(n):
            t = j / n
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    idx.append(len(out))
    out.append(P[-1])
    return np.array(out), idx       # idx[k] = k-nazorat nuqtasining stansiya raqami


def rot_between(a, b):
    a, b = nrm(a), nrm(b)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1.0 / (1.0 + c))


def frames(C, up0):
    N = len(C)
    T = np.zeros_like(C)
    for i in range(N):
        a, b = C[max(i - 1, 0)], C[min(i + 1, N - 1)]
        T[i] = nrm(b - a)
    U = np.zeros_like(C)
    u = nrm(np.asarray(up0, float) - np.dot(up0, T[0]) * T[0])
    for i in range(N):
        if i > 0:
            u = rot_between(T[i - 1], T[i]) @ u
            u = nrm(u - np.dot(u, T[i]) * T[i])
        U[i] = u
    S = np.cross(U, T)
    return T, U, S


def sect(M, a, up, dn=None, a_neg=None, n=2.0, ny=None, phase=0.0):
    dn = up if dn is None else dn
    a_neg = a if a_neg is None else a_neg
    ny = n if ny is None else ny
    phi = np.linspace(0, 2 * pi, M, endpoint=False) + phase
    c, s = np.cos(phi), np.sin(phi)
    x = np.sign(c) * np.abs(c) ** (2 / n) * np.where(c >= 0, a, a_neg)
    y = np.sign(s) * np.abs(s) ** (2 / ny) * np.where(s >= 0, up, dn)
    return np.stack([x, y], 1)


def loft(C, U, S, secs, cap0=True, cap1=True):
    """C (N,3) markazlar, U/S ramka, secs (N,M,2) -> (S, U) tekisligida kesim. Normal tashqariga."""
    N, M = len(C), len(secs[0])
    verts, faces, st = [], [], []
    for i in range(N):
        for k in range(M):
            verts.append(C[i] + secs[i][k][0] * S[i] + secs[i][k][1] * U[i])
            st.append(i)
    for i in range(N - 1):
        for k in range(M):
            k1 = (k + 1) % M
            faces.append((i * M + k, i * M + k1, (i + 1) * M + k1, (i + 1) * M + k))
    if cap0:
        verts.append(C[0]); st.append(0)
        c = len(verts) - 1
        for k in range(M):
            faces.append((c, (k + 1) % M, k))
    if cap1:
        verts.append(C[-1]); st.append(N - 1)
        c = len(verts) - 1
        o = (N - 1) * M
        for k in range(M):
            faces.append((c, o + k, o + (k + 1) % M))
    return np.array(verts), faces, np.array(st)


def chain_w(s, bones, cuts):
    """s — yoy uzunligi; cuts — [(s_joint, yarim_kenglik)], bones — len(cuts)+1."""
    for j, (c, h) in enumerate(cuts):
        if s < c - h:
            return {bones[j]: 1.0}
        if s <= c + h:
            t = float(smooth(0, 1, (s - c + h) / (2 * h)))
            return {bones[j]: 1 - t, bones[j + 1]: t}
    return {bones[-1]: 1.0}


def arclen(C):
    d = np.linalg.norm(np.diff(C, axis=0), axis=1)
    return np.concatenate([[0], np.cumsum(d)])


def radial_disp(verts, C, st, fn):
    """loft uchlarini markazdan radial yo'nalishda fn(i, rn) metrga suradi (burmalar)."""
    out = np.array(verts, float)
    for i in range(len(out)):
        rad = out[i] - C[st[i]]
        L = np.linalg.norm(rad)
        if L < 1e-6:
            continue
        rn = rad / L
        out[i] = out[i] + rn * fn(i, rn)
    return out


BODY, HEAD = Acc(), Acc()
J = {}          # suyak bo'g'inlari (world)

# ================= SKELET NUQTALARI =================
LEAN = radians(12)
SP_D = np.array([0, sin(LEAN), cos(LEAN)])            # umurtqa yo'nalishi
SP_F = np.array([0, cos(LEAN), -sin(LEAN)])           # tana oldi
HIPS = V(0, -0.70, -0.135)


def spine(t):
    return HIPS + SP_D * t


J['root'] = V(0, -0.70, FLOOR)
J['hips'] = spine(0.0)
J['spine_01'] = spine(0.10)
J['spine_02'] = spine(0.20)
J['chest'] = spine(0.31)
J['neck'] = spine(0.56)
NECK_D = nrm([0, sin(radians(22)), cos(radians(22))])
J['head'] = J['neck'] + NECK_D * 0.10                 # atlas
HEAD_PITCH = radians(-24)                              # klavishlarga qaraydi
HR = np.array(Matrix.Rotation(HEAD_PITCH, 3, 'X'))
HEAD_T = J['head'] + HR @ np.array([0, 0.012, 0.0])


def H2W(p):
    return HEAD_T + HR @ np.asarray(p, float)


SIDES = (('R', 1.0), ('L', -1.0))
for sd, sg in SIDES:
    J['clavicle_' + sd] = spine(0.50) + SP_F * 0.045 + np.array([sg * 0.025, 0, 0])
    J['upperarm_' + sd] = V(sg * 0.185, -0.585, 0.36)
    J['forearm_' + sd] = V(sg * 0.245, -0.515, 0.08)
    J['hand_' + sd] = V(sg * 0.170, -0.262, 0.068)
    J['thigh_' + sd] = V(sg * 0.092, -0.665, -0.14)
    J['calf_' + sd] = V(sg * 0.130, -0.245, -0.19)


# ================= TANA (pidjak) =================
TORSO_ROWS = np.array([  # t, yarim_en, old, orqa, n
    (-0.100, 0.140, 0.075, 0.090, 2.2),
    (-0.085, 0.163, 0.098, 0.118, 2.4),
    (-0.040, 0.176, 0.108, 0.128, 2.5),
    (0.040, 0.171, 0.104, 0.114, 2.5),
    (0.130, 0.158, 0.104, 0.098, 2.4),
    (0.220, 0.164, 0.114, 0.098, 2.4),
    (0.310, 0.176, 0.124, 0.103, 2.4),
    (0.400, 0.192, 0.120, 0.104, 2.6),
    (0.465, 0.214, 0.104, 0.100, 3.0),
    (0.505, 0.222, 0.092, 0.092, 3.4),
    (0.535, 0.205, 0.078, 0.080, 3.2),
    (0.555, 0.160, 0.066, 0.070, 2.6),
    (0.572, 0.098, 0.060, 0.062, 2.2),
    (0.582, 0.070, 0.050, 0.052, 2.0),
])
TORSO_SAMP, _ = catmull(TORSO_ROWS, [2, 4, 6, 6, 5, 4, 4, 3, 2, 2, 2, 2, 2])


def torso_w(p):
    rel = p - HIPS
    t, x = float(rel @ SP_D), float(rel[0])
    w = chain_w(t, ['hips', 'spine_01', 'spine_02', 'chest'], [(0.10, 0.035), (0.20, 0.035), (0.31, 0.04)])
    sg = 'R' if x > 0 else 'L'
    wc = float(smooth(0.10, 0.18, abs(x))) * float(smooth(0.38, 0.47, t))
    wu = float(smooth(0.18, 0.22, abs(x))) * float(smooth(0.44, 0.50, t)) * 0.35
    out = {b: v * (1 - wc) for b, v in w.items()}
    out['clavicle_' + sg] = out.get('clavicle_' + sg, 0) + wc * (1 - wu)
    if wc * wu > 0:
        out['upperarm_' + sg] = wc * wu
    return out


def torso_front(t, x, off=0.0):
    """pidjak old yuzasidagi nuqta (t — umurtqa bo'ylab, x — yon), normal bo'yicha off."""
    S = TORSO_SAMP
    a, f, n = (np.interp(t, S[:, 0], S[:, i]) for i in (1, 2, 4))
    def pt(t_, x_):
        a_, f_, n_ = (np.interp(t_, S[:, 0], S[:, i]) for i in (1, 2, 4))
        xr = min(abs(x_) / a_, 0.999)
        y = f_ * (1 - xr ** n_) ** (1 / n_)
        return spine(t_) + np.array([x_, 0, 0]) + SP_F * y
    p = pt(t, x)
    e = 1e-3
    dt = pt(t + e, x) - pt(t - e, x)
    dx = pt(t, x + e) - pt(t, x - e)
    nn = nrm(np.cross(dx, dt))
    if nn @ SP_F < 0:
        nn = -nn
    return p + nn * off


def v_half(t):
    w = 0.010 + 0.075 * float(np.clip((t - 0.175) / 0.325, 0, 1))
    return w - 0.022 * float(smooth(0.515, 0.575, t))


def lapel_w(t):
    return 0.030 + 0.030 * float(smooth(0.22, 0.42, t)) - 0.045 * float(smooth(0.44, 0.555, t))


def grid_patch(rows, cols, fn, mat, wfn):
    verts = [fn(r, c) for r in rows for c in cols]
    nc = len(cols)
    faces = [(i * nc + k, i * nc + k + 1, (i + 1) * nc + k + 1, (i + 1) * nc + k)
             for i in range(len(rows) - 1) for k in range(nc - 1)]
    # normal tashqariga bo'lishini tekshirish
    a, b, c = (np.asarray(verts[j]) for j in faces[0][:3])
    nf = np.cross(b - a, c - a)
    if nf @ SP_F < 0:
        faces = [tuple(reversed(f)) for f in faces]
    BODY.add(verts, faces, mat, [wfn(np.asarray(v)) for v in verts])


def torso():
    samp = TORSO_SAMP
    C = np.array([spine(t) for t in samp[:, 0]])
    T = np.tile(SP_D, (len(C), 1))
    U = np.tile(SP_F, (len(C), 1))
    S = np.cross(U, T)
    secs = [sect(36, r[1], r[2], r[3], n=r[4], phase=-pi / 2) for r in samp]
    verts, faces, st = loft(C, U, S, secs)
    tv = samp[:, 0]

    # burmalar: tugmadan yonga tortilgan diagonal chiziqlar, o'tirganda bel orqasida gorizontal yig'ilish,
    # qo'ltiq ostida yengil tortilish
    def torso_fold(i, rn):
        p = verts[i]
        t = tv[st[i]]
        x = float(p[0] - CX)
        fr = float(rn @ SP_F)
        d = 0.0
        if fr > 0:
            dt, ax = t - 0.150, abs(x)
            rr = sqrt(dt * dt + ax * ax)
            ang = atan2(dt, ax + 1e-6)
            w = float(smooth(0.025, 0.05, rr)) * float(smooth(0.16, 0.08, rr)) * fr * float(smooth(-0.5, 0.2, ang)) * float(smooth(1.1, 0.6, ang))
            d += -0.0045 * w * (0.5 + 0.5 * cos(ang * 9.0 + 0.6))
            d += -0.0018 * float(smooth(0.0, 0.03, ax)) * float(np.exp(-((t - 0.06) / 0.035) ** 2)) * fr * (0.5 + 0.5 * cos(2 * pi * t / 0.045 + 7 * ax))
        if fr < 0.1:
            wb = float(smooth(0.1, -0.5, fr)) * float(np.exp(-((t - 0.05) / 0.07) ** 2))
            d += 0.0026 * wb * sin(2 * pi * t / 0.042 + 6.0 * x)
        ws = float(smooth(0.13, 0.17, abs(x))) * float(np.exp(-((t - 0.40) / 0.06) ** 2)) * (1 - abs(fr))
        d += 0.0015 * ws * sin(2 * pi * t / 0.05 + 2.0)
        return d
    verts = radial_disp(verts, C, st, torso_fold)
    BODY.add(verts, faces, 'suit', [torso_w(p) for p in verts])
    # oq ko'ylak paneli (V ichida)
    ts = np.linspace(0.165, 0.552, 20)
    us = np.linspace(-1, 1, 11)
    grid_patch(ts, us, lambda t, u: torso_front(t, u * (v_half(t) + 0.012), 0.0016), 'shirt', torso_w)
    # latskanlar (atlas): ichki qirra qalinligi bilan
    tl = np.linspace(0.168, 0.545, 20)
    for sg in (1, -1):
        prof = [(0.0, 0.0018), (0.0, 0.0050), (0.25, 0.0056), (0.65, 0.0052), (1.0, 0.0046), (1.0, 0.0008)]
        def fn(t, j, sg=sg):
            q, off = prof[j]
            return torso_front(t, sg * (v_half(t) + q * lapel_w(t) + (0.0006 if j == 0 else 0)), off)
        verts = [fn(t, j) for t in tl for j in range(len(prof))]
        nc = len(prof)
        faces = [(i * nc + k, i * nc + k + 1, (i + 1) * nc + k + 1, (i + 1) * nc + k)
                 for i in range(len(tl) - 1) for k in range(nc - 1)]
        a, b, c = (np.asarray(verts[j]) for j in faces[nc][:3])
        mid = np.asarray(verts[nc + 2])
        nf = np.cross(b - a, c - a)
        if nf @ (mid - spine(tl[1])) < 0:
            faces = [tuple(reversed(f)) for f in faces]
        BODY.add(verts, faces, 'satin', [torso_w(np.asarray(v)) for v in verts])
    # tugma va ko'ylak tugmachalari
    for t, off, r, m in ((0.150, 0.004, 0.0085, 'black_gloss'), (0.30, 0.0030, 0.0035, 'black_gloss'),
                         (0.37, 0.0030, 0.0035, 'black_gloss'), (0.44, 0.0030, 0.0035, 'black_gloss')):
        c = torso_front(t, 0.0, off)
        nn = nrm(c - torso_front(t, 0.0, 0.0))
        P = np.array([c - nn * r * 0.6, c, c + nn * r * 0.35])
        Tt = np.tile(nn, (3, 1))
        Uu = np.tile(SP_D, (3, 1))
        Ss = np.cross(Uu, Tt)
        v, f, st = loft(P, Uu, Ss, [sect(10, r, r), sect(10, r, r), sect(10, r * 0.75, r * 0.75)])
        BODY.add(v, f, m, [torso_w(p) for p in v])


# ================= QO'LLAR (yeng, manjet, kaft, barmoqlar) =================
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']


def arm(sd, sg):
    S0, E, Wr = J['upperarm_' + sd], J['forearm_' + sd], J['hand_' + sd]
    ctrl = [
        (*V(sg * 0.120, -0.585, 0.352), 0.055),
        (*S0, 0.061),
        (*(S0 + (E - S0) * 0.45 + np.array([sg * 0.012, 0, 0])), 0.053),
        (*(E + np.array([sg * 0.004, -0.004, 0.012])), 0.048),
        (*(E + (Wr - E) * 0.30 + np.array([sg * 0.006, 0, 0.004])), 0.045),
        (*(E + (Wr - E) * 0.86), 0.039),
    ]
    C, idx = catmull(np.array(ctrl), [2, 4, 5, 12, 9])
    r = C[:, 3]
    C = C[:, :3]
    T, U, Sx = frames(C, [0, 1, 0])
    M = 20
    secs = [sect(M, ri, ri) for ri in r]
    verts, faces, st = loft(C, U, Sx, secs)
    s = arclen(C)
    sS, sE = s[idx[1]], s[idx[3]]
    s_end = s[-1]
    # burmalar: tirsak bukilmasida V-shaklli, bilakda manjet ustida yig'ilish, qo'ltiqda diagonal
    crook = nrm((S0 - E) + (Wr - E))
    side_ax = nrm(np.cross(crook, nrm(Wr - S0)))
    rng = np.random.default_rng(11 if sg > 0 else 23)
    ph_f = rng.random(3) * 2 * pi

    def arm_fold(i, rn):
        si = s[st[i]]
        dc = float(rn @ crook)
        sd_ = float(rn @ side_ax)
        w = float(smooth(-0.25, 0.70, dc)) * float(np.exp(-((si - sE) / 0.075) ** 2))
        rip = 0.5 + 0.5 * cos(2 * pi * (si - sE) / 0.042 + 2.4 * abs(sd_) + ph_f[0])
        d = -0.0065 * w * rip + 0.0020 * w
        w2 = float(smooth(s_end - 0.15, s_end - 0.07, si)) * float(smooth(s_end, s_end - 0.03, si))
        d += 0.0028 * w2 * sin(2 * pi * si / 0.045 + 2.2 * atan2(sd_, dc) + ph_f[1])
        w3 = float(np.exp(-((si - sS - 0.07) / 0.05) ** 2)) * float(smooth(0.2, 0.9, dc))
        d += 0.0028 * w3 * sin(2 * pi * si / 0.040 + 3.0 * sd_ + ph_f[2])
        return d
    verts = radial_disp(verts, C, st, arm_fold)
    W = [chain_w(s[i], ['clavicle_' + sd, 'upperarm_' + sd, 'forearm_' + sd], [(sS, 0.03), (sE, 0.035)])
         for i in st]
    BODY.add(verts, faces, 'suit', W)
    # manjet (oq)
    d = nrm(Wr - E)
    C2 = np.array([Wr - d * 0.050, Wr - d * 0.030, Wr - d * 0.012, Wr - d * 0.006])
    T2, U2, S2 = frames(C2, [0, 0, 1])
    secs2 = [sect(14, r_, r_) for r_ in (0.033, 0.034, 0.033, 0.031)]
    v2, f2, st2 = loft(C2, U2, S2, secs2)
    BODY.add(v2, f2, 'shirt', [{'forearm_' + sd: 1.0}] * len(v2))


def hand(sd, sg):
    """Kaft pastga, barmoqlar bukilgan (pianino holati). Hand ramkasi: f oldinga, u orqa (dorsal), s bosh barmoq tomonga."""
    Wr = J['hand_' + sd]
    f = nrm([-sg * 0.16, 1.0, -0.10])
    u = nrm(np.cross(np.cross(f, [0, 0, 1]), f))
    if u[2] < 0:
        u = -u
    s_thumb = nrm(np.cross(u, f)) if sg > 0 else nrm(np.cross(f, u))
    # bosh barmoq tomoni: R uchun -X, L uchun +X
    if np.sign(s_thumb[0]) != -sg:
        s_thumb = -s_thumb
    J['_hf_' + sd], J['_hu_' + sd], J['_hs_' + sd] = f, u, s_thumb

    def H(a, b, c):
        return Wr + f * a + s_thumb * b + u * c

    # kaft
    ctrl = [(*H(-0.020, 0.002, 0.0), 0.024, 0.011, 0.012),
            (*H(0.010, 0.001, 0.0), 0.031, 0.013, 0.014),
            (*H(0.050, -0.001, 0.003), 0.042, 0.013, 0.015),
            (*H(0.082, -0.003, 0.004), 0.045, 0.011, 0.013),
            (*H(0.096, -0.003, 0.002), 0.042, 0.008, 0.009)]
    C, idx = catmull(np.array(ctrl), [3, 5, 5, 2])
    P = C[:, :3]
    Tt = np.tile(f, (len(P), 1))
    Uu = np.tile(u, (len(P), 1))
    Ss = np.cross(Uu, Tt)
    pos_is_thumb = float(Ss[0] @ s_thumb) > 0
    secs = []
    for j, c in enumerate(C):
        th = c[3] + 0.010 * float(smooth(0.0, 0.3, j / (len(C) - 1))) * float(smooth(0.85, 0.45, j / (len(C) - 1)))
        a_p, a_n = (th, c[3]) if pos_is_thumb else (c[3], th)
        secs.append(sect(32, a_p, c[4], c[5] + 0.003 * (th - c[3]) / 0.01, a_neg=a_n, n=2.6))
    verts, faces, st = loft(P, Uu, Ss, secs)
    s = arclen(P)
    # kaft orqasi: MCP bo'g'imlari (do'mbog'lar) va pay (tendon) qirralari
    bases = {'index': (0.090, 0.028), 'middle': (0.094, 0.006), 'ring': (0.090, -0.016), 'pinky': (0.081, -0.036)}

    def dorsal(i, rn):
        p = verts[i] - Wr
        a_, b_ = float(p @ f), float(p @ s_thumb)
        wd = float(smooth(0.15, 0.65, float(rn @ u)))
        if wd <= 0:
            return 0.0
        d = 0.0
        for fn_, (fw, lt) in bases.items():
            ka, kb = fw - 0.006, lt
            d += 0.0024 * np.exp(-((a_ - ka) ** 2 + (b_ - kb) ** 2) / 0.0070 ** 2)
            wa, wb = 0.000, lt * 0.30                       # bilakdagi boshlanish
            t = np.clip(((a_ - wa) * (ka - wa) + (b_ - wb) * (kb - wb)) / ((ka - wa) ** 2 + (kb - wb) ** 2), 0, 1)
            dd = np.hypot(a_ - (wa + t * (ka - wa)), b_ - (wb + t * (kb - wb)))
            d += 0.0007 * np.exp(-(dd / 0.0032) ** 2) * float(smooth(0.05, 0.35, t)) * float(smooth(1.0, 0.80, t))
        return d * wd
    verts = radial_disp(verts, P, st, dorsal)
    W = [chain_w(s[i], ['forearm_' + sd, 'hand_' + sd], [(s[idx[1]], 0.014)]) for i in st]
    BODY.add(verts, faces, 'skin', W)
    J['hand_end_' + sd] = H(0.095, -0.006, 0.004)

    # barmoqlar: (yon siljish, oldinga, uzunliklar, bukilish burchaklari MCP/PIP/DIP, radius, yoyilish)
    spec = {
        # realizm 4b: kaft kengroq, jimjiloq +9 % va ko'proq yoyilgan (bir qo'lda nona ~190 mm — frontend so'rovi)
        'index': (0.028, 0.090, (0.042, 0.025, 0.020), (12, 50, 28), 0.0088, 5),
        'middle': (0.006, 0.094, (0.046, 0.028, 0.021), (12, 52, 28), 0.0091, 0),
        'ring': (-0.016, 0.090, (0.044, 0.027, 0.021), (12, 52, 28), 0.0087, -5),
        'pinky': (-0.036, 0.081, (0.037, 0.022, 0.0195), (14, 48, 26), 0.0078, -12),
    }
    for fn, (lat, fwd, L, ang, rad, spread) in spec.items():
        base = H(fwd, lat, 0.006)
        fd = nrm(f * cos(radians(spread)) + s_thumb * sin(radians(spread)))
        side_ax = nrm(np.cross(fd, u))
        pts = [base]
        d = fd
        acc_ang = 0
        for Li, a in zip(L, ang):
            acc_ang += a
            Rm = np.array(Matrix.Rotation(radians(a), 3, Vector(side_ax)))
            d = Rm @ d
            pts.append(pts[-1] + d * Li)
        # bukish yo'nalishi pastga ekanini tekshirish
        if pts[-1][2] > pts[1][2]:
            pts = [base]
            d = fd
            for Li, a in zip(L, ang):
                Rm = np.array(Matrix.Rotation(radians(-a), 3, Vector(side_ax)))
                d = Rm @ d
                pts.append(pts[-1] + d * Li)
        mcp, pip, dip, tip = pts
        J[fn + '_01_' + sd], J[fn + '_02_' + sd], J[fn + '_03_' + sd] = mcp, pip, dip
        J['_tipc_' + fn + '_' + sd] = tip
        finger_tube(sd, fn, [mcp - fd * 0.016, mcp, pip, dip, tip], [rad * 1.02, rad * 1.04, rad * 0.94, rad * 0.86, rad * 0.80],
                    u, ['hand_' + sd, fn + '_01_' + sd, fn + '_02_' + sd, fn + '_03_' + sd])

    # bosh barmoq: CMC -> MCP -> IP -> uch
    # IK (oktavaga yetish) uchun: CMC oldinroq va kaft tomonda, falangalar uzunroq (30.12, frontend so'rovi)
    # realizm 4b: bosh barmoq +8 %, abduksiya kengroq (oraliq uchun)
    cmc = H(0.022, 0.018, -0.012)
    d0 = nrm(f * 0.70 + s_thumb * 0.62 - u * 0.30)
    mcp = cmc + d0 * 0.047
    d1 = nrm(f * 0.86 + s_thumb * 0.30 - u * 0.36)
    ip = mcp + d1 * 0.036
    d2 = nrm(f * 0.80 + s_thumb * 0.12 - u * 0.60)
    tip = ip + d2 * 0.029
    J['thumb_01_' + sd], J['thumb_02_' + sd], J['thumb_03_' + sd] = cmc, mcp, ip
    J['_tipc_thumb_' + sd] = tip
    up_t = nrm(np.cross(d1, s_thumb)) if sg > 0 else nrm(np.cross(s_thumb, d1))
    if np.dot(up_t, u) < 0:
        up_t = -up_t
    finger_tube(sd, 'thumb', [cmc - d0 * 0.012, cmc, mcp, ip, tip], [0.0160, 0.0150, 0.0110, 0.0100, 0.0090],
                up_t, ['hand_' + sd, 'thumb_01_' + sd, 'thumb_02_' + sd, 'thumb_03_' + sd], blend=(0.012, 0.008, 0.006))


def finger_tube(sd, fn, pts, rads, up0, bones, blend=(0.008, 0.0055, 0.0045)):
    pts = [np.asarray(p, float) for p in pts]
    tipdir = nrm(pts[-1] - pts[-2])
    rt = rads[-1]
    # uchdagi yumaloq: uch markazi rt orqada
    ctrl = [np.r_[p, r] for p, r in zip(pts[:-1], rads[:-1])]
    ctrl.append(np.r_[pts[-1] - tipdir * rt, rt])
    C, idx = catmull(np.array(ctrl), [2, 4, 3, 3])
    extra = []
    for a in (35, 60, 80):
        extra.append(np.r_[pts[-1] - tipdir * rt + tipdir * rt * sin(radians(a)) * 0.95, rt * cos(radians(a))])
    C = np.vstack([C, extra])
    P, r = C[:, :3], C[:, 3]
    T, U, S = frames(P, up0)
    s = arclen(P)
    s_dip, s_tc = s[idx[3]], s[idx[4]]
    # uch yostiqchasi: kaft tomoni (dn) distal falangada to'laroq, dorsal (tirnoq) tekisroq
    pad = 1 + 0.10 * smooth(s_dip, s_dip + 0.6 * (s_tc - s_dip), s)
    UPF = 0.84
    # bo'g'im do'mbog'lari (dorsal) va falanga belidagi ingichkalik
    s_mcp, s_pip_ = s[idx[1]], s[idx[2]]
    knuck = 1 + 0.07 * np.exp(-((s - s_mcp) / 0.006) ** 2) + 0.10 * np.exp(-((s - s_pip_) / 0.005) ** 2) \
        + 0.06 * np.exp(-((s - s_dip) / 0.004) ** 2)
    side = 1 + 0.035 * np.exp(-((s - s_pip_) / 0.005) ** 2) + 0.025 * np.exp(-((s - s_dip) / 0.004) ** 2)
    waist = 1 - 0.035 * np.exp(-((s - 0.5 * (s_mcp + s_pip_)) / 0.008) ** 2) - 0.03 * np.exp(-((s - 0.5 * (s_pip_ + s_dip)) / 0.005) ** 2)
    secs = [sect(14, ri * sd_ * wa_, ri * UPF * kn * wa_, ri * 0.98 * pk * wa_, n=2.15)
            for ri, pk, kn, sd_, wa_ in zip(r, pad, knuck, side, waist)]
    verts, faces, st = loft(P, U, S, secs, cap0=True, cap1=True)
    verts[-1] = pts[-1] - tipdir * rt * 0.05
    cuts = [(s[idx[1]], blend[0]), (s[idx[2]], blend[1]), (s[idx[3]], blend[2])]
    W = [chain_w(s[i], bones, cuts) for i in st]
    # uchi va bo'g'imlar sal qizilroq (teri ostidan qon)
    s_pip = s[idx[2]]
    fcol = []
    for f in faces:
        sf = float(np.mean([s[st[i]] for i in f]))
        red = 0.75 * float(smooth(s_dip, s_tc, sf)) + 0.45 * float(np.exp(-((sf - s_pip) / 0.007) ** 2)) \
            + 0.35 * float(np.exp(-((sf - s_dip) / 0.006) ** 2))
        fcol.append(SKIN_RGB + np.array([0.06, -0.018, -0.012]) * min(red, 1.0))
    BODY.add(verts, faces, 'skin', W, fcol=fcol)
    J['tip_' + fn + '_' + sd] = pts[-1]
    # tirnoq: distal falanga ustida, uchi yumaloq qirraga yetadi
    big = fn == 'thumb'
    s0 = s_dip + (0.30 if big else 0.36) * (s_tc - s_dip)
    s1 = s[-3] + 0.35 * (s[-2] - s[-3])
    rows = np.linspace(0, 1, 6)
    half = radians(62 if big else 58)
    cols_ = np.linspace(-1, 1, 7)
    nv, nf, ncol = [], [], []
    for a in rows:
        sa = s0 + (s1 - s0) * a
        Cp = np.array([np.interp(sa, s, P[:, k]) for k in range(3)])
        Up = nrm(np.array([np.interp(sa, s, U[:, k]) for k in range(3)]))
        Sp = nrm(np.array([np.interp(sa, s, S[:, k]) for k in range(3)]))
        rr = float(np.interp(sa, s, r))
        # tirnoq kengligi asosda torroq, uchida to'liq; ildiz (kutikula) yumaloq
        wcol = half * (0.80 + 0.20 * float(smooth(0, 0.35, a)))
        for b in cols_:
            ph = b * wcol
            # loft kesimi bilan bir xil superellips (n=2.15)
            cph, sph = sin(ph), cos(ph)
            ex = np.sign(cph) * abs(cph) ** (2 / 2.15) * rr
            ey = abs(sph) ** (2 / 2.15) * rr * UPF
            nn = nrm(Sp * sin(ph) / rr + Up * cos(ph) / (rr * UPF))
            edge = 1 - abs(b) ** 2
            root = float(smooth(0.0, 0.25, a))
            off = 0.00020 + 0.00050 * edge * (0.35 + 0.65 * root) + 0.00010 * float(a > 0.8)
            # yon qirralar va ildiz sal pastroq — teriga kirib turadi
            if a == 0:
                ey -= 0.0004 * (1 - abs(b))
            nv.append(Cp + Sp * ex + Up * ey + nn * off)
    nc = len(cols_)
    for i in range(len(rows) - 1):
        for k in range(nc - 1):
            f = (i * nc + k, i * nc + k + 1, (i + 1) * nc + k + 1, (i + 1) * nc + k)
            nf.append(f)
            ncol.append(np.array([0.80, 0.69, 0.61]) if i == len(rows) - 2 else np.array([0.80, 0.62, 0.57]) if i == 0 and big
                        else np.array([0.72, 0.49, 0.44]))
    nv = np.array(nv)
    a_, b_, c_ = nv[nf[nc][0]], nv[nf[nc][1]], nv[nf[nc][2]]
    mid = nv[nc + nc // 2]
    Cm = np.array([np.interp(s0 + 0.2 * (s1 - s0), s, P[:, k]) for k in range(3)])
    if np.cross(b_ - a_, c_ - a_) @ (mid - Cm) < 0:
        nf = [tuple(reversed(f)) for f in nf]
    BODY.add(nv, nf, 'skin', [{bones[-1]: 1.0}] * len(nv), fcol=ncol)


# ================= OYOQLAR (shim, poyabzal) =================
def leg(sd, sg):
    Hj, K = J['thigh_' + sd], J['calf_' + sd]
    if sd == 'R':
        heel = V(0.125, -0.250, FLOOR)
        ball = V(0.125, -0.040, -0.646)
    else:
        heel = V(-0.150, -0.330, FLOOR)
        ball = heel + np.array([-0.036, 0.205, 0.0])
    Fd = nrm(ball - heel)
    Fu = nrm(np.cross(np.cross(Fd, [0, 0, 1]), Fd))
    if Fu[2] < 0:
        Fu = -Fu
    ankle = heel + Fd * 0.062 + Fu * 0.085
    J['foot_' + sd] = ankle
    J['toe_' + sd] = ball + Fu * 0.022
    J['toe_end_' + sd] = heel + Fd * 0.285 + Fu * 0.020
    ctrl = [
        (*(Hj + np.array([-sg * 0.030, -0.070, 0.012])), 0.082, 0.072, 0.070),
        (*Hj, 0.088, 0.075, 0.072),
        (*(Hj + (K - Hj) * 0.45 + np.array([0, 0, -0.004])), 0.078, 0.066, 0.064),
        (*(K + np.array([0, -0.035, 0.002])), 0.060, 0.055, 0.058),
        (*K, 0.057, 0.056, 0.056),
        (*(K + (ankle - K) * 0.12), 0.057, 0.052, 0.062),
        (*(K + (ankle - K) * 0.40), 0.055, 0.049, 0.062),
        (*(K + (ankle - K) * 0.75), 0.050, 0.046, 0.052),
        (*(ankle + np.array([0, 0, 0.022])), 0.050, 0.050, 0.050),
    ]
    C, idx = catmull(np.array(ctrl), [3, 8, 4, 3, 3, 4, 4, 4])
    P = C[:, :3]
    T, U, S = frames(P, [0, 0, 1])
    secs = [sect(17, c[3], c[4], c[5], n=2.2) for c in C]
    verts, faces, st = loft(P, U, S, secs)
    s = arclen(P)
    # burmalar: son ustida chov tomondan diagonal, tizza ortida yig'ilish, pocha oyoq kiyimga tushganda
    sH, sK, sEnd = s[idx[1]], s[idx[4]], s[-1]
    knee_in = nrm((Hj - K) + (ankle - K))
    inner = np.array([-sg, 0.0, 0.0])
    rng = np.random.default_rng(31 if sg > 0 else 47)
    ph_l = rng.random(3) * 2 * pi

    def leg_fold(i, rn):
        si = s[st[i]]
        top = float(rn[2])
        d = 0.0
        w1 = float(np.exp(-((si - sH - 0.09) / 0.07) ** 2)) * float(smooth(-0.2, 0.6, top + 0.6 * float(rn @ inner)))
        d += 0.0040 * w1 * sin(2 * pi * (si - sH) / 0.055 - 3.2 * float(rn @ inner) + ph_l[0])
        dk = float(rn @ knee_in)
        w2 = float(smooth(0.0, 0.8, dk)) * float(np.exp(-((si - sK) / 0.050) ** 2))
        d += -0.0050 * w2 * (0.5 + 0.5 * cos(2 * pi * (si - sK) / 0.030 + 2.0 * float(rn @ inner) + ph_l[1])) + 0.0010 * w2
        w3 = float(smooth(sEnd - 0.09, sEnd - 0.02, si))
        d += 0.0030 * w3 * sin(2 * pi * si / 0.028 + 2.6 * atan2(float(rn @ inner), top) + ph_l[2])
        return d
    verts = radial_disp(verts, P, st, leg_fold)
    W = [chain_w(s[i], ['hips', 'thigh_' + sd, 'calf_' + sd], [(s[idx[1]], 0.05), (s[idx[4]], 0.04)]) for i in st]
    BODY.add(verts, faces, 'suit', W)
    # poyabzal
    rows = [(0.000, 0.022, 0.030), (0.008, 0.033, 0.062), (0.035, 0.038, 0.080), (0.075, 0.040, 0.086),
            (0.115, 0.042, 0.072), (0.160, 0.047, 0.056), (0.205, 0.049, 0.044), (0.245, 0.042, 0.034),
            (0.272, 0.030, 0.027), (0.288, 0.012, 0.018)]
    R = np.array(rows)
    samp, ridx = catmull(R, [1, 2, 2, 2, 2, 2, 2, 2, 1])
    Side = nrm(np.cross(Fd, Fu))
    P = np.array([heel + Fd * a + Fu * (h / 2 + 0.001) for a, w, h in samp])
    Tt = np.tile(Fd, (len(P), 1))
    Uu = np.tile(Fu, (len(P), 1))
    Ss = np.cross(Uu, Tt)
    secs = [sect(14, w, h / 2, h / 2, n=2.8, ny=3.2) for a, w, h in samp]
    verts, faces, st = loft(P, Uu, Ss, secs)
    W = [chain_w(samp[i][0], ['foot_' + sd, 'toe_' + sd], [(0.205, 0.02)]) for i in st]
    BODY.add(verts, faces, 'black_gloss', W)


# ================= BO'YIN, YOQA, BABOCHKA =================
def neck():
    A = J['head']
    N0 = J['neck']
    ctrl = [(*(N0 - NECK_D * 0.04), 0.058, 0.055, 0.060),
            (*N0, 0.057, 0.054, 0.060),
            (*(N0 + NECK_D * 0.06), 0.054, 0.050, 0.056),
            (*(A + NECK_D * 0.02 + np.array([0, 0.010, 0])), 0.052, 0.048, 0.052),
            (*(A + NECK_D * 0.06 + np.array([0, 0.012, 0])), 0.048, 0.044, 0.048)]
    C, idx = catmull(np.array(ctrl), [2, 3, 3, 2])
    P = C[:, :3]
    T, U, S = frames(P, [0, 1, 0])
    secs = [sect(18, c[3], c[4], c[5]) for c in C]
    verts, faces, st = loft(P, U, S, secs)
    s = arclen(P)
    sA = float(np.dot(A - P[0], NECK_D))
    W = [chain_w(s[i], ['chest', 'neck', 'head'], [(0.03, 0.02), (sA, 0.025)]) for i in st]
    BODY.add(verts, faces, 'skin', W)
    # stoyka yoqa
    C2 = np.array([N0 - NECK_D * 0.02, N0 + NECK_D * 0.010, N0 + NECK_D * 0.032, N0 + NECK_D * 0.039, N0 + NECK_D * 0.042])
    T2, U2, S2 = frames(C2, [0, 1, 0])
    secs2 = [sect(34, a, b, c) for a, b, c in ((0.066, 0.063, 0.068), (0.064, 0.062, 0.066), (0.0625, 0.0605, 0.0645),
                                               (0.0615, 0.0595, 0.0635), (0.0598, 0.0578, 0.0618))]
    v2, f2, st2 = loft(C2, U2, S2, secs2, cap0=True, cap1=False)
    # old tomonda yoqa pastroq (babochka ostida) — pastga qaragan iyak yoqani kesib o'tmasin
    frc = nrm(np.array([0, 1.0, 0]) - np.dot([0, 1.0, 0], NECK_D) * NECK_D)
    drop = {2: 0.008, 3: 0.014, 4: 0.017}
    for i in range(len(v2)):
        if st2[i] in drop:
            rel = v2[i] - C2[st2[i]]
            cf_ = float(rel @ frc) / max(np.linalg.norm(rel), 1e-9)
            w = float(smooth(0.25, 0.85, cf_)) + 0.55 * float(smooth(-0.55, 0.0, cf_)) * float(smooth(0.85, 0.25, cf_))   # yonlari ham (jag' burchagi)
            v2[i] = v2[i] - NECK_D * drop[st2[i]] * min(w, 1.0)
    W2 = [chain_w(i, ['chest', 'neck'], [(1.0, 1.0)]) for i in st2]
    BODY.add(v2, f2, 'shirt', W2)
    # pidjak yoqasi (orqa va yonlar): ko'ylak yoqasining pastki qirrasini yopadi, ustidan ~1.5 sm oq ko'rinadi
    fr_ = nrm(np.array([0, 1.0, 0]) - np.dot([0, 1.0, 0], NECK_D) * NECK_D)
    sd_ = nrm(np.cross(NECK_D, fr_))
    rows = [(-0.030, 0.068, 0.064, 0.064), (-0.006, 0.0720, 0.068, 0.0735), (0.016, 0.0708, 0.067, 0.0730),
            (0.024, 0.0722, 0.0685, 0.0748)]
    phis = np.radians(np.linspace(62, 298, 22))
    cv, cf = [], []
    h0, a0, u0, d0 = rows[0]
    for h, a, up, dn in rows:
        for k, ph in enumerate(phis):
            e = float(smooth(0.0, 0.22, min(k, len(phis) - 1 - k) / (len(phis) - 1)))   # uchlari tanaga kiradi
            h_, a_, up_, dn_ = h0 + (h - h0) * e, a0 + (a - a0) * e, u0 + (up - u0) * e, d0 + (dn - d0) * e
            cph = cos(ph)
            cv.append(N0 + NECK_D * h_ + sd_ * sin(ph) * a_ + fr_ * cph * (up_ if cph > 0 else dn_))
    nc = len(phis)
    for i in range(len(rows) - 1):
        for k in range(nc - 1):
            cf.append((i * nc + k, i * nc + k + 1, (i + 1) * nc + k + 1, (i + 1) * nc + k))
    cv = np.array(cv)
    a_, b_, c_ = cv[cf[nc + nc // 2][0]], cv[cf[nc + nc // 2][1]], cv[cf[nc + nc // 2][2]]
    if np.cross(b_ - a_, c_ - a_) @ (a_ - N0 - NECK_D * float((a_ - N0) @ NECK_D)) < 0:
        cf = [tuple(reversed(f)) for f in cf]
    BODY.add(cv, cf, 'suit', [chain_w(float((p - N0) @ NECK_D), ['chest', 'neck'], [(0.0, 0.02)]) for p in cv])
    # babochka
    fr = nrm(np.cross(np.cross(NECK_D, [0, 1, 0]), NECK_D))
    fr = nrm(np.array([0, 1, 0]) - np.dot([0, 1, 0], NECK_D) * NECK_D)
    c0 = N0 + NECK_D * 0.004 + fr * 0.066
    for sg in (1, -1):
        rows = [(0.000, 0.009, 0.006), (0.010, 0.012, 0.007), (0.028, 0.020, 0.006), (0.044, 0.024, 0.005), (0.050, 0.020, 0.004)]
        P = np.array([c0 + np.array([sg * a, 0, 0]) for a, h, t in rows])
        Tt = np.tile([sg, 0, 0], (len(P), 1)).astype(float)
        Uu = np.tile(NECK_D, (len(P), 1))
        Ss = np.cross(Uu, Tt)
        secs = [sect(10, t, h, h, n=2.6) for a, h, t in rows]
        v3, f3, st3 = loft(P, Uu, Ss, secs)
        BODY.add(v3, f3, 'satin', [{'neck': 1.0}] * len(v3))
    P = np.array([c0 - NECK_D * 0.01, c0 + NECK_D * 0.01])
    T4, U4, S4 = frames(P, fr)
    v4, f4, st4 = loft(P, U4, S4, [sect(10, 0.008, 0.007), sect(10, 0.008, 0.007)])
    BODY.add(v4 + fr * 0.002, f4, 'satin', [{'neck': 1.0}] * len(v4))


# ================= BOSH =================
# Bosh-lokal: x o'ngga, y oldinga (yuz), z yuqoriga; boshlanish = atlas+12 mm oldinga.
HZ = np.array([-0.098, -0.092, -0.088, -0.085, -0.082, -0.078, -0.072, -0.065, -0.058, -0.050, -0.040,
               -0.030, -0.020, -0.010, 0.000, 0.012, 0.024, 0.036, 0.048, 0.060, 0.075, 0.090, 0.105,
               0.118, 0.130, 0.140, 0.146])
HW_ = np.array([0.046, 0.050, 0.052, 0.053, 0.054, 0.055, 0.056, 0.057, 0.0585, 0.060, 0.0625,
                0.065, 0.068, 0.0705, 0.0725, 0.0735, 0.0745, 0.0755, 0.0765, 0.0770, 0.0765, 0.0740, 0.0690,
                0.0610, 0.0490, 0.0340, 0.0200])
HF_ = np.array([0.044, 0.056, 0.068, 0.078, 0.084, 0.088, 0.088, 0.086, 0.086, 0.089, 0.090,
                0.091, 0.090, 0.090, 0.090, 0.090, 0.089, 0.089, 0.093, 0.094, 0.091, 0.085, 0.076,
                0.065, 0.051, 0.035, 0.020])
HB_ = np.array([0.046, 0.050, 0.052, 0.054, 0.055, 0.056, 0.058, 0.061, 0.066, 0.072, 0.080,
                0.088, 0.095, 0.100, 0.104, 0.106, 0.107, 0.107, 0.106, 0.104, 0.099, 0.091, 0.080,
                0.068, 0.054, 0.038, 0.022])
HNF = np.array([1.6, 1.6, 1.5, 1.5, 1.5, 1.55, 1.65, 1.8, 1.83, 1.93, 2.03, 2.08, 2.13, 2.18, 2.23, 2.23, 2.23, 2.18, 2.18, 2.13, 2.2, 2.15, 2.1, 2.05, 2.0, 2.0, 2.0])
Z_MOUTH = -0.040
EYE_X, EYE_Z, EYE_R = 0.0315, 0.029, 0.0112


def pchip(x, xp, fp):
    """monoton kubik Hermit interpolyatsiya (np.interp o'rniga — tugunlarda sinish yo'q, soya chiziqlari bermaydi)."""
    xp, fp = np.asarray(xp, float), np.asarray(fp, float)
    x = np.clip(np.asarray(x, float), xp[0], xp[-1])
    h = np.diff(xp)
    dl = np.diff(fp) / h
    m = np.zeros_like(fp)
    m[0], m[-1] = dl[0], dl[-1]
    for k in range(1, len(fp) - 1):
        if dl[k - 1] * dl[k] > 0:
            w1, w2 = 2 * h[k] + h[k - 1], h[k] + 2 * h[k - 1]
            m[k] = (w1 + w2) / (w1 / dl[k - 1] + w2 / dl[k])
    i = np.clip(np.searchsorted(xp, x) - 1, 0, len(xp) - 2)
    t = (x - xp[i]) / h[i]
    t2, t3 = t * t, t * t * t
    return ((2 * t3 - 3 * t2 + 1) * fp[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
            + (-2 * t3 + 3 * t2) * fp[i + 1] + (t3 - t2) * h[i] * m[i + 1])


def _smooth_tab(a, n=2):
    a = np.array(a, float)
    for _ in range(n):
        a[1:-1] = 0.25 * a[:-2] + 0.5 * a[1:-1] + 0.25 * a[2:]
    return a


HNF_S = _smooth_tab(HNF, 3)


def hprof(z):
    return (pchip(z, HZ, HW_), pchip(z, HZ, HF_), pchip(z, HZ, HB_), pchip(z, HZ, HNF_S))


def base_xy(th, z):
    W, F, B, nf = hprof(z)
    c, s = np.cos(th), np.sin(th)
    nb = 2.05
    front = c >= 0
    n = np.where(front, nf, nb)
    x = W * np.sign(s) * np.abs(s) ** (2 / n)
    y = np.where(front, F, -B) * np.abs(c) ** (2 / n)
    return x, y


Z_SUBNASALE = -0.0165
NOSTRIL = (0.0068, -0.0142)          # burun teshigi markazi (ax, z)


MW = 1.13          # og'iz kengligi masshtabi (>1 — torroq)


def lip_borders(ax):
    ax = ax * MW
    """lablarning qizil hoshiya chegaralari (z): ustki — Kupidon kamoni bilan, pastki."""
    ub = -0.0293 + 0.0014 * np.exp(-((ax - 0.0055) / 0.0032) ** 2) - 0.0089 * np.clip(ax / 0.0245, 0, 1.3) ** 2.3
    lb = -0.0502 + 0.0094 * np.clip(ax / 0.0225, 0, 1.3) ** 2
    return ub, lb


def nose_disp(ax, z):
    zr, zt, zs = 0.034, -0.003, Z_SUBNASALE      # qanshar, uch, subnazale
    up = np.clip((zr - z) / (zr - zt), 0, 1)
    h_d = 0.0212 * up ** 1.15 + 0.0010 * gauss(0, z - 0.016, 1, 0.006)      # dorsum + yengil do'nglik
    q = np.clip((zt - z) / (zt - zs), 0, 1)
    h_u = 0.0212 * np.sqrt(np.clip(1 - q ** 2.4, 0, 1)) * (1 - 0.12 * q)
    h = np.where(z >= zt, h_d, h_u) * (z > zs - 0.0005)
    wn = pchip(z, [-0.0170, -0.0125, -0.0070, -0.0020, 0.0040, 0.0140, 0.0260, 0.0360],
                   [0.0038, 0.0050, 0.0080, 0.0086, 0.0071, 0.0062, 0.0058, 0.0074])
    d = h * np.exp(-(ax / wn) ** 3.0)
    d = d + 0.0026 * gauss(ax, z + 0.0040, 0.0066, 0.0058)                  # uch (lobula)
    # qanotlar (ala) va ularning egati
    dxa, dza = (ax - 0.0120) / 0.0056, (z + 0.0108) / 0.0050
    ra = np.sqrt(dxa ** 2 + dza ** 2)
    ala = 0.0080 * np.exp(-ra ** 2)
    p = 4.0
    d = (np.maximum(d, 0) ** p + ala ** p) ** (1 / p)
    d -= 0.0011 * np.exp(-((ra - 1.30) / 0.30) ** 2) * smooth(-0.9, -0.1, dza)
    # teshiklar (pastdan)
    d -= 0.0022 * gauss(ax - NOSTRIL[0], z - NOSTRIL[1], 0.0030, 0.0017)
    return d


def lips_disp(ax, z):
    ub, lb = lip_borders(ax)
    ax = ax * MW
    zs = Z_SUBNASALE
    su = np.maximum(ub - Z_MOUTH, 0.0012)
    u = np.where(z <= ub, (z - Z_MOUTH) / su, 1 + (z - ub) / np.maximum(zs - ub, 0.004))
    sl = np.maximum(Z_MOUTH - lb, 0.0012)
    v = np.where(z >= lb, (Z_MOUTH - z) / sl, 1 + (lb - z) / 0.010)
    Hu = pchip(u, [0, 0.2, 0.5, 0.85, 1.0, 1.15, 1.5, 2.0, 2.4], [0.0040, 0.0058, 0.0065, 0.0062, 0.0058, 0.0049, 0.0036, 0.0014, 0.0])
    Hu = Hu + 0.0005 * np.exp(-((u - 1.0) / 0.09) ** 2)                      # hoshiya qirrasi
    Hl = pchip(v, [0, 0.25, 0.55, 0.85, 1.0, 1.4, 1.8, 2.3, 2.9], [0.0040, 0.0061, 0.0068, 0.0060, 0.0050, 0.0022, 0.0006, 0.0004, 0.0])
    Hl = Hl + 0.0003 * np.exp(-((v - 1.0) / 0.10) ** 2)
    Wu = pchip(u, [0.0, 1.0, 1.6], [0.0250, 0.0262, 0.0300])
    Wl = pchip(v, [0.0, 1.0, 1.6], [0.0240, 0.0250, 0.0280])
    d = np.where(z >= Z_MOUTH, Hu * np.exp(-(ax / Wu) ** 4), Hl * np.exp(-(ax / Wl) ** 4))
    # filtrum ustunlari va ariqchasi
    ph = smooth(1.05, 1.25, u) * smooth(2.1, 1.8, u) * (z >= Z_MOUTH)
    d += ph * (0.0007 * gauss(ax - 0.0052, 0, 0.0018, 1) - 0.0005 * gauss(ax, 0, 0.0026, 1))
    d -= 0.0030 * np.exp(-(ax / 0.0245) ** 6) * np.exp(-((z - Z_MOUTH) / 0.0012) ** 2)   # og'iz chizig'i
    d -= 0.0028 * gauss(ax - 0.0255, z - Z_MOUTH, 0.0035, 0.0038)                         # og'iz burchagi
    return d


SOCKET = 0.0045      # ko'z chuquri (2-iteratsiyada 0.0060)


def face_disp(x, z):
    """yuz relyefi (y bo'yicha siljish)."""
    ax = np.abs(x)
    d = np.zeros_like(x)
    d += nose_disp(ax, z)
    d -= 0.004 * gauss(x, z - 0.037, 0.010, 0.007)                      # burun ko'prigi chuquri
    d += 0.0031 * gauss(ax - 0.031, z - 0.048, 0.020, 0.0075)           # qosh suyagi
    d -= SOCKET * gauss(ax - 0.032, z - 0.028, 0.016, 0.011)            # ko'z chuquri
    d += 0.0035 * gauss(x, z - 0.075, 0.035, 0.03)                      # peshona
    d += 0.0035 * gauss(ax - 0.047, z - 0.008, 0.016, 0.013)            # yonoq suyagi
    d -= 0.0012 * gauss(ax - 0.047, z + 0.032, 0.014, 0.014)            # yonoq chuquri
    d -= 0.0020 * gauss(ax - 0.0215, z + 0.021, 0.0045, 0.011) * smooth(-0.036, -0.026, z)   # nazolabial
    d += lips_disp(ax, z)
    d += 0.0098 * np.exp(-(ax / 0.019) ** 4) * gauss(0, z + 0.0735, 1, 0.0090)   # iyak (oldinga chiqqan, to'rtburchakroq)
    d -= 0.0008 * gauss(x, z + 0.072, 0.0030, 0.006)                    # iyak chuqurchasi
    return d


def head_point(th, z, features=True):
    x, y = base_xy(th, z)
    if features:
        fm = smooth(0.25, 0.65, np.cos(th))
        y = y + face_disp(x, z) * fm
        # yon tomonlar: chakka chuquri
        sm = np.abs(np.sin(th))
        lat = -0.003 * gauss(np.abs(x) - 0.066, z - 0.050, 0.012, 0.016) * sm
        x = x + np.sign(x) * lat
        # jag' burchagi va pastki qirrasi (gonion -> iyak)
        zl = -0.074 - 0.16 * np.clip(y + 0.005, 0, None)
        jw = 0.0042 * np.exp(-((z - zl) / 0.0075) ** 2) * smooth(-0.030, -0.006, y) * smooth(0.075, 0.040, y)
        jw = jw + 0.0020 * gauss(y + 0.004, z + 0.070, 0.012, 0.010)
        r_ = np.maximum(np.sqrt(x * x + y * y), 1e-6)
        k_ = 1 + jw * smooth(0.25, 0.75, sm) / r_
        x, y = x * k_, y * k_
    return x, y


def eye_center(sg):
    # yuz yuzasi (ko'z joyida) — sonli qidiruv
    ths = np.linspace(0, 1.2, 600) * sg
    x, y = head_point(ths, np.full_like(ths, EYE_Z))
    k = np.argmin(np.abs(x - sg * EYE_X))
    return np.array([sg * EYE_X, y[k] + 0.0002 - (0.0060 - SOCKET) - EYE_R, EYE_Z])   # chuqurlik o'zgarmaydi


EYES = {'R': eye_center(1.0), 'L': eye_center(-1.0)}
R_LID = EYE_R + 0.0011


def almond(dx, dz):
    """>0 — ko'z ochig'i ichida (m)."""
    a = 0.0148
    q = np.clip(1 - ((dx - 0.001) / a) ** 2, 0, None)
    zu = 0.0025 * q ** 0.8 + 0.0004
    q2 = np.clip(1 - ((dx + 0.0015) / a) ** 2, 0, None)
    zl = -0.0043 * q2 ** 0.9 - 0.0004
    return np.minimum(np.minimum(dz - zl, zu - dz), (a - np.abs(dx - 0.0005)) * 0.45)


def eye_region(p, sd):
    """p (N,3) bosh-lokal. Qaytaradi: yopiq (ko'z qovog'i) holat, ochiq holat, ochiq maska."""
    e = EYES[sd]
    sg = 1.0 if sd == 'R' else -1.0
    dx = (p[:, 0] - e[0]) * sg          # >0 — tashqi (chakka) tomon
    dz = p[:, 2] - e[2]
    ell = np.sqrt((dx / 0.021) ** 2 + (dz / 0.0145) ** 2)
    wc = smooth(1.25, 0.80, ell) * (p[:, 1] > e[1] - 0.004)
    dirv = p - e
    dist = np.linalg.norm(dirv, axis=1, keepdims=True)
    q = e + dirv / np.maximum(dist, 1e-9) * R_LID
    closed = p + (q - p) * wc[:, None]
    sdv = almond(dx, dz)
    k = smooth(-0.0003, 0.0016, sdv) * wc
    deep = e + dirv / np.maximum(dist, 1e-9) * (EYE_R - 0.0045)
    opened = closed + (deep - closed) * k[:, None]
    return closed, opened, sdv, dx, dz


def build_head():
    # theta namunalari: oldi zich
    uf = np.linspace(-1, 1, 59)
    th_front = radians(60) * np.sign(uf) * (0.55 * np.abs(uf) + 0.45 * uf ** 2)     # markazda zichroq
    th_back = np.linspace(radians(60), 2 * pi - radians(60), 21)[1:-1]
    TH = np.concatenate([th_front, th_back])
    TH = np.where(TH > pi, TH - 2 * pi, TH)
    order = np.argsort(TH)
    TH = TH[order]
    # z namunalari
    zs = list(np.linspace(-0.098, -0.060, 14))
    zs += list(np.arange(-0.0580, -0.0416, 0.0018))
    zs += [Z_MOUTH - 0.0006, Z_MOUTH + 0.0006]
    zs += list(np.arange(-0.0384, -0.0230, 0.0017))
    zs += list(np.arange(-0.0215, 0.0480, 0.0019))
    zs += list(np.arange(0.0500, 0.0720, 0.0050))
    zs += list(np.arange(0.0760, 0.1460, 0.0078))      # soch ostida — siyrakroq
    ZS = np.array(sorted(set(np.round(zs, 5))))
    NT, NZ = len(TH), len(ZS)
    TT, ZZ = np.meshgrid(TH, ZS)                    # (NZ, NT)
    X, Y = head_point(TT, ZZ)
    P = np.stack([X, Y, ZZ], -1).reshape(-1, 3)
    basis = P.copy()
    closed = {sd: P.copy() for sd in EYES}
    lidmask = np.zeros(len(P))
    rimdark = np.zeros(len(P), bool)
    regs = {}
    lid_open, lid_closed = {}, {}
    for sd in EYES:
        cl, op, sdv, dx, dz = eye_region(P, sd)
        sel = (np.abs(dx) < 0.03) & (np.abs(dz) < 0.025) & (P[:, 1] > 0.03)
        basis[sel] = op[sel]
        regs[sd] = (sel, cl)
        rimdark |= sel & (sdv > -0.0016) & (sdv < 0.0004) & (dz > 0.0)
        # qovoq relyefi: qirra qalinligi, ustki qovoq burmasi, pastki qovoq va ko'z osti egati
        out = -sdv
        wu = smooth(-0.0015, 0.0015, dz + 0.0004)
        ell = np.sqrt((dx / 0.024) ** 2 + (dz / 0.017) ** 2)
        wreg = smooth(1.5, 1.0, ell) * (out > 0) * sel
        margin = 0.0008 * np.exp(-((out - 0.0007) / 0.0007) ** 2)
        crease = -0.0012 * np.exp(-((out - 0.0058) / 0.0013) ** 2) * wu * smooth(0.019, 0.010, np.abs(dx - 0.001))
        fold = 0.0007 * np.exp(-((out - 0.0092) / 0.0024) ** 2) * wu
        bag = 0.0005 * np.exp(-((out - 0.0028) / 0.0012) ** 2) * (1 - wu)
        trough = -0.0007 * np.exp(-((out - 0.0080) / 0.0022) ** 2) * (1 - wu)
        e = EYES[sd]
        dirv = P - e
        dirv /= np.maximum(np.linalg.norm(dirv, axis=1, keepdims=True), 1e-9)
        lid_open[sd] = dirv * ((margin + crease + fold + bag + trough) * wreg)[:, None]
        lid_closed[sd] = dirv * ((0.3 * margin + crease + fold + bag + trough) * wreg)[:, None]
    for sd in EYES:
        basis += lid_open[sd]
    for sd, (sel, cl) in regs.items():
        closed[sd] = basis.copy()
        closed[sd][sel] = cl[sel] + lid_closed[sd][sel]
    global HEAD_GRID
    HEAD_GRID = (basis.copy(), len(ZS), len(TH))
    # yuzlar
    faces = []
    for i in range(NZ - 1):
        for k in range(NT):
            k1 = (k + 1) % NT
            a, b, c, d = i * NT + k, i * NT + k1, (i + 1) * NT + k1, (i + 1) * NT + k
            faces.append((a, d, c, b))     # tartib: normal tashqariga (theta o'sishi -> x o'sadi)
    # tepa va past qopqoq
    top = len(basis)
    basis = np.vstack([basis, [0, -0.004, 0.1490]])
    for sd in closed:
        closed[sd] = np.vstack([closed[sd], [0, -0.004, 0.1490]])
    o = (NZ - 1) * NT
    for k in range(NT):
        faces.append((o + k, top, o + (k + 1) % NT))
    bot = len(basis)
    basis = np.vstack([basis, [0, 0.0, -0.099]])
    for sd in closed:
        closed[sd] = np.vstack([closed[sd], [0, 0.0, -0.099]])
    for k in range(NT):
        faces.append(((k + 1) % NT, bot, k))
    # materiallar
    mats = []
    for f in faces:
        c = basis[list(f)].mean(0)
        x, y, z = c
        ax = abs(x)
        m = 'skin'
        if y > 0.05:
            # og'iz ichi
            if all(abs(basis[i][2] - Z_MOUTH) < 0.0007 for i in f) and ax < 0.0235:
                m = 'skin'
        mats.append(m)
    # qoshni biroz ko'tarish
    for fi, f in enumerate(faces):
        if mats[fi] == 'hair' and basis[f[0]][1] > 0.05 and basis[f[0]][2] > 0.04:
            pass
    global RIMDARK
    RIMDARK = rimdark
    return basis, closed, faces, mats, (NZ, NT, TH, ZS)


def build_eye(sd):
    e = EYES[sd]
    nu = 18
    rings = [0, 4, 8, 12, 16, 20, 23.5, 27, 33, 45, 65, 90, 120, 150, 180]    # oldi zich: qorachiq/kamalak aniq
    verts, faces, mats = [], [], []
    for ad in rings:
        a = radians(ad)
        for k in range(nu):
            b = 2 * pi * k / nu
            r = EYE_R
            if ad < 27:
                r = EYE_R + 0.0007 * cos(ad / 27 * pi / 2)          # shox parda bo'rtig'i
            verts.append(e + r * np.array([sin(a) * cos(b), cos(a), sin(a) * sin(b)]))
    for i in range(len(rings) - 1):
        for k in range(nu):
            k1 = (k + 1) % nu
            a, b, c, d = i * nu + k, i * nu + k1, (i + 1) * nu + k1, (i + 1) * nu + k
            faces.append((a, b, c, d))
            mid = 0.5 * (rings[i] + rings[i + 1])
            mats.append('black_gloss' if mid < 8 else 'iris' if mid < 23.5 else 'eye_white')
    # ko'z sal pastga qaraydi (klavishlar): -10°
    Rm = np.array(Matrix.Rotation(radians(-10), 3, 'X'))
    verts = [e + Rm @ (np.asarray(v) - e) for v in verts]
    return np.array(verts), faces, mats


EAR_PROF = {   # s bo'yicha (rho — markazdan nisbiy masofa, h — boshdan tashqariga, m)
    'helix': ([0.58, 0.80, 0.94, 1.01, 1.03, 1.00, 0.93, 0.85, 0.75, 0.64, 0.50, 0.30, 0.12],
              [-0.001, 0.005, 0.010, 0.0135, 0.0160, 0.0180, 0.0178, 0.0150, 0.0158, 0.0115, 0.0050, 0.0030, 0.0030]),
    'lobe': ([0.58, 0.80, 0.94, 1.00, 1.02, 0.99, 0.93, 0.85, 0.75, 0.64, 0.50, 0.30, 0.12],
             [-0.001, 0.003, 0.0055, 0.0068, 0.0076, 0.0080, 0.0078, 0.0074, 0.0070, 0.0062, 0.0050, 0.0035, 0.0030]),
    'front': ([0.58, 0.70, 0.78, 0.84, 0.88, 0.90, 0.88, 0.84, 0.76, 0.64, 0.50, 0.30, 0.12],
              [-0.001, 0.0010, 0.0022, 0.0034, 0.0046, 0.0056, 0.0062, 0.0062, 0.0058, 0.0040, 0.0028, 0.0026, 0.0028]),
}


def build_ear(sg):
    """quloq: helix qirrasi, skafa, antiheliks, konxa, tragus, solincha. Qaytaradi verts, faces, rang."""
    c = np.array([sg * 0.0712, -0.013, 0.0155])
    lat = np.array([sg, 0.0, 0.0])
    tilt = radians(16)
    ef = np.array([0.0, cos(tilt), -sin(tilt)])       # quloq tekisligida "oldinga" (yuz tomon)
    eu = np.array([0.0, sin(tilt), cos(tilt)])        # quloq tekisligida "yuqoriga"
    NA = 22
    SC = 0.90
    rho_h, h_h = (np.array(v) for v in EAR_PROF['helix'])
    rho_l, h_l = (np.array(v) for v in EAR_PROF['lobe'])
    rho_f, h_f = (np.array(v) for v in EAR_PROF['front'])
    NS = len(rho_h)
    verts, cols = [], []
    for k in range(NA):
        a = 2 * pi * k / NA                          # 0 = old (yuz tomoni), pi/2 = tepa
        ca, sa = cos(a), sin(a)
        wl = float(smooth(-0.45, -0.85, sa))         # solincha (past)
        wf = float(smooth(0.30, 0.80, ca)) * (1 - wl) * float(smooth(0.75, 0.35, sa))   # tragus/old
        wh = 1 - wl - wf
        rho = wh * rho_h + wl * rho_l + wf * rho_f
        h = wh * h_h + wl * h_l + wf * h_f
        stand = 1.0 - 0.25 * float(smooth(-0.2, 0.9, sa)) - 0.35 * float(smooth(0.0, 0.8, ca))  # orqa qirra ko'proq chiqadi
        h = h * np.where(np.arange(NS) == 0, 1.0, stand * 0.92)
        ry = SC * 0.0165 * (1 - 0.20 * float(smooth(0.0, -0.8, sa))) * (1 + 0.16 * float(smooth(0.2, 0.9, sa)))
        rz = SC * (0.0285 if sa >= 0 else 0.0285)
        if sa > 0:   # ustki chet yumaloqroq (superellips)
            q_ = (abs(ca) ** 2.6 + abs(sa) ** 2.6) ** (-1 / 2.6)
            ry, rz = ry * (1 + 0.5 * (q_ - 1) * sa), rz * (1 + 0.5 * (q_ - 1) * sa)
        for j in range(NS):
            p = c + ef * (rho[j] * ry * ca - 0.0012 * wl) + eu * (rho[j] * rz * sa) + lat * h[j]
            verts.append(p)
            depth = float(np.clip((0.016 - h[j]) / 0.013, 0, 1)) * float(j >= 8)
            col = SKIN_RGB * np.array([1.10, 0.91, 0.88]) * (1 - 0.30 * depth) + np.array([0.055, -0.015, -0.012]) * float(j in (3, 4, 5, 6))
            cols.append(col)
    faces = []
    for k in range(NA):
        k1 = (k + 1) % NA
        for j in range(NS - 1):
            faces.append((k * NS + j, k1 * NS + j, k1 * NS + j + 1, k * NS + j + 1))
    ci = len(verts)
    verts.append(c + lat * 0.0025 - ef * 0.002)       # quloq teshigi (konxa tubi)
    cols.append(SKIN_RGB * 0.45)
    for k in range(NA):
        k1 = (k + 1) % NA
        faces.append((k * NS + NS - 1, k1 * NS + NS - 1, ci))
    V_ = np.array(verts)
    # yo'nalish: konxa tubi yuzasi normali tashqariga (lat) qarashi kerak
    f = faces[NS - 3]
    a_, b_, c_ = V_[f[0]], V_[f[1]], V_[f[2]]
    if np.cross(b_ - a_, c_ - a_) @ lat < 0:
        faces = [tuple(reversed(f)) for f in faces]
    return V_, faces, np.array(cols)


def head_normal(th, z):
    e = 1e-4
    def P(t_, z_):
        x, y = head_point(np.asarray(t_), np.asarray(z_))
        return np.stack([x, y, np.broadcast_to(z_, np.shape(x))], -1)
    n = np.cross(P(th + e, z) - P(th - e, z), P(th, z + e) - P(th, z - e))
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    p = P(th, z)
    sgn = np.sign(np.sum(n * (p - np.array([0, 0, 0.03])), axis=-1, keepdims=True))
    return p, n * sgn


HAIRLINE = ([0, 20, 35, 48, 58, 66, 72, 80, 86, 93, 100, 106, 112, 120, 135, 150, 180],
            [0.100, 0.097, 0.091, 0.087, 0.071, 0.046, 0.024, 0.021, 0.028, 0.034, 0.036, 0.028, 0.011, -0.004, -0.026, -0.038, -0.045])


def hairline_z(deg):
    return pchip(deg, *HAIRLINE)


def shell_off(ZZ, D, VV):
    """soch qobig'ining terdan balandligi (m). Kartalar qalinlik beradi — qobiq yupqaroq, cheti silliq ko'tariladi."""
    full = 0.0040 + 0.0035 * smooth(0.03, 0.12, ZZ) + 0.0015 * smooth(120, 170, D) * smooth(0.05, -0.02, ZZ)
    full += 0.0030 * smooth(0.085, 0.125, ZZ) * smooth(60, 5, D)
    full -= 0.0022 * smooth(55, 70, D) * smooth(110, 95, D) * smooth(0.07, 0.03, ZZ)
    return 0.0013 + full * smooth(0.0, 0.28, VV)        # qirra alfa (MASK) bilan belgilanadi, teri bilan kesishmaydi


def build_hair():
    """soch qobig'i: qatorlar soch chizig'iga parallel, pastki qirrasi teri ostiga kiradi."""
    th = np.linspace(-pi, pi, 73)[:-1]
    vs = np.array([0.0, 0.025, 0.06, 0.11, 0.18, 0.27, 0.37, 0.48, 0.59, 0.70, 0.80, 0.89, 0.96, 1.0])
    deg = np.degrees(np.abs(th))
    zh = hairline_z(deg)
    ztop = 0.1455
    TT, VV = np.meshgrid(th, vs)
    ZZ = zh[None, :] + (ztop - zh[None, :]) * VV
    P, Nn = head_normal(TT, ZZ)
    D = np.degrees(np.abs(TT))
    off = shell_off(ZZ, D, VV)
    P = P + Nn * off[..., None]
    NZ, NT = P.shape[:2]
    verts = P.reshape(-1, 3)
    faces = []
    for i in range(NZ - 1):
        for k in range(NT):
            k1 = (k + 1) % NT
            faces.append((i * NT + k, i * NT + k1, (i + 1) * NT + k1, (i + 1) * NT + k))
    # yo'nalishni tekshirish (normal tashqariga)
    a, b, c = (verts[j] for j in faces[NT * 5][:3])
    if np.cross(b - a, c - a) @ (a - np.array([0, 0, 0.04])) < 0:
        faces = [tuple(reversed(f)) for f in faces]
        flip = True
    else:
        flip = False
    ci = len(verts)
    top = P[-1].mean(0) + np.array([0, 0, 0.002])
    verts = np.vstack([verts, top])
    UU = (TT + pi) / (2 * pi) * HAIR_REPEAT
    uvs = np.vstack([np.stack([UU, VV * 0.999], -1).reshape(-1, 2), [[0.5, 1.0]]])
    o = (NZ - 1) * NT
    for k in range(NT):
        f = (o + k, o + (k + 1) % NT, ci)
        faces.append(tuple(reversed(f)) if flip else f)
    return verts, faces, uvs


def build_hair_cards(n_cards=560, seed=17):
    """soch kartalari: qobiq ustida, taralgan (orqaga, yonlarda orqa-pastga) oqim bo'ylab yotgan tutamlar.
    Har karta 3 ustun x (NS+1) qator, o'rtasi sal bo'rtgan; UV atlas ustunlaridan biri (ildiz v=CARD_V0, uch v=1)."""
    from mathutils.kdtree import KDTree
    rng = np.random.default_rng(seed)
    # qobiq yuzasining zich jadvali (yaqin nuqta qidirish uchun)
    th = np.linspace(-pi, pi, 361)[:-1]
    deg = np.degrees(np.abs(th))
    zh = hairline_z(deg)
    vs = np.linspace(0, 1, 140) ** 0.9
    TT, VV = np.meshgrid(th, vs)
    ZZ = zh[None, :] + (0.1455 - zh[None, :]) * VV
    P, Nn = head_normal(TT, ZZ)
    D = np.degrees(np.abs(TT))
    off = shell_off(ZZ, D, VV)
    S = (P + Nn * off[..., None]).reshape(-1, 3)
    Ns = Nn.reshape(-1, 3)
    Vf, Df, Zf = VV.ravel(), D.ravel(), ZZ.ravel()
    kd = KDTree(len(S))
    for i, q in enumerate(S):
        kd.insert(q, i)
    kd.balance()

    def proj(q):
        _, i, _ = kd.find(q)
        n = Ns[i]
        return S[i] + n * float(np.dot(q - S[i], n)), n, i

    def flow(p, n):
        # tepada orqaga (sal o'ngga taralgan), yonlarda orqa-pastga, ensada pastga
        a = 1.0 - 0.85 * float(smooth(-0.25, -0.75, n[1]))
        b = 0.25 + 0.75 * (1.0 - max(float(n[2]), 0.0))
        g = np.array([0.22 * float(smooth(0.085, 0.125, p[2])), -a, -b])
        t = g - n * float(g @ n)
        return nrm(t)
    # ildizlar: maydon bo'yicha tekis, bir-biridan >= 7 mm
    dA = np.linalg.norm(np.cross(np.gradient(P, axis=1).reshape(-1, 3), np.gradient(P, axis=0).reshape(-1, 3)), axis=1)
    prob = dA * (Vf < 0.97) / np.sum(dA * (Vf < 0.97))
    roots = []
    for i in rng.choice(len(S), size=n_cards * 6, p=prob):
        if len(roots) >= n_cards:
            break
        q = S[i]
        if all(np.linalg.norm(q - S[j]) > 0.0052 for j in roots[-600:]):
            roots.append(i)
    verts, faces, uvs, cnorm = [], [], [], []
    NS = 6
    for ri in roots:
        p, n = S[ri].copy(), Ns[ri]
        d0, z0 = Df[ri], Zf[ri]
        top = float(smooth(0.06, 0.11, z0))
        # chakka va quloq usti: kartalar yupqa, kalta, teriga yaqin (qattiq qora bo'lak bo'lmasin)
        tmp = float(smooth(50, 66, d0)) * float(smooth(108, 96, d0)) * float(smooth(0.075, 0.045, z0))
        if tmp > 0.3 and rng.random() < 0.45 * tmp:
            continue
        L = (0.032 + 0.045 * top) * (0.75 + 0.5 * rng.random()) * (1 - 0.35 * tmp)
        w = (0.014 + 0.008 * top) * (0.8 + 0.5 * rng.random()) * (1 - 0.40 * tmp)
        lift = (0.0004 + 0.0016 * rng.random() * (0.4 + 0.6 * top)) * (1 - 0.6 * tmp)
        col = int(rng.integers(0, 4))
        flipu = rng.random() < 0.5
        pts, nrms, tans = [p], [n], []
        seg = L / NS
        for k in range(NS):
            t = flow(pts[-1], nrms[-1])
            q, nn, qi = proj(pts[-1] + t * seg)
            # soch chizig'idan pastga tushmasin (ensa — biroz ruxsat), quloq ustiga osilmasin
            zl = float(np.interp(Df[qi], *HAIRLINE)) - (0.010 if Df[qi] > 125 else 0.002)
            if q[2] < zl and k >= 2:
                break
            pts.append(q)
            nrms.append(nn)
        if len(pts) < 3:
            continue
        m = len(pts)
        o = len(verts)
        for k in range(m):
            tk = k / (m - 1)
            t = nrm(pts[min(k + 1, m - 1)] - pts[max(k - 1, 0)])
            nn = nrms[k]
            b = nrm(np.cross(nn, t))
            hk = lift * (0.4 + 0.6 * float(smooth(0, 0.35, tk))) * (1 - 0.45 * float(smooth(0.6, 1.0, tk))) + 0.0002
            wk = w * (1 - 0.40 * tk)
            bulge = 0.0012 * (1 - 0.6 * tk)
            vv = CARD_V0 + (1 - CARD_V0) * tk          # qisqargan kartada ham uchi ingichkalashadi
            for j, sgn in enumerate((-1, 0, 1)):
                verts.append(pts[k] + nn * (hk + (bulge if sgn == 0 else 0)) + b * sgn * wk / 2)
                cnorm.append(nn)
                uu = (col + 0.5 + (sgn * 0.5 if not flipu else -sgn * 0.5) * 0.96) / 4
                uvs.append((uu, min(vv, 0.999)))
        for k in range(m - 1):
            for j in range(2):
                a_, b_ = o + k * 3 + j, o + k * 3 + j + 1
                c_, d_ = o + (k + 1) * 3 + j + 1, o + (k + 1) * 3 + j
                faces.append((a_, b_, c_, d_))
    V = np.array(verts)
    # yo'nalish: normal tashqariga
    out = []
    for f in faces:
        a_, b_, c_ = V[f[0]], V[f[1]], V[f[2]]
        if np.cross(b_ - a_, c_ - a_) @ (a_ - np.array([0, -0.01, 0.03])) < 0:
            f = tuple(reversed(f))
        out.append(f)
    return V, out, np.array(uvs), np.array(cnorm)


def face_point(x, z):
    """yuz oldidagi nuqta (berilgan x, z) va normal."""
    ths = np.linspace(-1.3, 1.3, 1200)
    xs, _ = head_point(ths, np.full_like(ths, z))
    th = np.interp(x, xs, ths)
    p, n = head_normal(np.array(th), np.array(z))
    return p, n


def build_brows():
    """qosh kartasi: teriga yopishgan (0.25 mm), shakl va yumshoq chet alfa teksturada."""
    verts, faces, uvs = [], [], []
    nu, nv = 17, 5
    for sg in (1, -1):
        o = len(verts)
        for i in range(nu):
            u = i / (nu - 1)
            x = 0.0085 + 0.0530 * u
            zb = 0.0470 + 0.0042 * max(0.0, 1 - ((x - 0.033) / 0.028) ** 2) - 0.0030 * float(smooth(0.045, 0.062, x))
            hh = 0.0050 - 0.0010 * u
            for j in range(nv):
                v = j / (nv - 1)
                p, n = face_point(sg * x, zb + (v - 0.5) * 2 * hh)
                verts.append(p + n * 0.00025)
                uvs.append((u, v * BROW_V1))
        for i in range(nu - 1):
            for k in range(nv - 1):
                f = (o + i * nv + k, o + (i + 1) * nv + k, o + (i + 1) * nv + k + 1, o + i * nv + k + 1)
                faces.append(f if sg > 0 else tuple(reversed(f)))
    return np.array(verts), faces, np.array(uvs)


def head_weights(p):
    """bosh-lokal p -> {suyak: w}"""
    x, y, z = p
    w_j = 0.0
    if y > -0.02:
        ax = abs(x)
        mouthy = float(smooth(0.030, 0.022, ax))
        s_in = float(smooth(Z_MOUTH + 0.0001, Z_MOUTH - 0.0008, z))
        s_out = float(smooth(Z_MOUTH + 0.006, Z_MOUTH - 0.026, z))
        w_j = mouthy * s_in + (1 - mouthy) * s_out
        w_j *= float(smooth(-0.02, 0.02, y)) * float(smooth(-0.099, -0.086, z) if z < -0.086 else 1.0)
    if w_j <= 0.001:
        return {'head': 1.0}
    return {'head': 1 - w_j, 'jaw': w_j}


HEAD_SHAPES = {}
SHAPE_NAMES = ['blink_L', 'blink_R', 'brow_up', 'brow_down', 'mouth_serious', 'mouth_focused', 'mouth_smile', 'jaw_open']


def head_all():
    basis, closed, faces, mats, grid = build_head()
    n_skin = len(basis)
    verts = [basis]
    W = [head_weights(p) for p in basis]
    allf, allm = list(faces), list(mats)
    shapes = {'blink_L': closed['L'], 'blink_R': closed['R']}
    for sd in ('L', 'R'):
        ev, ef, em = build_eye(sd)
        o = sum(len(v) for v in verts)
        verts.append(ev)
        W += [{'eye_' + sd: 1.0}] * len(ev)
        allf += [tuple(i + o for i in f) for f in ef]
        allm += em
    ear_cols = []
    for sg in (1, -1):
        ev, ef, ec = build_ear(sg)
        ear_cols.append(ec)
        o = sum(len(v) for v in verts)
        verts.append(ev)
        W += [{'head': 1.0}] * len(ev)
        allf += [tuple(i + o for i in f) for f in ef]
        allm += ['skin'] * len(ef)
    bv, bf, buv = build_brows()
    o = sum(len(v) for v in verts)
    verts.append(bv)
    W += [{'head': 1.0}] * len(bv)
    allf += [tuple(i + o for i in f) for f in bf]
    allm += ['hair_card'] * len(bf)
    brow_uv = (o, buv)
    n_brow_end = o + len(bv)
    n_brow_start = o
    # soch (qobiq + kartalar) shape key'larda qatnashmaydi — tana mesh'iga ('head' suyagiga 1.0) o'tkaziladi:
    # bosh mesh'ida 8 ta morph target har vertex uchun takrorlanadi (GLB ~1.7 MB ortiqcha)
    hv, hf, huv = build_hair()
    BODY.add(np.array([H2W(p) for p in hv]), hf, 'hair', [{'head': 1.0}] * len(hv), uv=huv)
    cv, cf, cuv, cn = build_hair_cards()
    o = BODY.add(np.array([H2W(p) for p in cv]), cf, 'hair_card', [{'head': 1.0}] * len(cv), uv=cuv)
    BODY.cn = (o, np.array([HR @ n_ for n_ in cn]))     # kartalar qobiq normalini oladi (tutam "chiziq"lari ko'rinmaydi)
    V_all = np.vstack(verts)
    n_all = len(V_all)
    # shape key'lar (faqat teri tarmog'ida)
    S = {}
    for nm in ('blink_L', 'blink_R'):
        s = V_all.copy()
        s[:n_skin] = shapes[nm]
        S[nm] = s
    S.update(expr_shapes(V_all, np.r_[np.arange(n_skin), np.arange(n_brow_start, n_brow_end)]))
    world = np.array([H2W(p) for p in V_all])
    world_shapes = {k: np.array([H2W(p) for p in v]) for k, v in S.items()}
    HEAD.add(world, allf, allm, W)
    UV = np.zeros((n_all, 2))
    UV[brow_uv[0]:brow_uv[0] + len(brow_uv[1])] = brow_uv[1]
    HEAD.uv = UV
    COLc = np.ones((n_all, 3))
    COLc[:n_skin] = skin_colors(V_all[:n_skin])
    rd = np.r_[RIMDARK, np.zeros(n_skin - len(RIMDARK), bool)]
    COLc[:n_skin][rd] = np.array([0.06, 0.04, 0.035])
    eo = n_skin
    for i in range(2):
        COLc[eo:eo + len(verts[1 + i])] = 1.0
        eo += len(verts[1 + i])
    COLc[eo:eo + len(verts[3]) + len(verts[4])] = np.vstack(ear_cols)
    HEAD.col = COLc
    HEAD_SHAPES.update(world_shapes)


def grid_curvature():
    """bosh to'ri uchun egrilik (1/m): >0 botiq (ariq), <0 qavariq."""
    B, NZ, NT = HEAD_GRID
    G = B[:NZ * NT].reshape(NZ, NT, 3)
    nb = [np.roll(G, 1, 1), np.roll(G, -1, 1)]
    up = np.vstack([G[:1], G[:-1]])
    dn = np.vstack([G[1:], G[-1:]])
    nb += [up, dn]
    a = nb[1] - nb[0]
    b = dn - up
    n = np.cross(b, a)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)
    rad = G - np.array([0, 0, 0.02])
    n *= np.sign(np.sum(n * rad, -1, keepdims=True))
    c = sum(np.sum((q - G) * n, -1) for q in nb) / 4
    d2 = sum(np.sum((q - G) ** 2, -1) for q in nb) / 4
    k = 2 * c / np.maximum(d2, 1e-10)
    k[0], k[-1] = 0, 0
    # yengil tekislash (shovqin)
    k = 0.5 * k + 0.125 * (np.roll(k, 1, 1) + np.roll(k, -1, 1) + np.vstack([k[:1], k[:-1]]) + np.vstack([k[1:], k[-1:]]))
    return k.ravel()


def skin_colors(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    c = np.tile(SKIN_RGB, (len(P), 1))
    front = smooth(0.0, 0.05, y)
    lipx = np.exp(-(ax * MW / 0.0250) ** 6)
    ztop, zbot = lip_borders(ax)
    m_lip = lipx * smooth(ztop + 0.0007, ztop - 0.0003, z) * smooth(zbot - 0.0008, zbot + 0.0004, z) * front
    blush = gauss(ax - 0.045, z + 0.004, 0.020, 0.018) * front
    beard = smooth(-0.014, -0.024, z) * smooth(-0.098, -0.080, z) * (1 - m_lip) * smooth(-0.03, 0.03, y)
    beard = np.maximum(beard, gauss(x, z + 0.024, 0.020, 0.006) * front * (1 - m_lip))
    socket = gauss(ax - 0.032, z - 0.027, 0.016, 0.011) * front
    c = c * (1 - 0.30 * beard[:, None]) + np.array([0.36, 0.30, 0.30]) * 0.30 * beard[:, None]
    c = c + np.array([0.085, -0.025, -0.015]) * blush[:, None]
    # qovoqlar sal pushti-qorong'i, peshona sarg'ishroq, past chastotali dog'lanish (teri "plastmassa" bo'lmasin)
    lids = (gauss(ax - 0.0315, z - 0.0335, 0.013, 0.006) + 0.7 * gauss(ax - 0.0315, z - 0.0225, 0.012, 0.004)) * front
    c = c + np.array([0.010, -0.008, -0.006]) * lids[:, None]
    c = c + np.array([0.012, 0.012, 0.0]) * gauss(x, z - 0.080, 0.035, 0.025)[:, None]
    mott = (np.sin(x * 310 + 1.3) * np.sin(z * 270 + 2.1) + 0.6 * np.sin(y * 420 + z * 190 + 0.7)
            + 0.4 * np.sin(x * 830 - z * 610 + 2.9)) / 2.0
    c = c * (1 + 0.035 * mott[:, None]) + np.array([0.018, -0.006, -0.006]) * np.clip(mott, 0, 1)[:, None]
    c = c * (1 - 0.07 * socket[:, None]) + np.array([0.52, 0.34, 0.30]) * 0.07 * socket[:, None]
    c = c * (1 - m_lip[:, None]) + np.array([0.50, 0.235, 0.215]) * m_lip[:, None]
    mline = np.exp(-((z - Z_MOUTH) / 0.0008) ** 2) * np.exp(-(ax * MW / 0.0240) ** 6) * front
    c = c * (1 - 0.62 * mline[:, None])
    # burun uchi/qanotlari sal qizilroq, teshiklar qorong'i
    nose_r = gauss(ax, z + 0.004, 0.010, 0.008) + 0.6 * gauss(ax - 0.013, z + 0.0105, 0.006, 0.005)
    c = c + np.array([0.065, -0.018, -0.012]) * (nose_r * front)[:, None]
    nost = gauss(ax - NOSTRIL[0], z - NOSTRIL[1], 0.0026, 0.0014) * front
    c = c * (1 - 0.55 * nost[:, None])
    # botiqlik soyasi (cavity) — ariqlar aniqroq ko'rinadi
    k = np.zeros(len(P))
    kg = grid_curvature()
    k[:len(kg)] = kg
    dark = np.clip((k - 90) / 700, 0, 1) * 0.20
    c = c * (1 - dark[:, None])
    return np.clip(c, 0, 1)


def expr_shapes(Vb, idx):
    P = Vb[idx]
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    front = smooth(0.02, 0.06, y)
    out = {}

    def mk(dx, dy, dz):
        s = Vb.copy()
        s[idx, 0] += dx * front
        s[idx, 1] += dy * front
        s[idx, 2] += dz * front
        return s
    # qoshlar
    brow = gauss(ax - 0.030, z - 0.050, 0.026, 0.014)
    out['brow_up'] = mk(0 * x, 0.0006 * brow, 0.0042 * brow + 0.0015 * gauss(x, z - 0.075, 0.04, 0.02))
    inner = gauss(ax - 0.018, z - 0.046, 0.014, 0.010)
    out['brow_down'] = mk(-np.sign(x) * 0.0022 * inner, 0.0012 * inner, -0.0030 * brow - 0.0010 * inner)
    # og'iz
    mouth = np.exp(-(ax / 0.030) ** 4) * gauss(0, z - Z_MOUTH, 1, 0.012)
    corner = gauss(ax - 0.025 / MW, z - Z_MOUTH, 0.010, 0.009)
    cheek = gauss(ax - 0.038, z + 0.012, 0.014, 0.014)
    out['mouth_smile'] = mk(np.sign(x) * (0.0032 * corner + 0.0008 * cheek),
                            -0.0022 * corner + 0.0018 * cheek,
                            0.0040 * corner + 0.0020 * cheek + 0.0010 * mouth * (ax / 0.025) ** 2)
    upper = np.exp(-(ax / 0.024) ** 4) * gauss(0, z + 0.034, 1, 0.006)
    lower = np.exp(-(ax / 0.022) ** 4) * gauss(0, z + 0.047, 1, 0.006)
    out['mouth_serious'] = mk(-np.sign(x) * 0.0006 * corner, -0.0012 * (upper + lower) - 0.0006 * corner,
                              -0.0016 * corner + 0.0007 * lower - 0.0004 * upper)
    out['mouth_focused'] = mk(-np.sign(x) * 0.0020 * corner, 0.0018 * (upper + lower) * (1 - 0.5 * corner),
                              0.0009 * lower - 0.0006 * upper - 0.0005 * corner)
    # jag' ochilishi: pastki qism TMJ atrofida 9° aylanadi
    wj = np.array([head_weights(p).get('jaw', 0.0) for p in P])
    piv = np.array([0, 0.0, 0.000])
    Rm = np.array(Matrix.Rotation(radians(9), 3, 'X'))
    rot = (P - piv) @ Rm.T + piv
    s = Vb.copy()
    s[idx] = P + (rot - P) * wj[:, None]
    out['jaw_open'] = s
    return out


# ================= BANKETKA =================
def rbox(bm, x0, x1, y0, y1, z0, z1, bev, segs=2):
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res['verts']
    for v in vs:
        v.co.x = x0 if v.co.x < 0 else x1
        v.co.y = y0 if v.co.y < 0 else y1
        v.co.z = z0 if v.co.z < 0 else z1
    if bev > 0:
        edges = list({e for v in vs for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=vs + edges, offset=bev, segments=segs, affect='EDGES', profile=0.5)


def bench():
    x0, x1 = CX - 0.30, CX + 0.30
    y0, y1 = BENCH_Y - 0.18, BENCH_Y + 0.18
    objs = []
    bm = bmesh.new()
    rbox(bm, x0 + 0.01, x1 - 0.01, y0 + 0.01, y1 - 0.01, SEAT_TOP - 0.055, SEAT_TOP, 0.018, 3)
    me = bpy.data.meshes.new('bench_cushion')
    bm.to_mesh(me)
    bm.free()
    bm = bmesh.new()
    zf = SEAT_TOP - 0.055
    rbox(bm, x0, x1, y0, y1, zf - 0.075, zf, 0.006, 2)
    for xs in (x0 + 0.03, x1 - 0.07):
        for ys in (y0 + 0.03, y1 - 0.07):
            rbox(bm, xs, xs + 0.04, ys, ys + 0.04, FLOOR, zf - 0.07, 0.004, 1)
    # yon tirgaklar
    for xs in (x0 + 0.04, x1 - 0.06):
        rbox(bm, xs, xs + 0.02, y0 + 0.05, y1 - 0.05, FLOOR + 0.12, FLOOR + 0.15, 0.003, 1)
    me2 = bpy.data.meshes.new('bench_frame')
    bm.to_mesh(me2)
    bm.free()
    me.materials.append(MATS['leather'])
    me2.materials.append(MATS['black_gloss'])
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new('bench', me2)
    COL.objects.link(ob)
    cu = bpy.data.objects.new('bench_cushion', me)
    COL.objects.link(cu)
    # bitta node: qo'shamiz
    bpy.ops.object.select_all(action='DESELECT')
    cu.select_set(True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    seat = bpy.data.objects.new('seat', None)
    seat.empty_display_size = 0.05
    COL.objects.link(seat)
    seat.parent = ob
    seat.location = (CX, -0.70, SEAT_TOP)
    return ob


# ================= YIG'ISH =================
torso()
for sd, sg in SIDES:
    arm(sd, sg)
    hand(sd, sg)
    leg(sd, sg)
neck()
head_all()


def make_mesh(acc, name):
    me = bpy.data.meshes.new(name)
    me.from_pydata(acc.v, [], acc.f)
    me.update()
    for k in MAT_NAMES:
        me.materials.append(MATS[k])
    me.polygons.foreach_set('material_index', [MI[m] for m in acc.m])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if acc.cn is not None:
        vn = np.array([v.vector for v in me.vertex_normals])
        o, cn = acc.cn
        vn[o:o + len(cn)] = cn
        me.normals_split_custom_set_from_vertices([tuple(map(float, n)) for n in vn])
    if acc.uv is None and any(u != (0.0, 0.0) for u in acc.uvl):
        acc.uv = np.array(acc.uvl)
    if acc.uv is not None:
        lay = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            us = [acc.uv[me.loops[li].vertex_index] for li in poly.loop_indices]
            umax = max(u[0] for u in us)
            for li, u in zip(poly.loop_indices, us):
                uu = u[0] + (HAIR_REPEAT if umax - u[0] > HAIR_REPEAT / 2 else 0)
                lay.data[li].uv = (uu, u[1])
    cols = acc.col
    if cols is None:
        cols = np.array([fc if fc is not None else SKIN_RGB if m == 'skin' else (1.0, 1.0, 1.0)
                         for m, fc in zip(acc.m, acc.fc)])
        per_face = True
    else:
        per_face = False
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    data = np.ones((len(me.loops), 4))
    for poly in me.polygons:
        for li in poly.loop_indices:
            data[li, :3] = cols[poly.index] if per_face else cols[me.loops[li].vertex_index]
    ca.data.foreach_set('color', data.astype(np.float32).ravel())
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    for i, w in enumerate(acc.w):
        for b, val in w.items():
            if val <= 1e-4:
                continue
            g = ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)
            g.add([i], float(val), 'REPLACE')
    return ob


body_ob = make_mesh(BODY, 'pianist_body')
head_ob = make_mesh(HEAD, 'pianist_head')
bench_ob = bench()


# ================= TEKSTURA VA AO (realizm 4, 30.12) =================
# Teri: UV (smart project, bosh + qo'l bitta atlasda) -> Cycles'da pozitsiya / vertex rang / AO bake ->
# numpy'da protsedural rang (dog'lanish, sepkil, g'ovak), roughness va normal (balandlik gradiyenti) -> JPEG.
# Kostyum: takrorlanuvchi jun (twill) normal xaritasi, AO vertex rangga bake qilinadi. Tarmoqdan hech narsa olinmaydi.
SKIN_TEX = 2048
FABRIC_TEX = 512
FABRIC_UV_M = 0.04          # kostyum UV birligi = 4 sm
BAKE_DIR = Path('/tmp/pianist_bake')


def _sel_faces(ob, fn):
    me = ob.data
    centers = np.array([p.center[:] for p in me.polygons])
    mats = np.array([p.material_index for p in me.polygons])
    return np.array([fn(c, m) for c, m in zip(centers, mats)], bool)


def uv_project(objs, sels, angle=60.0, margin=0.003):
    """sels[i] — obyekt i yuzlari maskasi. Faqat shu yuzlar UV oladi (bir packing)."""
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objs:
        if not ob.data.uv_layers:
            ob.data.uv_layers.new(name='UVMap')
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    for ob, sel in zip(objs, sels):
        bm = bmesh.from_edit_mesh(ob.data)
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            f.select_set(False)
        for f in bm.faces:
            if sel[f.index]:
                f.select_set(True)
        bmesh.update_edit_mesh(ob.data)
    bpy.ops.uv.smart_project(angle_limit=radians(angle), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')


def loops_uv(ob):
    me = ob.data
    uv = np.zeros(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get('uv', uv)
    return uv.reshape(-1, 2)


def set_loops_uv(ob, uv):
    ob.data.uv_layers.active.data.foreach_set('uv', uv.astype(np.float32).ravel())


def face_loop_mask(ob, sel):
    me = ob.data
    li = np.zeros(len(me.loops), bool)
    for p in me.polygons:
        if sel[p.index]:
            li[p.loop_start:p.loop_start + p.loop_total] = True
    return li


def uv_scale_m(ob, sel):
    """selected yuzlar uchun: metr / UV birlik."""
    me = ob.data
    uv = loops_uv(ob)
    a3 = a2 = 0.0
    for p in me.polygons:
        if not sel[p.index]:
            continue
        a3 += p.area
        L = list(range(p.loop_start, p.loop_start + p.loop_total))
        q = uv[L]
        a2 += 0.5 * abs(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]))
    return sqrt(a3 / max(a2, 1e-12))


def new_img(name, n, data=False, float_=False):
    img = bpy.data.images.new(name, n, n, alpha=False, float_buffer=float_, is_data=data)
    if data:
        try:
            img.colorspace_settings.name = 'Non-Color'
        except Exception:
            pass
    return img


def img_np(img):
    n = img.size[0]
    a = np.zeros(n * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], n, 4)


def save_jpeg(arr, name, data=False, quality=88):
    """arr (H,W,3) 0..1 -> JPEG fayl -> Blender'ga yuklab pack (glTF'ga JPEG bo'lib tushadi)."""
    BAKE_DIR.mkdir(parents=True, exist_ok=True)
    H, W = arr.shape[:2]
    tmp = bpy.data.images.new(name + '_tmp', W, H, alpha=False)
    rgba = np.concatenate([np.clip(arr, 0, 1), np.ones((H, W, 1))], 2).astype(np.float32)
    tmp.pixels.foreach_set(rgba.ravel())
    path = BAKE_DIR / (name + '.jpg')
    tmp.file_format = 'JPEG'
    tmp.save(filepath=str(path), quality=quality)       # baytlar to'g'ridan-to'g'ri (ko'rinish transformisiz)
    bpy.data.images.remove(tmp)
    img = bpy.data.images.load(str(path))
    img.name = name
    if data:
        img.colorspace_settings.name = 'Non-Color'
    img.pack()
    return img


def _hash3(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = (h ^ (h >> 13)) * 1274126177
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF)


def vnoise3(P, freq, seed=0):
    X = P * freq
    i = np.floor(X).astype(np.int64)
    f = X - i
    u = f * f * (3 - 2 * f)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out = out + w * _hash3(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm3(P, freq, octaves=4, seed=0):
    s, a, norm = 0.0, 1.0, 0.0
    for k in range(octaves):
        s = s + a * vnoise3(P, freq * 2 ** k, seed + 17 * k)
        norm += a
        a *= 0.5
    return s / norm


def blur2(a, sigma):
    r = int(3 * sigma) + 1
    k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma * sigma))
    k /= k.sum()
    a = np.apply_along_axis(lambda x: np.convolve(x, k, mode='same'), 0, a)
    return np.apply_along_axis(lambda x: np.convolve(x, k, mode='same'), 1, a)


def fabric_normal(n=FABRIC_TEX, seed=3):
    """takrorlanuvchi (tileable) jun twill: diagonal qovurg'alar + ip notekisligi + mayda tuk."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n] / n
    h = 0.5 + 0.5 * np.sin(2 * pi * 48 * (x + y))                       # twill diagonal (4 sm / 48 ~ 0.8 mm)
    h *= 0.8 + 0.2 * np.sin(2 * pi * 96 * (x - y))
    low = np.zeros((n, n))
    for _ in range(24):                                                  # ip qalinligi notekisligi (slub)
        fx, fy = rng.integers(1, 9), rng.integers(1, 9)
        low += np.sin(2 * pi * (fx * x + fy * y) + rng.random() * 2 * pi) / (fx + fy)
    low = (low - low.min()) / (low.max() - low.min())
    fuzz = rng.random((n, n))
    fuzz = np.real(np.fft.ifft2(np.fft.fft2(fuzz) * np.exp(-((np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None, :] ** 2) * n * n) / 2.0)))
    fuzz = (fuzz - fuzz.mean()) / (fuzz.std() + 1e-9)
    H = 0.6 * h + 0.9 * low + 0.25 * fuzz
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5
    gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 0.5
    k = 0.9
    N = np.stack([-gx * k, -gy * k, np.ones_like(H)], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    return save_jpeg(N * 0.5 + 0.5, 'pianist_fabric_normal', data=True, quality=90)


def bake_look(body, head):
    BAKE_DIR.mkdir(parents=True, exist_ok=True)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    try:
        scene.cycles.use_denoising = False
    except Exception:
        pass
    world = bpy.data.worlds.new('bake_world')
    world.light_settings.distance = 0.035
    scene.world = world
    # ---- vertex AO (oldin): yashirin teri yuzlari atlasga kirmaydi; kostyum/ko'ylak/satin rangiga AO ----
    face_ao = {}
    for ob in (body, head):
        ao_attr = ob.data.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER')
        colattr = ob.data.color_attributes['Color']
        ob.data.color_attributes.active_color = ao_attr
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        scene.cycles.samples = 48
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        ao = np.zeros(len(ob.data.loops) * 4, np.float32)
        ao_attr.data.foreach_get('color', ao)
        ao = ao.reshape(-1, 4)[:, 0]
        face_ao[ob.name] = np.array([ao[p.loop_start:p.loop_start + p.loop_total].mean() for p in ob.data.polygons])
        if ob is body:
            col = np.zeros(len(ob.data.loops) * 4, np.float32)
            colattr.data.foreach_get('color', col)
            col = col.reshape(-1, 4)
            BODY_LOOP_COL = col
            BODY_LOOP_AO = ao
        ob.data.color_attributes.active_color = colattr
        ob.data.color_attributes.remove(ob.data.color_attributes['AO'])
    print('BAKE vertex_ao ok')
    # ---- UV: teri atlasi (bosh terisi — soch ostidagisiz — va tanadagi teri) ----
    HRt = HR.T

    def head_skin(c, m):
        if m != MI['skin']:
            return False
        q = HRt @ (np.array(c) - HEAD_T)
        if q[2] < -0.0965:
            return False
        deg = abs(np.degrees(np.arctan2(q[0], q[1])))
        return q[2] < float(hairline_z(np.array(deg))) + 0.032
    skin_h = _sel_faces(head, lambda c, m: m == MI['skin'])
    skin_b = _sel_faces(body, lambda c, m: m == MI['skin'])
    sel_h = _sel_faces(head, head_skin)
    sel_b = skin_b & (face_ao[body.name] > 0.015)
    keep_head_uv = loops_uv(head)
    keep_body_uv = loops_uv(body) if body.data.uv_layers else None
    uv_project([body, head], [sel_b, sel_h], angle=55.0, margin=0.0025)
    if keep_body_uv is not None:
        uvb0 = loops_uv(body)
        lmb = face_loop_mask(body, sel_b)
        uvb0[~lmb] = keep_body_uv[~lmb]
        set_loops_uv(body, uvb0)
    # boshning soch/qosh/karta UV'lari tiklanadi (smart project faqat tanlanganlarni o'zgartiradi, ehtiyot uchun)
    uvh = loops_uv(head)
    lm = face_loop_mask(head, sel_h)
    uvh[~lm] = keep_head_uv[~lm]
    set_loops_uv(head, uvh)
    # yashirin teri yuzlari (soch ostida, yoqa/manjet ichida): atlas burchagidagi to'q rangli joyga
    RES_UV = 0.992
    for ob, sel, skin in ((body, sel_b, skin_b), (head, sel_h, skin_h)):
        uv_ = loops_uv(ob)
        lm_sel = face_loop_mask(ob, sel)
        lm_hid = face_loop_mask(ob, skin & ~sel)
        uv_[lm_sel] *= RES_UV - 0.004
        uv_[lm_hid] = (RES_UV + 0.002, RES_UV + 0.004) if ob is head else (RES_UV + 0.006, RES_UV + 0.004)
        set_loops_uv(ob, uv_)
    m_per_uv = uv_scale_m(body, sel_b)
    # ---- bake materiali ----
    bm_ = bpy.data.materials.new('skin_bake')
    bm_.use_nodes = True
    nt = bm_.node_tree
    for nd in list(nt.nodes):
        nt.nodes.remove(nd)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    tex = nt.nodes.new('ShaderNodeTexImage')
    nt.nodes.active = tex
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    vm = nt.nodes.new('ShaderNodeVectorMath')
    vm.operation = 'MULTIPLY_ADD'
    vm.inputs[1].default_value = (0.5, 0.5, 0.5)
    vm.inputs[2].default_value = (0.5, 0.5, 0.5)
    nt.links.new(geo.outputs['Position'], vm.inputs[0])
    ca = nt.nodes.new('ShaderNodeVertexColor')
    ca.layer_name = 'Color'
    dummy = bpy.data.images.new('bake_dummy', 8, 8)
    orig = {}
    for ob in (body, head):
        orig[ob.name] = [s.material for s in ob.material_slots]
        for s in ob.material_slots:
            if s.material is MATS['skin']:
                s.material = bm_
    tmp_nodes = []
    for k, m in MATS.items():
        if k == 'skin':
            continue
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = dummy
        m.node_tree.nodes.active = t
        tmp_nodes.append((m, t))
    bpy.ops.object.select_all(action='DESELECT')
    for ob in (body, head):
        ob.select_set(True)
    bpy.context.view_layer.objects.active = body
    N = SKIN_TEX
    res = {}
    for nm, src, typ, smp in (('pos', vm.outputs[0], 'EMIT', 1), ('vcol', ca.outputs['Color'], 'EMIT', 1), ('ao', None, 'AO', 32)):
        img = new_img('bake_' + nm, N, data=True, float_=True)
        tex.image = img
        if src is not None:
            nt.links.new(src, em.inputs['Color'])
        scene.cycles.samples = smp
        bpy.ops.object.bake(type=typ, margin=6, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')
        res[nm] = img_np(img)
        print('BAKE', nm, 'ok')
    # qamrov (margin'siz) — rang hisoblash uchun
    img = new_img('bake_cov', N, data=True)
    tex.image = img
    rgb = nt.nodes.new('ShaderNodeRGB')
    rgb.outputs[0].default_value = (1, 1, 1, 1)
    nt.links.new(rgb.outputs[0], em.inputs['Color'])
    scene.cycles.samples = 1
    bpy.ops.object.bake(type='EMIT', margin=0, use_clear=True, target='IMAGE_TEXTURES')
    cov = img_np(img)[..., 0] > 0.5
    col, ao = BODY_LOOP_COL, BODY_LOOP_AO
    base = {MI['suit']: (0.014, 0.014, 0.017), MI['satin']: (0.010, 0.010, 0.012), MI['shirt']: (0.80, 0.80, 0.78)}
    for p in body.data.polygons:
        L = slice(p.loop_start, p.loop_start + p.loop_total)
        if p.material_index in base:
            a = np.clip(ao[L], 0, 1) ** 0.9
            col[L, :3] = np.array(base[p.material_index]) * (0.22 + 0.78 * a)[:, None]
        elif p.material_index == MI['skin']:
            col[L, :3] = 1.0          # teri rangi teksturada (three.js COLOR_0 ni ko'paytiradi)
    body.data.color_attributes['Color'].data.foreach_set('color', col.ravel())
    head.data.color_attributes.remove(head.data.color_attributes['Color'])   # bosh: hamma narsa teksturada
    # ---- tiklash ----
    for ob in (body, head):
        for s, m in zip(ob.material_slots, orig[ob.name]):
            s.material = m
    for m, t in tmp_nodes:
        m.node_tree.nodes.remove(t)
    bpy.data.materials.remove(bm_)
    # ---- numpy: teri rangi, roughness, normal ----
    P = res['pos'][..., :3] * 2 - 1                    # dunyo (m)
    VC = res['vcol'][..., :3]
    AO = np.clip(res['ao'][..., 0], 0, 1)
    valid = np.any(res['pos'][..., :3] > 1e-5, axis=-1) | cov
    idx = np.nonzero(valid)
    Pv = P[idx]
    Lh = (Pv - HEAD_T) @ HR                             # bosh-lokal (HR ortogonal: lokal = HR^T (p - T))
    near_head = np.linalg.norm(Lh - np.array([0, 0, 0.02]), axis=1) < 0.16
    ax, zz, yy = np.abs(Lh[:, 0]), Lh[:, 2], Lh[:, 1]
    vc = VC[idx]
    nail = smooth(0.36, 0.40, vc[:, 2]) * (~near_head)
    ub, lb = lip_borders(ax)
    lip = np.exp(-(ax * MW / 0.0255) ** 6) * smooth(ub + 0.0012, ub - 0.0004, zz) * smooth(lb - 0.0012, lb + 0.0004, zz) * smooth(0.02, 0.05, yy) * near_head
    tz = (gauss(Lh[:, 0], zz - 0.070, 0.022, 0.030) + gauss(Lh[:, 0], zz - 0.010, 0.010, 0.030)) * smooth(0.03, 0.07, yy) * near_head
    # rang
    mott = fbm3(Pv, 35.0, 3, 1) - 0.5
    fine = fbm3(Pv, 260.0, 3, 2) - 0.5
    redn = np.clip(fbm3(Pv, 90.0, 3, 3) - 0.45, 0, 1)
    spots_mask = smooth(0.72, 0.78, fbm3(Pv, 140.0, 2, 4)) * smooth(0.70, 0.76, vnoise3(Pv, 700.0, 5))
    c = vc * np.array([0.93, 0.90, 0.86])               # sal qoraroq va iliqroq
    c = c * np.where(near_head, 1.0, 0.94)[:, None] * np.where(near_head[:, None], 1.0, np.array([1.0, 0.97, 0.94]))   # qo'l — sal qoraygan
    c = c * (1 + 0.10 * mott[:, None]) * (1 + 0.07 * fine[:, None])
    c = c + np.array([0.045, -0.012, -0.010]) * redn[:, None] * (1 - nail)[:, None]
    c = c * (1 - 0.12 * spots_mask[:, None] * (1 - nail - lip).clip(0, 1)[:, None])
    # qosh (teriga chizilgan yumshoq asos — ustidagi MASK karta faqat tuk beradi) va soch chizig'i soyasi
    bu = np.clip((ax - 0.0085) / 0.053, 0, 1)
    zb = 0.0470 + 0.0042 * np.clip(1 - ((ax - 0.033) / 0.028) ** 2, 0, None) - 0.0030 * smooth(0.045, 0.062, ax)
    hh = 0.0050 - 0.0010 * bu
    strands = vnoise3(np.stack([Lh[:, 0] * 1.0, Lh[:, 1], Lh[:, 2] * 0.25], 1), 1800.0, 8)
    brow = smooth(hh * 1.35, hh * 0.15, np.abs(zz - zb)) ** 1.4 * smooth(0.0, 0.10, bu) * smooth(1.0, 0.80, bu) * smooth(0.03, 0.05, yy) * near_head
    brow = brow * (0.55 + 0.45 * strands)
    c = c * (1 - 0.85 * brow[:, None]) + np.array([0.028, 0.019, 0.013]) * 0.85 * brow[:, None]
    degv = np.abs(np.degrees(np.arctan2(Lh[:, 0], Lh[:, 1])))
    zh = hairline_z(degv)
    roots = smooth(zh - 0.006, zh + 0.003, zz) * near_head * (zz > -0.06) * (yy < 0.09)
    roots = np.clip(roots * (0.75 + 0.5 * vnoise3(Pv, 2500.0, 9)), 0, 1)
    c = c * (1 - 0.88 * roots[:, None]) + np.array([0.040, 0.028, 0.021]) * 0.88 * roots[:, None]
    print('BAKE dbg brow>0.3: %d roots>0.3: %d lip>0.5: %d tz>0.5: %d nail>0.5: %d head: %d' % ((brow > 0.3).sum(), (roots > 0.3).sum(), (lip > 0.5).sum(), (tz > 0.5).sum(), (nail > 0.5).sum(), near_head.sum()))
    print('BAKE dbg zz range head', np.percentile(zz[near_head], [1, 50, 99]), 'yy', np.percentile(yy[near_head], [1, 50, 99]))
    ear = smooth(0.065, 0.072, ax) * near_head * smooth(-0.03, -0.02, zz) * smooth(0.055, 0.045, zz)
    c = c * (1 - 0.10 * ear[:, None])
    # g'ovaklar (UV fazosida, texel zichligi bir xil)
    rng = np.random.default_rng(9)
    pore = (rng.random((N, N)) > 0.955).astype(float)
    pore = blur2(pore, 0.8)
    pore = pore / (pore.max() + 1e-9)
    pv = pore[idx] * (1 - nail) * (1 - 0.7 * lip)
    pv = pv * (0.6 + 0.8 * tz.clip(0, 1) + 0.3 * near_head)
    c = c * (1 - 0.10 * pv[:, None])
    neckz = smooth(-0.055, -0.085, zz) * near_head            # bo'yin va bosh pasti: ikki mesh tutashuvi — AO chizig'i bermasin
    ao_v = np.maximum(AO[idx], 0.85 * neckz) ** 0.6
    tint = ao_v[:, None] + (1 - ao_v[:, None]) * np.array([0.70, 0.55, 0.50])
    c = c * tint
    COL = np.zeros((N, N, 3))
    COL[idx] = np.clip(c, 0, 1)
    # roughness
    r = 0.54 + 0.05 * (~near_head) - 0.12 * tz.clip(0, 1) - 0.16 * lip - 0.32 * nail + 0.06 * pv + 0.05 * fine
    ROUGH = np.full((N, N), 0.55)
    ROUGH[idx] = np.clip(r, 0.18, 0.85)
    # balandlik (m): g'ovak chuqurligi, mayda notekislik, lab ajinlari, bo'g'im burmalari
    h = -0.00012 * pv - 0.00006 * fine + 0.00006 * (fbm3(Pv, 1400.0, 2, 6) - 0.5)
    lipl = np.sin(ax * 2 * pi / 0.0011 + 3 * fbm3(Pv, 600.0, 1, 7))
    h += -0.00002 * lip * (0.5 + 0.5 * lipl)
    crease = np.zeros(len(Pv))
    for sd, sg in SIDES:
        hu = J['_hu_' + sd]
        for fn in FINGERS:
            for jn in ('02', '03') if fn != 'thumb' else ('03',):
                a = J['%s_%s_%s' % (fn, jn, sd)]
                b_ = J['tip_%s_%s' % (fn, sd)] if jn == '03' else J['%s_03_%s' % (fn, sd)]
                d = nrm(b_ - a)
                rel = Pv - a
                s_ = rel @ d
                rr = np.linalg.norm(rel - np.outer(s_, d), axis=1)
                dors = smooth(-0.002, 0.004, rel @ hu)
                crease += np.exp(-(s_ / 0.0040) ** 2) * (rr < 0.013) * dors * (0.5 + 0.5 * np.cos(2 * pi * s_ / 0.0016))
    h += -0.00006 * np.clip(crease, 0, 1)
    HGT = np.zeros((N, N))
    HGT[idx] = h
    # chekka texellarni to'ldirish (margin) — gradient sakramasin
    m_px = m_per_uv / N                                # 1 texel (m)
    gx = (np.roll(HGT, -1, 1) - np.roll(HGT, 1, 1)) / (2 * m_px)
    gy = (np.roll(HGT, -1, 0) - np.roll(HGT, 1, 0)) / (2 * m_px)
    vv = valid & np.roll(valid, 1, 0) & np.roll(valid, -1, 0) & np.roll(valid, 1, 1) & np.roll(valid, -1, 1)
    gx[~vv], gy[~vv] = 0, 0
    NRM = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    NRM /= np.linalg.norm(NRM, axis=-1, keepdims=True)
    # bo'sh texellar: eng yaqin rangni yoyish (mipmap chegarasida qora chiziq bo'lmasin)
    fill = np.array(SKIN_RGB) * 0.9
    COL[~valid] = fill
    rr_ = int(RES_UV * N)
    mid_ = (N + rr_) // 2
    COL[rr_:, rr_:mid_] = np.array([0.040, 0.028, 0.021])      # soch ostidagi teri — soch rangi
    COL[rr_:, mid_:] = np.array(SKIN_RGB) * np.array([0.50, 0.40, 0.38])   # yoqa/manjet ichi
    print('BAKE skin texel_mm=%.3f covered=%.2f' % (m_px * 1000, valid.mean()))
    col_img = save_jpeg(COL ** (1 / 2.2), 'pianist_skin_color', quality=88)
    nrm_img = save_jpeg(NRM * 0.5 + 0.5, 'pianist_skin_normal', data=True, quality=90)
    r2 = ROUGH.reshape(N // 2, 2, N // 2, 2).mean((1, 3))
    mr = np.stack([np.ones_like(r2), r2, np.zeros_like(r2)], -1)
    mr_img = save_jpeg(mr, 'pianist_skin_mr', data=True, quality=90)
    # ---- skin materiali: tekstura ----
    m = MATS['skin']
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    for l in list(b.inputs['Base Color'].links):
        nt.links.remove(l)
    t1 = nt.nodes.new('ShaderNodeTexImage')
    t1.image = col_img
    nt.links.new(t1.outputs['Color'], b.inputs['Base Color'])
    t2 = nt.nodes.new('ShaderNodeTexImage')
    t2.image = mr_img
    sp = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(t2.outputs['Color'], sp.inputs[0])
    nt.links.new(sp.outputs['Green'], b.inputs['Roughness'])
    nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
    t3 = nt.nodes.new('ShaderNodeTexImage')
    t3.image = nrm_img
    nm_ = nt.nodes.new('ShaderNodeNormalMap')
    nm_.inputs['Strength'].default_value = 1.0
    nt.links.new(t3.outputs['Color'], nm_.inputs['Color'])
    nt.links.new(nm_.outputs['Normal'], b.inputs['Normal'])
    # ---- kostyum UV (takrorlanuvchi mato) ----
    fab = MI['suit'], MI['shirt'], MI['satin']
    sel_s = _sel_faces(body, lambda c, m: m in fab)
    keep = loops_uv(body)
    uv_project([body], [sel_s], angle=50.0, margin=0.002)
    k = uv_scale_m(body, sel_s) / FABRIC_UV_M
    uvb = loops_uv(body)
    lm = face_loop_mask(body, sel_s)
    uvb[lm] = uvb[lm] * k
    uvb[~lm] = keep[~lm]
    set_loops_uv(body, uvb)
    fimg = fabric_normal()
    for key, strength in (('suit', 0.55), ('shirt', 0.25), ('satin', 0.15)):
        m = MATS[key]
        nt = m.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        ca2 = nt.nodes.new('ShaderNodeVertexColor')
        ca2.layer_name = 'Color'
        nt.links.new(ca2.outputs['Color'], b.inputs['Base Color'])
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = fimg
        nmn = nt.nodes.new('ShaderNodeNormalMap')
        nmn.inputs['Strength'].default_value = strength
        nt.links.new(t.outputs['Color'], nmn.inputs['Color'])
        nt.links.new(nmn.outputs['Normal'], b.inputs['Normal'])
    # vaqtinchalik bake rasmlari eksportga tushmasin
    for im in list(bpy.data.images):
        if im.name.startswith('bake_') or im.users == 0:
            bpy.data.images.remove(im)
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else scene.render.engine


if not ('--' in sys.argv and 'nobake' in sys.argv[sys.argv.index('--') + 1:]):
    bake_look(body_ob, head_ob)

STAGE = 'full'
if '--' in sys.argv and 'geo' in sys.argv[sys.argv.index('--') + 1:]:
    STAGE = 'geo'

if STAGE == 'full':
    # ================= RIG =================
    def build_rig():
        arm_d = bpy.data.armatures.new('pianist_rig')
        arm = bpy.data.objects.new('pianist', arm_d)
        COL.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        arm.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        eb = arm_d.edit_bones
        up_h = HR @ np.array([0, 0, 1.0])
        fw_h = HR @ np.array([0, 1.0, 0])
        spec = []   # (nom, bosh, dum, ota, z o'qi)
        spec.append(('root', J['root'], J['root'] + np.array([0, 0, 0.12]), None, SP_F))
        spec.append(('hips', J['hips'], J['spine_01'], 'root', SP_F))
        spec.append(('spine_01', J['spine_01'], J['spine_02'], 'hips', SP_F))
        spec.append(('spine_02', J['spine_02'], J['chest'], 'spine_01', SP_F))
        spec.append(('chest', J['chest'], J['neck'], 'spine_02', SP_F))
        spec.append(('neck', J['neck'], J['head'], 'chest', SP_F))
        spec.append(('head', J['head'], J['head'] + up_h * 0.15, 'neck', fw_h))
        spec.append(('jaw', H2W([0, 0.0, 0.0]), H2W([0, 0.085, -0.074]), 'head', -up_h))
        for sd in ('L', 'R'):
            spec.append(('eye_' + sd, H2W(EYES[sd]), H2W(EYES[sd] + np.array([0, 0.02, 0])), 'head', up_h))
        for sd, sg in SIDES:
            hu = J['_hu_' + sd]
            spec.append(('clavicle_' + sd, J['clavicle_' + sd], J['upperarm_' + sd], 'chest', np.array([0, 0, 1.0])))
            spec.append(('upperarm_' + sd, J['upperarm_' + sd], J['forearm_' + sd], 'clavicle_' + sd, np.array([0, -1.0, 0])))
            spec.append(('forearm_' + sd, J['forearm_' + sd], J['hand_' + sd], 'upperarm_' + sd, np.array([0, 0, 1.0])))
            spec.append(('hand_' + sd, J['hand_' + sd], J['hand_end_' + sd], 'forearm_' + sd, -hu))
            for fn in FINGERS:
                chain = [J[fn + '_01_' + sd], J[fn + '_02_' + sd], J[fn + '_03_' + sd], J['tip_' + fn + '_' + sd]]
                par = 'hand_' + sd
                for i in range(3):
                    nm = '%s_%02d_%s' % (fn, i + 1, sd)
                    spec.append((nm, chain[i], chain[i + 1], par, -hu if fn != 'thumb' else -J['_hu_' + sd] * 0.6 + J['_hs_' + sd] * 0.0 - hu * 0.4))
                    par = nm
            spec.append(('thigh_' + sd, J['thigh_' + sd], J['calf_' + sd], 'hips', np.array([0, 0, 1.0])))
            spec.append(('calf_' + sd, J['calf_' + sd], J['foot_' + sd], 'thigh_' + sd, np.array([0, 1.0, 0])))
            spec.append(('foot_' + sd, J['foot_' + sd], J['toe_' + sd], 'calf_' + sd, np.array([0, 0, 1.0])))
            spec.append(('toe_' + sd, J['toe_' + sd], J['toe_end_' + sd], 'foot_' + sd, np.array([0, 0, 1.0])))
        for nm, h, t, par, zax in spec:
            b = eb.new(nm)
            b.head = Vector(h)
            b.tail = Vector(t)
            b.align_roll(Vector(zax))
            if par:
                b.parent = eb[par]
            b.use_deform = True
        bpy.ops.object.mode_set(mode='OBJECT')
        for pb in arm.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        return arm
    
    
    arm_ob = build_rig()
    BONES = [b.name for b in arm_ob.data.bones]
    
    for ob in (body_ob, head_ob):
        ob.parent = arm_ob
        mod = ob.modifiers.new('armature', 'ARMATURE')
        mod.object = arm_ob
    
    # shape key'lar
    head_ob.shape_key_add(name='Basis')
    for nm in SHAPE_NAMES:
        kb = head_ob.shape_key_add(name=nm, from_mix=False)
        kb.data.foreach_set('co', HEAD_SHAPES[nm].astype(np.float32).ravel())
        kb.value = 0.0
    
    # empty'lar
    bpy.context.view_layer.update()
    
    
    def bone_empty(name, bone, world, rot=None, size=0.01):
        e = bpy.data.objects.new(name, None)
        e.empty_display_size = size
        COL.objects.link(e)
        e.parent = arm_ob
        e.parent_type = 'BONE'
        e.parent_bone = bone
        bpy.context.view_layer.update()
        M = Matrix.Translation(Vector(world))
        if rot is not None:
            M = M @ rot.to_4x4()
        e.matrix_world = M
        bpy.context.view_layer.update()
        return e
    
    
    for sd, sg in SIDES:
        for fn in FINGERS:
            bone_empty('tip_%s_%s' % (fn, sd), '%s_03_%s' % (fn, sd), J['tip_' + fn + '_' + sd])
        hb = arm_ob.data.bones['hand_' + sd]
        bone_empty('ik_hand_' + sd, 'root', J['hand_' + sd], hb.matrix_local.to_3x3(), 0.04)
        bone_empty('pole_elbow_' + sd, 'root', J['forearm_' + sd] + np.array([sg * 0.25, -0.12, -0.02]), None, 0.03)
    bone_empty('look_target', 'root', V(0, -0.10, 0.0), None, 0.05)
    
    
    # ---------- kliplar ----------
    def qaxis(bone, axis_world, deg):
        m = arm_ob.data.bones[bone].matrix_local.to_3x3()
        ax = (m.inverted() @ Vector(axis_world)).normalized()
        return Quaternion(ax, radians(deg))
    
    
    def qlocal(axis, deg):
        return Quaternion(Vector(axis), radians(deg))
    
    
    X_, Y_, Z_ = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    
    
    def fwd(bone, deg):            # oldinga egilish (dunyo X atrofida)
        return qaxis(bone, X_, -deg)
    
    
    def roll(bone, deg):           # yonga og'ish (dunyo Y atrofida), + = o'ngga
        return qaxis(bone, Y_, deg)
    
    
    def yaw(bone, deg):            # burilish (dunyo Z atrofida), + = chapga
        return qaxis(bone, Z_, deg)
    
    
    def compose(*qs):
        q = Quaternion()
        for x in qs:
            q = x @ q
        return q
    
    
    def set_pose(pose):
        for pb in arm_ob.pose.bones:
            pb.rotation_quaternion = pose.get(pb.name, Quaternion())
        bpy.context.view_layer.update()
    
    
    def read_pose():
        return {pb.name: pb.rotation_quaternion.copy() for pb in arm_ob.pose.bones}
    
    
    def solve_arm(sd, sg, target, hand_dir, palm_dir, pole):
        """2 suyakli analitik IK: pose_bone.matrix (armatura fazosida) orqali."""
        ua, fa, hd = (arm_ob.pose.bones[n + sd] for n in ('upperarm_', 'forearm_', 'hand_'))
        L1 = (arm_ob.data.bones['upperarm_' + sd].tail_local - arm_ob.data.bones['upperarm_' + sd].head_local).length
        L2 = (arm_ob.data.bones['forearm_' + sd].tail_local - arm_ob.data.bones['forearm_' + sd].head_local).length
        S = np.array(ua.head)
        T = np.asarray(target, float)
        d = min(np.linalg.norm(T - S), L1 + L2 - 1e-4)
        ax = nrm(T - S)
        T = S + ax * d
        a = (L1 ** 2 - L2 ** 2 + d ** 2) / (2 * d)
        h = sqrt(max(L1 ** 2 - a ** 2, 0))
        pd = np.asarray(pole, float) - S
        pd = nrm(pd - ax * (pd @ ax))
        E = S + ax * a + pd * h
        for pb, tgt in ((ua, E), (fa, T)):
            M = pb.matrix.copy()
            y = Vector(M.col[1][:3]).normalized()
            R = y.rotation_difference(Vector(nrm(tgt - np.array(pb.head))))
            Mn = (R.to_matrix() @ M.to_3x3()).to_4x4()
            Mn.translation = pb.head.copy()
            pb.matrix = Mn
            bpy.context.view_layer.update()
        Yv = Vector(nrm(hand_dir))
        Zv = Vector(palm_dir)
        Zv = (Zv - Yv * Zv.dot(Yv)).normalized()
        Xv = Yv.cross(Zv)
        Mh = Matrix((Xv, Yv, Zv)).transposed().to_4x4()
        Mh.translation = hd.head.copy()
        hd.matrix = Mh
        bpy.context.view_layer.update()
    
    
    FPS_ = FPS
    CLIPS = {}
    
    
    def make_clip(name, keys):
        """keys: [(kadr, {suyak: Quaternion})] — ko'rsatilmagan suyak kalitlanmaydi."""
        act = bpy.data.actions.new(name)
        slot = act.slots.new('OBJECT', arm_ob.name)
        strip = act.layers.new('base').strips.new(type='KEYFRAME')
        cb = strip.channelbag(slot, ensure=True)
        bones = sorted({b for _, pose in keys for b in pose})
        for b in bones:
            dp = 'pose.bones["%s"].rotation_quaternion' % b
            fcs = [cb.fcurves.new(dp, index=i) for i in range(4)]
            prev = None
            for fr, pose in keys:
                q = pose.get(b, Quaternion())
                if prev is not None and prev.dot(q) < 0:
                    q = -q
                prev = q
                for i in range(4):
                    fcs[i].keyframe_points.insert(fr, q[i], options={'FAST'})
        ad = arm_ob.animation_data or arm_ob.animation_data_create()
        tr = ad.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, int(keys[0][0]), act)
        try:
            st.action_slot = slot
        except Exception as e:
            print('WARN slot', e)
        tr.mute = False
        CLIPS[name] = (keys[0][0], keys[-1][0])
        return act
    
    
    ALL_IDENT = {b: Quaternion() for b in BONES}
    make_clip('pose_sit', [(0, ALL_IDENT), (FPS_, ALL_IDENT)])
    
    
    def loop_keys(n_frames, step, fn):
        out = []
        for f in range(0, n_frames + 1, step):
            ph = 2 * pi * f / n_frames
            out.append((f, fn(ph)))
        return out
    
    
    def breath(ph):
        w = (1 - cos(ph)) / 2
        return {'spine_02': fwd('spine_02', -0.6 * w), 'chest': fwd('chest', -1.1 * w), 'neck': fwd('neck', 1.2 * w),
                'head': fwd('head', 0.4 * w),
                'clavicle_R': qaxis('clavicle_R', Y_, -1.6 * w), 'clavicle_L': qaxis('clavicle_L', Y_, 1.6 * w)}
    
    
    make_clip('idle_breath', loop_keys(4 * FPS_, 5, breath))
    
    
    def sway_s(ph):
        s, w = sin(ph), (1 - cos(2 * ph)) / 2
        return {'spine_01': compose(roll('spine_01', 2.2 * s), fwd('spine_01', 1.0 * w)),
                'spine_02': roll('spine_02', 1.2 * s), 'chest': yaw('chest', 1.2 * s),
                'neck': roll('neck', -1.6 * s), 'head': compose(roll('head', -0.8 * s), fwd('head', 0.8 * w))}
    
    
    make_clip('sway_slow', loop_keys(4 * FPS_, 5, sway_s))
    
    
    def sway_f(ph):
        s, w = sin(ph), (1 - cos(ph)) / 2
        return {'spine_01': compose(fwd('spine_01', 1.4 * w), roll('spine_01', 0.9 * s)),
                'chest': fwd('chest', 0.5 * w), 'neck': fwd('neck', -0.8 * w),
                'head': fwd('head', 1.6 * (1 - cos(2 * ph)) / 2)}
    
    
    make_clip('sway_fast', loop_keys(FPS_, 3, sway_f))
    make_clip('nod', [(0, {'neck': Quaternion(), 'head': Quaternion()}),
                      (4, {'neck': fwd('neck', 2.0), 'head': fwd('head', 6.5)}),
                      (12, {'neck': Quaternion(), 'head': Quaternion()})])
    
    
    def lap_pose(spine_bend=None):
        set_pose({})
        base = {}
        if spine_bend:
            base.update(spine_bend)
            set_pose(base)
        for sd, sg in SIDES:
            tgt = V(sg * 0.112, -0.515, -0.074)
            hdir = nrm([-sg * 0.42, 0.88, -0.22])
            pole = np.array(arm_ob.pose.bones['forearm_' + sd].head) + np.array([sg * 0.30, -0.25, -0.05])
            solve_arm(sd, sg, tgt, hdir, (0, 0, -1), pole)
        p = read_pose()
        for sd, sg in SIDES:
            for fn in FINGERS:
                if fn == 'thumb':
                    p['thumb_02_' + sd] = qlocal(X_, -10)
                    continue
                p['%s_02_%s' % (fn, sd)] = qlocal(X_, -24)
                p['%s_03_%s' % (fn, sd)] = qlocal(X_, -12)
                p['%s_01_%s' % (fn, sd)] = qlocal(X_, -6)
        set_pose({})
        return p
    
    
    LAP = lap_pose()
    make_clip('hands_lap', [(0, ALL_IDENT), (int(0.35 * FPS_), {b: ALL_IDENT[b].slerp(LAP[b], 0.35) for b in BONES}),
                            (int(1.2 * FPS_), LAP)])
    BOW = {'spine_01': fwd('spine_01', 7.0), 'spine_02': fwd('spine_02', 8.0), 'chest': fwd('chest', 6.0),
           'neck': fwd('neck', 9.0), 'head': fwd('head', 12.0)}
    BOW_POSE = lap_pose(BOW)
    BOW_POSE.update(BOW)
    make_clip('bow_seated', [(0, LAP), (int(0.7 * FPS_), BOW_POSE), (int(1.5 * FPS_), BOW_POSE), (int(2.6 * FPS_), LAP)])
    set_pose({})
    arm_ob.animation_data.action = None
    

# ---------- statistika va eksport ----------
if '--' in sys.argv and 'tips' in sys.argv[sys.argv.index('--') + 1:]:
    for sd_ in ('R',):
        for f_ in FINGERS:
            print('TIP', f_, np.round(J['tip_%s_%s' % (f_, sd_)] - J['hand_' + sd_], 4), 'base', np.round(J['%s_01_%s' % (f_, sd_)] - J['hand_' + sd_], 4))
tris = {}
for ob in COL.objects:
    if ob.type == 'MESH':
        ob.data.calc_loop_triangles()
        tris[ob.name] = len(ob.data.loop_triangles)

OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=False,
                          export_cameras=False, export_lights=False, export_animations=STAGE == 'full',
                          export_animation_mode='ACTIONS', export_reset_pose_bones=True,
                          export_skins=True, export_morph=True, export_morph_normal=True,
                          export_tangents=False, export_vertex_color='MATERIAL')



def split_anim_accessors(path):
    """bir nechta sampler bo'lishgan output accessor'larni nusxalaydi (three.js makeClipAdditive joyida o'zgartiradi)."""
    raw = path.read_bytes()
    jl = struct.unpack('<I', raw[12:16])[0]
    g = json.loads(raw[20:20 + jl])
    bo = 20 + jl
    bl = struct.unpack('<I', raw[bo:bo + 4])[0]
    bin_ = bytearray(raw[bo + 8:bo + 8 + bl])
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    csize = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    seen, n_new = set(), 0
    for a in g.get('animations', []):
        for smp in a['samplers']:
            ai = smp['output']
            if ai not in seen:
                seen.add(ai)
                continue
            acc = dict(g['accessors'][ai])
            bv = g['bufferViews'][acc['bufferView']]
            assert 'sparse' not in acc and not bv.get('byteStride')
            ln = acc['count'] * ncomp[acc['type']] * csize[acc['componentType']]
            st = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
            while len(bin_) % 4:
                bin_.append(0)
            g['bufferViews'].append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': ln})
            bin_ += bin_[st:st + ln]
            acc['bufferView'] = len(g['bufferViews']) - 1
            acc.pop('byteOffset', None)
            g['accessors'].append(acc)
            smp['output'] = len(g['accessors']) - 1
            n_new += 1
    while len(bin_) % 4:
        bin_.append(0)
    g['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
    path.write_bytes(out)
    return n_new


N_SPLIT = split_anim_accessors(OUT) if STAGE == 'full' else 0

with open(OUT, 'rb') as fh:
    fh.read(12)
    ln, _ = struct.unpack('<II', fh.read(8))
    gltf = json.loads(fh.read(ln))
nodes = gltf['nodes']
names = [n.get('name') for n in nodes]
parent = {}
for i, n in enumerate(nodes):
    for c in n.get('children', []):
        parent[names[c]] = names[i]
need_bones = ['root', 'hips', 'spine_01', 'spine_02', 'chest', 'neck', 'head', 'eye_L', 'eye_R', 'jaw']
for sd in ('L', 'R'):
    need_bones += [b + '_' + sd for b in ('clavicle', 'upperarm', 'forearm', 'hand', 'thigh', 'calf', 'foot', 'toe')]
    need_bones += ['%s_%02d_%s' % (f, i, sd) for f in FINGERS for i in (1, 2, 3)]
need_empty = {'look_target': 'root', 'seat': 'bench'}
for sd in ('L', 'R'):
    need_empty['ik_hand_' + sd] = 'root'
    need_empty['pole_elbow_' + sd] = 'root'
    for f in FINGERS:
        need_empty['tip_%s_%s' % (f, sd)] = '%s_03_%s' % (f, sd)
problems = []
problems += ['suyak yo\'q: ' + b for b in need_bones if b not in names]
for e, par in need_empty.items():
    if e not in names:
        problems.append('empty yo\'q: ' + e)
    elif parent.get(e) != par:
        problems.append('%s otasi %s (kerak: %s)' % (e, parent.get(e), par))
meshes = {m['name']: m for m in gltf['meshes']}
mesh_nodes = {n['name']: n for n in nodes if 'mesh' in n}
for mn in ('pianist_body', 'pianist_head'):
    if mn not in mesh_nodes:
        problems.append('mesh yo\'q: ' + mn)
    elif 'skin' not in mesh_nodes[mn]:
        problems.append('skin yo\'q: ' + mn)
hm = gltf['meshes'][mesh_nodes['pianist_head']['mesh']] if 'pianist_head' in mesh_nodes else {}
tnames = (hm.get('extras') or {}).get('targetNames', [])
problems += ['shape key yo\'q: ' + k for k in SHAPE_NAMES if k not in tnames]
if any(w != 0 for w in hm.get('weights', [])):
    problems.append('morph default weights 0 emas: %s' % hm.get('weights'))
need_clips = ['pose_sit', 'idle_breath', 'sway_slow', 'sway_fast', 'nod', 'hands_lap', 'bow_seated']
anims = {a['name']: a for a in gltf.get('animations', [])}
problems += ['klip yo\'q: ' + c for c in need_clips if c not in anims]
outs = [smp['output'] for a in gltf.get('animations', []) for smp in a['samplers']]
if len(outs) != len(set(outs)):
    problems.append('kliplar output accessor bo\'lishadi')
joints = len(gltf['skins'][0]['joints']) if gltf.get('skins') else 0
size_mb = OUT.stat().st_size / 1e6
tri_pianist = tris.get('pianist_body', 0) + tris.get('pianist_head', 0)
mats = len(gltf.get('materials', []))
if joints > 65:
    problems.append('suyak > 65: %d' % joints)
if tri_pianist + tris.get('bench', 0) > 60000:
    problems.append('uchburchak > 60k (banketka bilan)')
if size_mb > 6:
    problems.append('GLB > 6 MB')
if mats > 10:
    problems.append('material > 10')
durs = {}
for a in gltf.get('animations', []):
    mx = 0.0
    for smp in a['samplers']:
        acc = gltf['accessors'][smp['input']]
        mx = max(mx, acc.get('max', [0])[0])
    durs[a['name']] = round(mx, 3)
print('PIANIST_STATS', json.dumps({
    'triangles': tri_pianist, 'triangles_bench': tris.get('bench', 0), 'total_with_bench': tri_pianist + tris.get('bench', 0),
    'budget_60k': tri_pianist + tris.get('bench', 0) <= 60000,
    'size_mb': round(size_mb, 2), 'materials': mats, 'joints': joints, 'morph_targets': tnames,
    'clips': durs, 'split_accessors': N_SPLIT, 'extensions': gltf.get('extensionsUsed', []), 'problems': problems}))
print('PIANIST_OK' if not problems else 'PIANIST_FAIL')
if problems:
    sys.exit(1)
