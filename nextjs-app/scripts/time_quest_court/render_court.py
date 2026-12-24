# The Women's Court of the Second Temple as a street of Gates of Time (2026-12-23).
#
# Renders the Temple model (court-prims.json, amot; built by mikdash_build.py) with an orthographic game camera:
# looking north-west, 40 degrees down, 2.4 world pixels to the amah. Writes a beauty PNG at 4x and, for the day,
# the world position of every final pixel (<tag>-pos.npy), from which build_court.py makes the depth map.
#
#   blender --background --factory-startup --python-exit-code 1 --python render_court.py -- day.json <work dir>
#   blender --background --factory-startup --python-exit-code 1 --python render_court.py -- night.json <work dir>
#   (the Court of Israel the same way: azara-day.json, azara-night.json, then build_court.py <work dir> --scene azara)
#   python build_court.py <work dir>
#
# Blender 5.3.1, Cycles on the GPU: about 50 s for each picture. The outputs in public/time-quest/court/ are generated:
# change day.json / night.json or these scripts and render again, never the files.
import bpy, json, math, sys, os, time
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index('--') + 1:]
cfg = json.load(open(os.path.join(HERE, ARGS[0]), encoding='utf-8'))
cfg['out'] = ARGS[1]; cfg['tag'] = os.path.splitext(ARGS[0])[0]
T0 = time.time()
src = open(os.path.join(HERE, 'mikdash_build.py'), encoding='utf-8').read()
allp = json.load(open(os.path.join(HERE, 'court-prims.json'), encoding='utf-8'))['prims']
for x0, x1, y0, y1, z0, z1, old, new in cfg.get('remat', []):   # a material changed for the prims inside a box
    hit = [p for p in allp if p[3] == old and x0 <= p[1][0] and p[2][0] <= x1 and y0 <= p[1][1] and p[2][1] <= y1 and z0 <= p[1][2] and p[2][2] <= z1]
    assert hit, ('remat matched nothing', old)
    for p in hit: p[3] = new
drop_m = set(cfg.get('drop_materials', []))
def keep(p):
    k, lo, hi, m = p
    if m in drop_m: return False
    for b in cfg.get('drop_boxes', []):     # a prim wholly inside a box is dropped: walls cut away for the view
        if all(lo[i] >= b[0][i] - 1e-6 and hi[i] <= b[1][i] + 1e-6 for i in range(3)): return False
    return True
def clip(p):
    # a cutaway for the game view: a prim wholly inside a box (in plan) is cut down to the box's top
    k, lo, hi, m = p
    for (bx0, by0), (bx1, by1), ztop in cfg.get('clip_boxes', []):
        if lo[0] >= bx0 and hi[0] <= bx1 and lo[1] >= by0 and hi[1] <= by1:
            if lo[2] >= ztop: return None
            if hi[2] > ztop: return [k, lo, [hi[0], hi[1], ztop], m]
    return p
def edit(p):
    # a prim given new ends for this view: [old lo, old hi, new lo, new hi]
    for olo, ohi, nlo, nhi in cfg.get('edit_prims', []):
        if all(abs(p[1][i] - olo[i]) < .06 and abs(p[2][i] - ohi[i]) < .06 for i in range(3)): edit.n += 1; return [p[0], nlo, nhi, p[3]]
    return p
edit.n = 0
kept = [edit(q) for q in (clip(p) for p in allp if keep(p)) if q] + cfg.get('extra_prims', [])
assert edit.n == len(cfg.get('edit_prims', [])), ('edits matched', edit.n)
tmp = os.path.join(cfg['out'], cfg['tag'] + '-prims.json'); os.makedirs(cfg['out'], exist_ok=True)
json.dump({'prims': kept}, open(tmp, 'w'))
sys.argv = sys.argv[:sys.argv.index('--') + 1] + [tmp, cfg['out']]
exec(compile(src, 'build_mikdash_part', 'exec'))
scene = bpy.context.scene
for name, rgb in cfg.get('colours', {}).items():       # a base colour changed for this view
    m = bpy.data.materials.get(name)
    if m:
        for n in m.node_tree.nodes:
            if n.type == 'MIX' and n.data_type == 'RGBA': n.inputs['A'].default_value = srgb_to_linear(rgb) + (1,)
            if n.type == 'BSDF_PRINCIPLED' and not n.inputs['Base Color'].is_linked: n.inputs['Base Color'].default_value = srgb_to_linear(rgb) + (1,)

if cfg.get('gold_glow'):      # a game reads gold as a colour, not as a mirror of the sky
    g = bpy.data.materials.get('gold'); b_ = g.node_tree.nodes.get('Principled BSDF')
    b_.inputs['Metallic'].default_value = .35; b_.inputs['Roughness'].default_value = .5
    b_.inputs['Base Color'].default_value = (1., .62, .10, 1)
    b_.inputs['Emission Color'].default_value = (1., .55, .08, 1); b_.inputs['Emission Strength'].default_value = cfg['gold_glow']
