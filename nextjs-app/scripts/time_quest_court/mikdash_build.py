# The Temple model as real geometry: boxes, cylinders and ellipsoids measured in amot (after Mishnah Middot), one mesh
# per material, with stone courses drawn by the shader. Written on 2026-12-23 for a film test and used here unchanged;
# render_court.py executes this file and then adds the game camera. The course heights are an assumption for the look.
import bpy, json, math, sys, time, os
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = args[0], args[1]
ENGINE = args[2] if len(args) > 2 else 'cycles'
SAMPLES = int(args[3]) if len(args) > 3 else 256
WIDTH = int(args[4]) if len(args) > 4 else 1920
VIEW = args[5] if len(args) > 5 else '1'
T0 = time.time()

COL = dict(stone=(.93,.85,.70), marble=(.97,.94,.87), pave=(.87,.79,.64), step=(.90,.83,.70), plaster=(.98,.97,.94),
           ramp=(.95,.94,.90), gold=(1.,.72,.22), bronze=(.80,.50,.24), wood=(.34,.19,.10), dark=(.10,.08,.07),
           red=(.72,.10,.08), fire=(1.,.45,.08), glow=(1.,.85,.45), ash=(.55,.53,.5), clay=(.72,.40,.25),
           water=(.30,.52,.60), linen=(.95,.93,.87), wool1=(.45,.32,.22), wool2=(.28,.36,.50), wool3=(.55,.22,.17),
           skin=(.72,.52,.38), ground=(.62,.57,.36), house=(.80,.68,.50), tree=(.30,.38,.17))
VIEWS = {'1': ((790, -250, 270), (165, 4, 22), 38), '2': ((322, -9, 13.5), (150, 0, 42), 74),
         '3': ((186, -52, 52), (118, 12, 30), 78), '5': ((480, -215, 400), (170, -6, 8), 43)}
SUN = Vector((.78, -.80, .62)).normalized()
# course height and block length in amot, per material: an assumption for the look, not a measurement of Middot
COURSES = dict(stone=(2.5, 6.), marble=(3., 7.), house=(1.3, 2.6), step=(.5, 4.), pave=(1., 3.))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
prims = json.load(open(SRC, encoding='utf-8'))['prims']

def srgb_to_linear(c): return tuple(((v / 12.92) if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c)

def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    base = srgb_to_linear(COL.get(name, (.8, .8, .8))) + (1,)
    b.inputs['Base Color'].default_value = base
    b.inputs['Roughness'].default_value = .85
    if name in ('gold', 'bronze'):
        b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .38 if name == 'gold' else .45
        if name == 'gold': b.inputs['Base Color'].default_value = (1., .62, .12, 1)
    elif name == 'water':
        b.inputs['Roughness'].default_value = .08
    elif name in ('fire', 'glow'):
        b.inputs['Emission Color'].default_value = base; b.inputs['Emission Strength'].default_value = 6 if name == 'fire' else 3
    elif name in COURSES or name in ('ramp', 'ground', 'plaster'):
        N = nt.nodes; L = nt.links
        def math_(op, x, y=None, clamp=False):
            n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
            for i, v in enumerate((x, y)):
                if v is None: continue
                if isinstance(v, (int, float)): n.inputs[i].default_value = v
                else: L.new(v, n.inputs[i])
            return n.outputs[0]
        geo = N.new('ShaderNodeNewGeometry'); xyz = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], xyz.inputs[0])
        nrm = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], nrm.inputs[0])
        # weathering: one large soft variation in world space, so no wall repeats another
        n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = .03; n1.inputs['Detail'].default_value = 6
        L.new(geo.outputs['Position'], n1.inputs['Vector'])
        shade = math_('ADD', math_('MULTIPLY', n1.outputs[0], .30), .82)
        n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 1.4; n2.inputs['Detail'].default_value = 3
        L.new(geo.outputs['Position'], n2.inputs['Vector']); height = n2.outputs[0]
        if name in COURSES:
            h, ln = COURSES[name]
            flat = math_('GREATER_THAN', math_('ABSOLUTE', nrm.outputs['Z']), .5)       # 1 on floors and roofs
            wall = math_('SUBTRACT', 1, flat)
            # walls: courses h high, blocks ln long, each course shifted half a block
            zc = math_('DIVIDE', xyz.outputs['Z'], h); row = math_('FLOOR', zc)
            u = math_('ADD', math_('DIVIDE', math_('ADD', xyz.outputs['X'], xyz.outputs['Y']), ln), math_('MULTIPLY', row, .5))
            jw = math_('MAXIMUM', math_('LESS_THAN', math_('FRACT', zc), .07 / h * 1.6), math_('LESS_THAN', math_('FRACT', u), .10 / ln * 1.6))
            # floors: square paving ln by ln
            fx = math_('DIVIDE', xyz.outputs['X'], ln); fy = math_('DIVIDE', xyz.outputs['Y'], ln)
            jf = math_('MAXIMUM', math_('LESS_THAN', math_('FRACT', fx), .12 / ln), math_('LESS_THAN', math_('FRACT', fy), .12 / ln))
            joint = math_('ADD', math_('MULTIPLY', jw, wall), math_('MULTIPLY', jf, flat))
            # every block its own slight tone
            cw = N.new('ShaderNodeCombineXYZ'); L.new(math_('FLOOR', u), cw.inputs[0]); L.new(row, cw.inputs[1])
            cf = N.new('ShaderNodeCombineXYZ'); L.new(math_('FLOOR', fx), cf.inputs[0]); L.new(math_('FLOOR', fy), cf.inputs[1]); cf.inputs[2].default_value = 7
            pick = N.new('ShaderNodeMix'); pick.data_type = 'VECTOR'; L.new(flat, pick.inputs['Factor'])
            L.new(cw.outputs[0], pick.inputs['A']); L.new(cf.outputs[0], pick.inputs['B'])
            wn_ = N.new('ShaderNodeTexWhiteNoise'); wn_.noise_dimensions = '3D'; L.new(pick.outputs['Result'], wn_.inputs['Vector'])
            block = math_('ADD', math_('MULTIPLY', wn_.outputs['Value'], .16), .92)
            shade = math_('MULTIPLY', math_('MULTIPLY', shade, block), math_('SUBTRACT', 1, math_('MULTIPLY', joint, .42)))
            height = math_('SUBTRACT', math_('MULTIPLY', height, .25), joint)
        comb = N.new('ShaderNodeCombineColor')
        for k in ('Red', 'Green', 'Blue'): L.new(shade, comb.inputs[k])
        mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1; mix.inputs['A'].default_value = base
        L.new(comb.outputs[0], mix.inputs['B']); L.new(mix.outputs['Result'], b.inputs['Base Color'])
        bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .5; bump.inputs['Distance'].default_value = .12
        L.new(height, bump.inputs['Height']); L.new(bump.outputs[0], b.inputs['Normal'])
    return m

