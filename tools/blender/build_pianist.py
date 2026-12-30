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
def make_mat(name, color, rough, metal=0.0, sheen=0.0, coat=0.0, cull=True):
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
    if sheen:
        setv('Sheen Weight', sheen)
        setv('Sheen Roughness', 0.5)
    if coat:
        setv('Coat Weight', coat)
        setv('Coat Roughness', 0.08)
    m.use_backface_culling = cull
    return m


MAT_NAMES = ['skin', 'suit', 'black_gloss', 'shirt', 'hair', 'eye_white', 'iris', 'leather']
MATS = {
    'skin': make_mat('pianist_skin', (0.70, 0.43, 0.32), 0.52, sheen=0.0),
    'suit': make_mat('pianist_suit', (0.013, 0.013, 0.016), 0.72, sheen=0.0),
    'black_gloss': make_mat('pianist_black_gloss', (0.010, 0.010, 0.011), 0.22, coat=0.5),
    'shirt': make_mat('pianist_shirt', (0.83, 0.83, 0.81), 0.62, sheen=0.0),
    'hair': make_mat('pianist_hair', (0.035, 0.022, 0.014), 0.70, cull=False),
    'eye_white': make_mat('pianist_eye_white', (0.78, 0.76, 0.72), 0.12),
    'iris': make_mat('pianist_iris', (0.10, 0.055, 0.025), 0.10),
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


skin_uses_vcol(MATS['skin'])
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
    col = np.array([0.050, 0.032, 0.020]) * (0.45 + 0.9 * h[..., None]) * (0.8 + 0.35 * low[..., None])
    rgba = np.concatenate([np.clip(col, 0, 1), np.ones((H, W, 1))], 2)
    img = bpy.data.images.new('pianist_hair_color', W, H)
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
    nmn = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(t2.outputs['Color'], nmn.inputs['Color'])
    nt.links.new(nmn.outputs['Normal'], b.inputs['Normal'])


hair_texture(MATS['hair'])


# ---------- geometriya yig'uvchi ----------
class Acc:
    def __init__(self):
        self.v, self.f, self.m, self.w = [], [], [], []
        self.uv = None
        self.col = None

    def add(self, verts, faces, mats, weights):
        o = len(self.v)
        verts = [tuple(map(float, p)) for p in verts]
        assert len(weights) == len(verts)
        self.v += verts
        self.f += [tuple(int(i) + o for i in f) for f in faces]
        if isinstance(mats, str):
            mats = [mats] * len(faces)
        self.m += list(mats)
        self.w += list(weights)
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
TORSO_SAMP, _ = catmull(TORSO_ROWS, [2, 3, 4, 4, 4, 4, 4, 3, 2, 2, 2, 1, 1])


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
        BODY.add(verts, faces, 'black_gloss', [torso_w(np.asarray(v)) for v in verts])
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
    C, idx = catmull(np.array(ctrl), [2, 5, 5, 3, 6])
    r = C[:, 3]
    C = C[:, :3]
    T, U, Sx = frames(C, [0, 1, 0])
    M = 16
    secs = [sect(M, ri, ri) for ri in r]
    verts, faces, st = loft(C, U, Sx, secs)
    s = arclen(C)
    sS, sE = s[idx[1]], s[idx[3]]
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
            (*H(0.010, 0.002, 0.0), 0.031, 0.013, 0.014),
            (*H(0.050, 0.000, 0.003), 0.041, 0.013, 0.015),
            (*H(0.082, -0.002, 0.004), 0.043, 0.011, 0.013),
            (*H(0.096, -0.002, 0.002), 0.040, 0.008, 0.009)]
    C, idx = catmull(np.array(ctrl), [2, 3, 3, 1])
    P = C[:, :3]
    Tt = np.tile(f, (len(P), 1))
    Uu = np.tile(u, (len(P), 1))
    Ss = np.cross(Uu, Tt)
    pos_is_thumb = float(Ss[0] @ s_thumb) > 0
    secs = []
    for j, c in enumerate(C):
        th = c[3] + 0.010 * float(smooth(0.0, 0.3, j / (len(C) - 1))) * float(smooth(0.85, 0.45, j / (len(C) - 1)))
        a_p, a_n = (th, c[3]) if pos_is_thumb else (c[3], th)
        secs.append(sect(16, a_p, c[4], c[5] + 0.003 * (th - c[3]) / 0.01, a_neg=a_n, n=2.6))
    verts, faces, st = loft(P, Uu, Ss, secs)
    s = arclen(P)
    W = [chain_w(s[i], ['forearm_' + sd, 'hand_' + sd], [(s[idx[1]], 0.014)]) for i in st]
    BODY.add(verts, faces, 'skin', W)
    J['hand_end_' + sd] = H(0.095, -0.006, 0.004)

    # barmoqlar: (yon siljish, oldinga, uzunliklar, bukilish burchaklari MCP/PIP/DIP, radius, yoyilish)
    spec = {
        'index': (0.026, 0.090, (0.041, 0.025, 0.020), (12, 50, 28), 0.0088, 4),
        'middle': (0.005, 0.094, (0.045, 0.028, 0.021), (12, 52, 28), 0.0091, 0),
        'ring': (-0.015, 0.090, (0.043, 0.026, 0.021), (12, 52, 28), 0.0087, -4),
        'pinky': (-0.033, 0.082, (0.034, 0.020, 0.018), (14, 48, 26), 0.0076, -9),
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
    cmc = H(0.010, 0.013, -0.010)
    d0 = nrm(f * 0.85 + s_thumb * 0.42 - u * 0.30)
    mcp = cmc + d0 * 0.038
    d1 = nrm(f * 0.90 + s_thumb * 0.22 - u * 0.36)
    ip = mcp + d1 * 0.028
    d2 = nrm(f * 0.80 + s_thumb * 0.08 - u * 0.60)
    tip = ip + d2 * 0.023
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
    secs = [sect(10, ri, ri * 0.88, ri * 0.98) for ri in r]
    verts, faces, st = loft(P, U, S, secs, cap0=True, cap1=True)
    verts[-1] = pts[-1] - tipdir * rt * 0.05
    s = arclen(P)
    cuts = [(s[idx[1]], blend[0]), (s[idx[2]], blend[1]), (s[idx[3]], blend[2])]
    W = [chain_w(s[i], bones, cuts) for i in st]
    BODY.add(verts, faces, 'skin', W)
    J['tip_' + fn + '_' + sd] = pts[-1]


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
    C, idx = catmull(np.array(ctrl), [2, 6, 3, 2, 3, 4, 4, 3])
    P = C[:, :3]
    T, U, S = frames(P, [0, 0, 1])
    secs = [sect(16, c[3], c[4], c[5], n=2.2) for c in C]
    verts, faces, st = loft(P, U, S, secs)
    s = arclen(P)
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
    secs = [sect(16, w, h / 2, h / 2, n=2.8, ny=3.2) for a, w, h in samp]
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
    C2 = np.array([N0 - NECK_D * 0.02, N0 + NECK_D * 0.010, N0 + NECK_D * 0.034, N0 + NECK_D * 0.040])
    T2, U2, S2 = frames(C2, [0, 1, 0])
    secs2 = [sect(18, a, b, c) for a, b, c in ((0.066, 0.063, 0.068), (0.064, 0.062, 0.066), (0.062, 0.060, 0.064), (0.060, 0.058, 0.062))]
    v2, f2, st2 = loft(C2, U2, S2, secs2, cap0=True, cap1=False)
    W2 = [chain_w(i, ['chest', 'neck'], [(1.0, 1.0)]) for i in st2]
    BODY.add(v2, f2, 'shirt', W2)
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
        BODY.add(v3, f3, 'black_gloss', [{'neck': 1.0}] * len(v3))
    P = np.array([c0 - NECK_D * 0.01, c0 + NECK_D * 0.01])
    T4, U4, S4 = frames(P, fr)
    v4, f4, st4 = loft(P, U4, S4, [sect(10, 0.008, 0.007), sect(10, 0.008, 0.007)])
    BODY.add(v4 + fr * 0.002, f4, 'black_gloss', [{'neck': 1.0}] * len(v4))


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
EYE_X, EYE_Z, EYE_R = 0.0315, 0.029, 0.0118


def hprof(z):
    return (np.interp(z, HZ, HW_), np.interp(z, HZ, HF_), np.interp(z, HZ, HB_), np.interp(z, HZ, HNF))


def base_xy(th, z):
    W, F, B, nf = hprof(z)
    c, s = np.cos(th), np.sin(th)
    nb = 2.05
    front = c >= 0
    n = np.where(front, nf, nb)
    x = W * np.sign(s) * np.abs(s) ** (2 / n)
    y = np.where(front, F, -B) * np.abs(c) ** (2 / n)
    return x, y


def face_disp(x, z):
    """yuz relyefi (y bo'yicha siljish)."""
    ax = np.abs(x)
    d = np.zeros_like(x)
    # burun
    zt = -0.003
    up = np.clip((0.036 - z) / (0.036 - zt), 0, 1)
    hn = np.where(z >= zt, 0.024 * up ** 1.25,
                  0.024 * np.sqrt(np.clip(1 - ((zt - z) / 0.013) ** 2, 0, 1)))
    wn = np.interp(z, [-0.016, -0.010, -0.003, 0.010, 0.025, 0.036], [0.0115, 0.0125, 0.0098, 0.0078, 0.0070, 0.0082])
    d += hn * np.exp(-(ax / wn) ** 2.4)
    d += 0.0068 * gauss(ax - 0.0120, z + 0.0098, 0.0050, 0.0048)          # burun qanotlari
    d -= 0.004 * gauss(x, z - 0.037, 0.010, 0.007)                      # burun ko'prigi chuquri
    d += 0.0038 * gauss(ax - 0.031, z - 0.048, 0.020, 0.0075)           # qosh suyagi
    d -= 0.0060 * gauss(ax - 0.032, z - 0.028, 0.016, 0.011)            # ko'z chuquri
    d += 0.0035 * gauss(x, z - 0.075, 0.035, 0.03)                      # peshona
    d += 0.0035 * gauss(ax - 0.047, z - 0.008, 0.016, 0.013)            # yonoq suyagi
    d -= 0.0012 * gauss(ax - 0.047, z + 0.032, 0.014, 0.014)            # yonoq chuquri
    d -= 0.0018 * gauss(ax - 0.022, z + 0.020, 0.005, 0.010)            # nazolabial
    d += 0.0055 * np.exp(-(ax / 0.022) ** 4) * gauss(0, z + 0.034, 1, 0.0058)   # ustki lab
    d += 0.0068 * np.exp(-(ax / 0.020) ** 4) * gauss(0, z + 0.047, 1, 0.0052)   # pastki lab
    d -= 0.0016 * gauss(x, z + 0.024, 0.0035, 0.005)                    # filtrum
    d -= 0.0024 * np.exp(-(ax / 0.017) ** 2) * gauss(0, z + 0.0585, 1, 0.0038)   # lab osti chuquri
    d += 0.0075 * np.exp(-(ax / 0.017) ** 2) * gauss(0, z + 0.071, 1, 0.0085)   # iyak
    d -= 0.0055 * np.exp(-(ax / 0.024) ** 6) * np.exp(-((z - Z_MOUTH) / 0.0011) ** 2)  # og'iz chizig'i
    d -= 0.0025 * gauss(ax - 0.025, z - Z_MOUTH, 0.004, 0.004)          # og'iz burchagi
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
    return x, y


def eye_center(sg):
    # yuz yuzasi (ko'z joyida) — sonli qidiruv
    ths = np.linspace(0, 1.2, 600) * sg
    x, y = head_point(ths, np.full_like(ths, EYE_Z))
    k = np.argmin(np.abs(x - sg * EYE_X))
    return np.array([sg * EYE_X, y[k] + 0.0016 - EYE_R, EYE_Z])


EYES = {'R': eye_center(1.0), 'L': eye_center(-1.0)}
R_LID = EYE_R + 0.0011


def almond(dx, dz):
    """>0 — ko'z ochig'i ichida (m)."""
    a = 0.0148
    q = np.clip(1 - ((dx - 0.001) / a) ** 2, 0, None)
    zu = 0.0033 * q ** 0.8 + 0.0004
    q2 = np.clip(1 - ((dx + 0.0015) / a) ** 2, 0, None)
    zl = -0.0046 * q2 ** 0.9 - 0.0004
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
    th_front = np.linspace(-radians(60), radians(60), 49)
    th_back = np.linspace(radians(60), 2 * pi - radians(60), 23)[1:-1]
    TH = np.concatenate([th_front, th_back])
    TH = np.where(TH > pi, TH - 2 * pi, TH)
    order = np.argsort(TH)
    TH = TH[order]
    # z namunalari
    zs = list(np.linspace(-0.098, -0.060, 14))
    zs += list(np.arange(-0.0575, -0.0415, 0.0022))
    zs += [Z_MOUTH - 0.0006, Z_MOUTH + 0.0006]
    zs += list(np.arange(-0.0372, 0.012, 0.0025))
    zs += list(np.arange(0.0130, 0.0480, 0.0016))
    zs += list(np.arange(0.0500, 0.1460, 0.0050))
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
    for sd in EYES:
        cl, op, sdv, dx, dz = eye_region(P, sd)
        sel = (np.abs(dx) < 0.03) & (np.abs(dz) < 0.025) & (P[:, 1] > 0.03)
        basis[sel] = op[sel]
        regs[sd] = (sel, cl)
        rimdark |= sel & (sdv > -0.0016) & (sdv < 0.0004) & (dz > 0.0)
    for sd, (sel, cl) in regs.items():
        closed[sd] = basis.copy()
        closed[sd][sel] = cl[sel]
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
                m = 'black_gloss'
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
    nu, nv = 18, 12
    verts, faces, mats = [], [], []
    for i in range(nv + 1):
        a = pi * i / nv                     # 0 = oldi (+y)
        for k in range(nu):
            b = 2 * pi * k / nu
            r = EYE_R
            if a < radians(30):
                r = EYE_R + 0.0008 * cos(a / radians(30) * pi / 2)
            verts.append(e + r * np.array([sin(a) * cos(b), cos(a), sin(a) * sin(b)]))
    vlist = []
    for i in range(nv):
        for k in range(nu):
            k1 = (k + 1) % nu
            a, b, c, d = i * nu + k, i * nu + k1, (i + 1) * nu + k1, (i + 1) * nu + k
            faces.append((a, b, c, d))
            ang = pi * (i + 0.5) / nv
            mats.append('black_gloss' if ang < radians(9) else 'iris' if ang < radians(28) else 'eye_white')
    # ko'z sal pastga qaraydi (klavishlar): -8°
    Rm = np.array(Matrix.Rotation(radians(-10), 3, 'X'))
    verts = [e + Rm @ (np.asarray(v) - e) for v in verts]
    return np.array(verts), faces, mats


def build_ear(sg):
    c = np.array([sg * 0.0735, -0.010, 0.016])
    nu, nv = 14, 7
    verts, faces = [], []
    for i in range(nv + 1):
        t = i / nv
        for k in range(nu):
            a = 2 * pi * k / nu
            ry, rz = 0.017 * (1 - 0.15 * t), 0.030 * (1 - 0.1 * t)
            py = ry * cos(a) * (1 - t * 0.55)
            pz = rz * sin(a) * (1 - t * 0.35) - 0.003 * t
            # quloq: orqa qirrasi boshdan ko'proq chiqadi, ichi botiq
            out = 0.004 + 0.013 * t * (0.5 - 0.5 * cos(a)) * (1 - 0.3 * sin(a))
            if i == nv:
                out -= 0.004
            verts.append(c + np.array([sg * out, py - 0.004 * t, pz]))
    for i in range(nv):
        for k in range(nu):
            k1 = (k + 1) % nu
            a, b, cc, d = i * nu + k, i * nu + k1, (i + 1) * nu + k1, (i + 1) * nu + k
            faces.append((a, b, cc, d) if sg > 0 else (a, d, cc, b))
    # tashqi yuz qopqog'i (botiq)
    cen = c + np.array([sg * 0.006, -0.006, -0.002])
    ci = len(verts)
    verts.append(cen)
    o = nv * nu
    for k in range(nu):
        k1 = (k + 1) % nu
        faces.append((o + k, o + k1, ci) if sg > 0 else (o + k1, o + k, ci))
    # tilt
    Rm = np.array(Matrix.Rotation(radians(-12 * 1), 3, 'X'))
    verts = [c + Rm @ (np.asarray(v) - c) for v in verts]
    return np.array(verts), faces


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


HAIRLINE = ([0, 20, 35, 48, 58, 66, 72, 80, 86, 95, 110, 122, 140, 180],
            [0.103, 0.100, 0.093, 0.090, 0.074, 0.044, 0.014, 0.010, 0.030, 0.050, 0.046, 0.012, -0.030, -0.046])


def build_hair():
    """soch qobig'i: qatorlar soch chizig'iga parallel, pastki qirrasi teri ostiga kiradi."""
    th = np.linspace(-pi, pi, 73)[:-1]
    vs = np.array([0.0, 0.025, 0.06, 0.11, 0.18, 0.27, 0.37, 0.48, 0.59, 0.70, 0.80, 0.89, 0.96, 1.0])
    deg = np.degrees(np.abs(th))
    zh = np.interp(deg, *HAIRLINE)
    ztop = 0.1455
    TT, VV = np.meshgrid(th, vs)
    ZZ = zh[None, :] + (ztop - zh[None, :]) * VV
    P, Nn = head_normal(TT, ZZ)
    D = np.degrees(np.abs(TT))
    full = 0.0062 + 0.0050 * smooth(0.03, 0.12, ZZ) + 0.0020 * smooth(120, 170, D) * smooth(0.05, -0.02, ZZ)
    full += 0.0040 * smooth(0.085, 0.125, ZZ) * smooth(60, 5, D)          # old tepada hajm
    full -= 0.0020 * smooth(75, 95, D) * smooth(0.06, 0.02, ZZ)           # quloq usti kalta
    ramp = smooth(0.0, 0.10, VV)
    off = -0.0012 + (full + 0.0012) * ramp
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


def face_point(x, z):
    """yuz oldidagi nuqta (berilgan x, z) va normal."""
    ths = np.linspace(-1.3, 1.3, 1200)
    xs, _ = head_point(ths, np.full_like(ths, z))
    th = np.interp(x, xs, ths)
    p, n = head_normal(np.array(th), np.array(z))
    return p, n


def build_brows():
    verts, faces = [], []
    for sg in (1, -1):
        xs = np.linspace(0.011, 0.058, 13)
        o = len(verts)
        for x in xs:
            zb = 0.0478 + 0.0045 * max(0.0, 1 - ((x - 0.031) / 0.026) ** 2) - 0.0035 * float(smooth(0.042, 0.058, x))
            hw = 0.0028 * float(smooth(0.008, 0.018, x)) * (1 - 0.70 * float(smooth(0.032, 0.058, x))) + 0.0006
            for j, (dz, off) in enumerate(((-hw, 0.0004), (-hw * 0.3, 0.0013), (hw * 0.5, 0.0013), (hw, 0.0004))):
                p, n = face_point(sg * x, zb + dz + 0.0008 * (x - 0.03) / 0.03 * (j - 1.5))
                verts.append(p + n * off)
        nc = 4
        for i in range(len(xs) - 1):
            for k in range(nc - 1):
                f = (o + i * nc + k, o + (i + 1) * nc + k, o + (i + 1) * nc + k + 1, o + i * nc + k + 1)
                faces.append(f if sg > 0 else tuple(reversed(f)))
    return np.array(verts), faces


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
    for sg in (1, -1):
        ev, ef = build_ear(sg)
        o = sum(len(v) for v in verts)
        verts.append(ev)
        W += [{'head': 1.0}] * len(ev)
        allf += [tuple(i + o for i in f) for f in ef]
        allm += ['skin'] * len(ef)
    bv, bf = build_brows()
    o = sum(len(v) for v in verts)
    verts.append(bv)
    W += [{'head': 1.0}] * len(bv)
    allf += [tuple(i + o for i in f) for f in bf]
    allm += ['hair'] * len(bf)
    n_brow_end = o + len(bv)
    n_brow_start = o
    hv, hf, huv = build_hair()
    o = sum(len(v) for v in verts)
    hair_uv = (o, huv)
    verts.append(hv)
    W += [{'head': 1.0}] * len(hv)
    allf += [tuple(i + o for i in f) for f in hf]
    allm += ['hair'] * len(hf)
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
    UV[hair_uv[0]:hair_uv[0] + len(hair_uv[1])] = hair_uv[1]
    HEAD.uv = UV
    COLc = np.ones((n_all, 3))
    COLc[:n_skin] = skin_colors(V_all[:n_skin])
    rd = np.r_[RIMDARK, np.zeros(n_skin - len(RIMDARK), bool)]
    COLc[:n_skin][rd] = np.array([0.06, 0.04, 0.035])
    eo = n_skin
    for i in range(2):
        COLc[eo:eo + len(verts[1 + i])] = 1.0
        eo += len(verts[1 + i])
    COLc[eo:eo + len(verts[3]) + len(verts[4])] = SKIN_RGB * np.array([1.03, 0.96, 0.95])
    HEAD.col = COLc
    HEAD_SHAPES.update(world_shapes)


def skin_colors(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    c = np.tile(SKIN_RGB, (len(P), 1))
    front = smooth(0.0, 0.05, y)
    lipx = np.exp(-(ax / 0.0235) ** 6)
    ztop = -0.0310 - 0.0028 * (ax / 0.024) ** 2 + 0.0010 * np.exp(-((ax - 0.005) / 0.003) ** 2)
    zbot = -0.0520 + 0.0068 * (ax / 0.022) ** 2
    m_lip = lipx * smooth(ztop + 0.0012, ztop - 0.0006, z) * smooth(zbot - 0.0012, zbot + 0.0006, z) * front
    blush = gauss(ax - 0.045, z + 0.004, 0.020, 0.018) * front
    beard = smooth(-0.014, -0.024, z) * smooth(-0.098, -0.080, z) * (1 - m_lip) * smooth(-0.03, 0.03, y)
    beard = np.maximum(beard, gauss(x, z + 0.024, 0.020, 0.006) * front * (1 - m_lip))
    socket = gauss(ax - 0.032, z - 0.027, 0.016, 0.011) * front
    c = c * (1 - 0.30 * beard[:, None]) + np.array([0.36, 0.30, 0.30]) * 0.30 * beard[:, None]
    c = c + np.array([0.05, -0.02, -0.01]) * blush[:, None]
    c = c * (1 - 0.15 * socket[:, None]) + np.array([0.50, 0.33, 0.30]) * 0.15 * socket[:, None]
    c = c * (1 - m_lip[:, None]) + np.array([0.52, 0.25, 0.22]) * m_lip[:, None]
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
    corner = gauss(ax - 0.025, z - Z_MOUTH, 0.010, 0.009)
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
        cols = np.array([SKIN_RGB if m == 'skin' else (1.0, 1.0, 1.0) for m in acc.m])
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
joints = len(gltf['skins'][0]['joints']) if gltf.get('skins') else 0
size_mb = OUT.stat().st_size / 1e6
tri_pianist = tris.get('pianist_body', 0) + tris.get('pianist_head', 0)
mats = len(gltf.get('materials', []))
if joints > 65:
    problems.append('suyak > 65: %d' % joints)
if tri_pianist > 60000:
    problems.append('uchburchak > 60k')
if size_mb > 8:
    problems.append('GLB > 8 MB')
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
    'triangles': tri_pianist, 'triangles_bench': tris.get('bench', 0), 'budget_doc_30k': tri_pianist <= 30000,
    'size_mb': round(size_mb, 2), 'materials': mats, 'joints': joints, 'morph_targets': tnames,
    'clips': durs, 'extensions': gltf.get('extensionsUsed', []), 'problems': problems}))
print('PIANIST_OK' if not problems else 'PIANIST_FAIL')
if problems:
    sys.exit(1)