W, H, SS = cfg['w'], cfg['h'], cfg.get('ss', 4)
az, el = math.radians(cfg['view_az']), math.radians(cfg['view_el'])   # az: compass bearing the camera looks towards (0 north = +y, 90 east = +x)
d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), -math.sin(el)))
at = Vector(cfg['at'])
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = W / cfg['ppa']; cam.clip_start = 1; cam.clip_end = 20000
co = bpy.data.objects.new('cam', cam); scene.collection.objects.link(co); co.location = at - d * 3000
co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); scene.camera = co

sa, se = math.radians(cfg['sun_az']), math.radians(cfg['sun_el'])     # bearing the sun stands at
SUNV = Vector((math.sin(sa) * math.cos(se), math.cos(sa) * math.cos(se), math.sin(se)))
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = cfg.get('sun_energy', 3.2); sun.angle = math.radians(cfg.get('sun_soft', 1.5)); sun.color = cfg.get('sun_colour', (1., .82, .58))
so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so); so.rotation_euler = SUNV.to_track_quat('Z', 'Y').to_euler()
for i, (loc, colour, watts, radius) in enumerate(cfg.get('points', [])):
    pl = bpy.data.lights.new(f'p{i}', 'POINT'); pl.energy = watts; pl.color = colour; pl.shadow_soft_size = radius
    po = bpy.data.objects.new(f'p{i}', pl); scene.collection.objects.link(po); po.location = loc
world = bpy.data.worlds.new('sky'); world.use_nodes = True; scene.world = world
bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = tuple(cfg.get('sky_colour', (.45, .62, 1.))) + (1,)
bg.inputs['Strength'].default_value = cfg.get('sky_strength', .55)

r = scene.render; r.resolution_percentage = 100; r.engine = 'CYCLES'; c = scene.cycles
prefs = bpy.context.preferences.addons['cycles'].preferences; DEV = 'CPU'
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind; prefs.get_devices()
        if [x for x in prefs.devices if x.type == kind]:
            for x in prefs.devices: x.use = x.type == kind
            c.device = 'GPU'; DEV = kind; break
    except Exception as e: print('device', kind, e)
out = {}
if cfg.get('beauty', True):
    r.resolution_x, r.resolution_y = W * SS, H * SS
    c.samples = cfg.get('samples', 96); c.use_denoising = True
    r.film_transparent = True
    try: scene.view_settings.view_transform = cfg.get('view', 'AgX'); scene.view_settings.look = cfg.get('look', 'AgX - Punchy')
    except Exception as e: print('RESULT-WARN view', e)
    scene.view_settings.exposure = cfg.get('exposure', 0.0)
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
    r.filepath = os.path.join(cfg['out'], cfg['tag'] + '-beauty.png')
    t = time.time(); bpy.ops.render.render(write_still=True); out['beauty_s'] = round(time.time() - t, 1)
if cfg.get('data', True):
    # world position of what each final pixel shows, as an exact value: an emission of (position + 4000) / 8000
    m = bpy.data.materials.new('posdata'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    geo = nt.nodes.new('ShaderNodeNewGeometry'); add = nt.nodes.new('ShaderNodeVectorMath'); add.operation = 'ADD'; add.inputs[1].default_value = (4000, 4000, 4000)
    sc = nt.nodes.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 1 / 8000
    em = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(geo.outputs['Position'], add.inputs[0]); nt.links.new(add.outputs[0], sc.inputs[0]); nt.links.new(sc.outputs[0], em.inputs['Color']); nt.links.new(em.outputs[0], o.inputs['Surface'])
    bpy.context.view_layer.material_override = m
    r.resolution_x, r.resolution_y = W, H; c.samples = 1; c.use_denoising = False; r.film_transparent = True
    c.pixel_filter_type = 'BOX'; c.filter_width = .01
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '32'
    p = os.path.join(cfg['out'], cfg['tag'] + '-pos.exr'); r.filepath = p
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(p); a = np.empty(W * H * 4, dtype=np.float32); img.pixels.foreach_get(a)
    a = a.reshape(H, W, 4)[::-1]; pos = a[..., :3] * 8000 - 4000; pos[a[..., 3] < .5] = np.nan
    np.save(os.path.join(cfg['out'], cfg['tag'] + '-pos.npy'), pos.astype(np.float32))
    out['pos_z_range'] = [float(np.nanmin(pos[..., 2])), float(np.nanmax(pos[..., 2]))]
right = Vector((math.cos(az), -math.sin(az), 0)); up = right.cross(d)
json.dump(dict(view_dir=list(d), right=list(right), up=list(up), at=list(at), ppa=cfg['ppa'], w=W, h=H, sun=list(SUNV)),
          open(os.path.join(cfg['out'], cfg['tag'] + '-cam.json'), 'w'))
print('RESULT ' + json.dumps(dict(tag=cfg['tag'], prims=len(kept), device=DEV, total_s=round(time.time() - T0, 1), **out)))
