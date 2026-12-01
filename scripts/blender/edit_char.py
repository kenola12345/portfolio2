"""
ゲームの元のキャラクターのモデルを、Blender で編集して、「このサイトのオリジナルのキャラ」にする。
  使い方: blender -b -P scripts/blender/edit_char.py -- <入力.glb> <出力.glb> <設定.json>
  やること（設定で選ぶ）:
    - 元のゲームの小物（帽子など）の面を消す
    - 頭・手などの大きさを、骨の重みに合わせて変える（体つきを少し変える）
    - 新しい小物を足す：ニット帽・キャップ・サングラス・ベルト・ヘッドホン（頭や腰の骨にくっつける）
    - サブディビジョン（面を細かく割って、なめらかにする）→ ポリゴンのかくかくした見た目を減らす
  骨組み（64 本の骨の名前・位置）は、そのまま。だから、アニメーションは、そのまま使える。
"""
import bpy, bmesh, sys, json, math, re
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, DST, CFG = argv[0], argv[1], json.load(open(argv[2]))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
# 骨の表示用の小さな球（Icosphere）も MESH として入るので、骨のモディファイアが付いたメッシュを選ぶ
main = max((o for o in bpy.data.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)), key=lambda o: len(o.data.vertices))
bpy.context.view_layer.objects.active = main


# glTF（Y が上、前が +Z）と Blender（Z が上、前が -Y）の座標の変換
def to_world(g):
    return Vector((g[0], -g[2], g[1]))


def to_gltf(w):
    return Vector((w.x, w.z, -w.y))


def bone_world(name):
    b = arm.data.bones[name]
    return arm.matrix_world @ b.head_local


def group_index(obj, name):
    g = obj.vertex_groups.get(name)
    return g.index if g else None


# ---------- 1. 元の小物の面を消す ----------
def remove_materials(patterns):
    bm = bmesh.new()
    bm.from_mesh(main.data)
    bm.faces.ensure_lookup_table()
    kill = []
    for f in bm.faces:
        mat = main.data.materials[f.material_index] if f.material_index < len(main.data.materials) else None
        if mat and any(re.search(p, mat.name, re.I) for p in patterns):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(main.data)
    bm.free()
    main.data.update()


# ---------- 2. 部分の大きさを変える（骨の重みに合わせて、なめらかに）----------
def scale_region(groups, pivot_bone, k):
    pivot = main.matrix_world.inverted() @ bone_world(pivot_bone)
    idx = [group_index(main, g) for g in groups]
    idx = [i for i in idx if i is not None]
    for v in main.data.vertices:
        w = sum(g.weight for g in v.groups if g.group in idx)
        w = min(1.0, w)
        if w > 0:
            v.co = pivot + (v.co - pivot) * (1 + (k - 1) * w)
    main.data.update()


# ---------- 頭の大きさと位置（頭の骨に重みのある頂点から）----------
def head_box():
    head_groups = [group_index(main, n) for n in main.vertex_groups.keys() if re.match(r'bone_(11|5\d\d|6\d\d|7\d\d)$', n)]
    head_groups = [i for i in head_groups if i is not None]
    ys = bone_world('bone_11').z
    pts = []
    for v in main.data.vertices:
        w = sum(g.weight for g in v.groups if g.group in head_groups)
        p = main.matrix_world @ v.co
        if w > 0.5 and p.z > ys - 0.08:
            pts.append(to_gltf(p))
    xs = [p.x for p in pts]; yss = [p.y for p in pts]; zs = [p.z for p in pts]
    mn = Vector((min(xs), min(yss), min(zs)))
    mx = Vector((max(xs), max(yss), max(zs)))
    return (mn + mx) / 2, (mx - mn) / 2