def box(lo, hi):
    x0, y0, z0 = lo; x1, y1, z1 = hi
    v = [(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)]
    f = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    return v, f, [False] * 6

def cyl(lo, hi, n=24):
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2; r = (hi[0] - lo[0]) / 2; z0, z1 = lo[2], hi[2]
    ring = [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    v = [(x, y, z0) for x, y in ring] + [(x, y, z1) for x, y in ring] + [(x, y, z0) for x, y in ring] + [(x, y, z1) for x, y in ring]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    f += [tuple(2 * n + i for i in reversed(range(n))), tuple(3 * n + i for i in range(n))]
    return v, f, [True] * n + [False, False]

def sph(lo, hi, seg=14, rings=9):
    c = [(lo[i] + hi[i]) / 2 for i in range(3)]; rx, ry, rz = [(hi[i] - lo[i]) / 2 for i in range(3)]
    v = [(c[0], c[1], c[2] + rz)]
    for j in range(1, rings):
        t = math.pi * j / rings
        for i in range(seg):
            p = 2 * math.pi * i / seg
            v.append((c[0] + rx * math.sin(t) * math.cos(p), c[1] + ry * math.sin(t) * math.sin(p), c[2] + rz * math.cos(t)))
    v.append((c[0], c[1], c[2] - rz)); last = len(v) - 1; f = []
    for i in range(seg): f.append((0, 1 + i, 1 + (i + 1) % seg))
    for j in range(rings - 2):
        a, b = 1 + j * seg, 1 + (j + 1) * seg
        for i in range(seg): f.append((a + i, b + i, b + (i + 1) % seg, a + (i + 1) % seg))
    a = 1 + (rings - 2) * seg
    for i in range(seg): f.append((last, a + (i + 1) % seg, a + i))
    return v, f, [True] * len(f)

groups = {}
for k, lo, hi, m in prims:
    g = groups.setdefault(m, ([], [], []))
    v, f, s = {'b': box, 'c': cyl, 's': sph}[k](lo, hi)
    off = len(g[0]); g[0].extend(v); g[1].extend(tuple(i + off for i in face) for face in f); g[2].extend(s)

nv = nf = 0
for name, (v, f, s) in groups.items():
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.polygons.foreach_set('use_smooth', s); me.update()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); me.materials.append(material(name))
    nv += len(v); nf += len(f)
T_BUILD = time.time() - T0