# ---------- 3. 新しい小物（頭・腰の骨にくっつける）----------
def new_object(name):
    me = bpy.data.meshes.new(name)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def material(color, name='mat'):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    c = tuple((int(color[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))  # sRGB → リニア
    bsdf.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1)
    bsdf.inputs['Roughness'].default_value = 1.0
    return m


def ellipsoid(center, radii, cut_y=None, segs=28, rings=18, keep_above=True):
    """center, radii は glTF の座標。cut_y より下（上）の面を切り落とす"""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    for v in bm.verts:
        g = Vector((v.co.x * radii[0], v.co.z * radii[1], -v.co.y * radii[2])) + Vector(center)
        v.co = to_world(g)
    if cut_y is not None:
        kill = [v for v in bm.verts if (to_gltf(v.co).y < cut_y if keep_above else to_gltf(v.co).y > cut_y)]
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
    return bm


def ring(center, radii_xz, height, segs=28):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, cap_tris=False, segments=segs, radius1=1.0, radius2=1.0, depth=1.0)
    for v in bm.verts:
        g = Vector((v.co.x * radii_xz[0], v.co.z * height, -v.co.y * radii_xz[1])) + Vector(center)
        v.co = to_world(g)
    return bm


def attach(bm, name, bone, color):
    ob = new_object(name)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(material(color, 'CHAR_' + name))
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
    return ob


def add_items(items):
    c, e = head_box()
    created = []
    for it in items:
        t = it['type']
        if t == 'beanie':
            # ニット帽：頭より少し大きいドームと、折り返しの帯
            r = Vector((e.x * 1.2, e.y * 1.2, e.z * 1.2))
            cut = c.y + e.y * 0.5  # まゆの上（生えぎわのあたり）
            created.append(attach(ellipsoid(c + Vector((0, e.y * 0.12, -e.z * 0.04)), r, cut), 'beanie', 'bone_11', it['color']))
            created.append(attach(ring(Vector((c.x, cut + e.y * 0.05, c.z - e.z * 0.04)), (e.x * 1.2, e.z * 1.2), e.y * 0.26), 'cuff', 'bone_11', it.get('cuff', it['color'])))
        elif t == 'skull':
            # 頭の形を仕上げる：元のモデルは、顔の「お面」だけで、頭の上とうしろがない。Blender で、頭蓋（うしろ半分）を彫って足す。
            #   四角いマスの球から始めて、うしろ下をすぼめ（首すじ）、あごの下を平らに切る。
            cen = c + Vector((0, e.y * 0.04, -e.z * 0.5))
            bm = ellipsoid(cen, Vector((e.x * 1.02, e.y * 1.1, e.z * 1.5)), None, 32, 20)
            for v in bm.verts:
                g = to_gltf(v.co)
                below = max(0.0, min(1.0, (c.y - g.y) / (e.y * 1.0)))
                back = max(0.0, min(1.0, (c.z - g.z) / (e.z * 1.2)))
                g.x = c.x + (g.x - c.x) * (1 - 0.3 * below * (0.4 + 0.6 * back))   # うしろ下が細くなる
                g.z = g.z + e.z * 0.1 * max(0.0, 1 - abs(g.y - (c.y + e.y * 0.1)) / (e.y * 0.7)) * back   # うしろの出っぱり（後頭部）
                v.co = to_world(g)
            kill = [v for v in bm.verts if to_gltf(v.co).z > c.z + e.z * 0.12 or to_gltf(v.co).y < c.y - e.y * 0.85]
            bmesh.ops.delete(bm, geom=kill, context='VERTS')
            created.append(attach(bm, 'skull', 'bone_11', it.get('color', '#808080')))
        elif t == 'hair':
            # 短い黒髪（前髪を横に流す）：頭の上とうしろを覆うドーム + 前髪 + もみあげ。元のモデルは、頭の上とうしろがないので、これで頭の形も仕上げる
            col = it['color']
            cen = c + Vector((0, e.y * 0.12, -e.z * 0.02))
            bm = ellipsoid(cen, Vector((e.x * 1.08, e.y * 1.16, e.z * 1.3)), c.y - e.y * 0.55, 32, 22)
            kill = [v for v in bm.verts if to_gltf(v.co).z > c.z + e.z * 0.3 and to_gltf(v.co).y < c.y + e.y * 0.6]
            bmesh.ops.delete(bm, geom=kill, context='VERTS')
            created.append(attach(bm, 'hair', 'bone_11', col))
            fr = ellipsoid(Vector((c.x - e.x * 0.18, c.y + e.y * 0.64, c.z + e.z * 0.62)), Vector((e.x * 0.8, e.y * 0.2, e.z * 0.5)), None, 24, 12)
            created.append(attach(fr, 'fringe', 'bone_11', col))
            for sx in (-1, 1):
                sb = ellipsoid(Vector((c.x + sx * e.x * 0.96, c.y + e.y * 0.28, c.z - e.z * 0.1)), Vector((e.x * 0.08, e.y * 0.3, e.z * 0.3)), None, 14, 10)
                created.append(attach(sb, 'burn', 'bone_11', col))
        elif t == 'cap':
            r = Vector((e.x * 1.1, e.y * 1.06, e.z * 1.1))
            cut = c.y + e.y * 0.36
            created.append(attach(ellipsoid(c + Vector((0, e.y * 0.08, -e.z * 0.03)), r, cut), 'cap', 'bone_11', it['color']))
            br = ellipsoid(Vector((c.x, cut, c.z + e.z * 1.05)), Vector((e.x * 0.95, e.y * 0.045, e.z * 0.7)), None, 20, 10)
            created.append(attach(br, 'brim', 'bone_11', it['color']))
        elif t == 'shades':
            bm = ellipsoid(Vector((c.x, c.y + e.y * 0.02, c.z + e.z * 0.55)), Vector((e.x * 0.98, e.y * 0.13, e.z * 0.5)), None, 24, 10)
            created.append(attach(bm, 'shades', 'bone_11', '#15141a'))
        elif t == 'phones':
            col = it['color']
            for sx in (-1, 1):
                created.append(attach(ellipsoid(Vector((c.x + sx * e.x * 1.0, c.y, c.z)), Vector((e.x * 0.2, e.y * 0.42, e.z * 0.42)), None, 20, 12), 'cup', 'bone_11', col))
            band = ring(Vector((c.x, c.y + e.y * 0.55, c.z)), (e.x * 1.04, e.z * 1.0), e.y * 0.06)
            created.append(attach(band, 'band', 'bone_11', col))
        elif t == 'belt':
            p = bone_world('bone_66')
            g = to_gltf(p)
            created.append(attach(ring(Vector((0, g.y + 0.02, 0.0)), (it.get('rx', 0.2), it.get('rz', 0.13)), 0.05), 'belt', 'bone_66', it['color']))
            created.append(attach(ellipsoid(Vector((0, g.y + 0.02, it.get('rz', 0.13) + 0.005)), Vector((0.028, 0.026, 0.01)), None, 12, 8), 'buckle', 'bone_66', '#c3c6cc'))
    if created:
        bpy.ops.object.select_all(action='DESELECT')
        for o in created:
            o.select_set(True)
        main.select_set(True)
        bpy.context.view_layer.objects.active = main
        bpy.ops.object.join()


# ---------- 4. なめらかにする ----------
def smooth(level):
    if level <= 0:
        return
    mod = main.modifiers.new('subd', 'SUBSURF')
    mod.subdivision_type = 'CATMULL_CLARK'
    mod.levels = level
    mod.render_levels = level
    # 骨のモディファイアより前に置く
    bpy.context.view_layer.objects.active = main
    bpy.ops.object.modifier_move_to_index(modifier='subd', index=0)
    bpy.ops.object.modifier_apply(modifier='subd')
    bpy.ops.object.shade_smooth()


if CFG.get('remove_materials'):
    remove_materials(CFG['remove_materials'])
for s in CFG.get('scale', []):
    scale_region(s['groups'], s['pivot'], s['k'])
if CFG.get('items'):
    add_items(CFG['items'])
smooth(CFG.get('subdivide', 1))

bpy.ops.export_scene.gltf(filepath=DST, export_format='GLB', export_skins=True, export_animations=False, export_yup=True, export_apply=False)
print('EDIT_DONE', len(main.data.vertices), 'verts')
