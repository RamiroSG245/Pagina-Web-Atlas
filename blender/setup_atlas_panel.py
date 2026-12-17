"""
setup_atlas_panel.py — Atlas Tecnologías hero panel scene (Blender 4.x and 5.x, Cycles).

Builds the hand-modelled parts of the industrial enclosure (body, canopy, door with
hinge pivot, gasket, pedestal, mounting plate, slotted ducts, harnesses, ATLAS plate),
named placeholders for the commercial CAD parts, studio lighting for a dark UI,
an 80 mm camera, a seamless #090e1b background and the two-part animation:

    Intro  frames   1–75  (0.0–2.5 s @ 30 fps): door opens 18° → 105°, LCD powers up.
    Loop   frames  76–195 (2.5–6.5 s, 120 f):   door still, LEDs + LCD pulse, periodic.

Run: Blender > Scripting > open this file > Run Script (fresh file recommended).
Units: 1 Blender unit = 1 m. Display unit is millimetres.
"""

import math
import random

import bmesh
import bpy
from mathutils import Vector

# ── Configuration ──────────────────────────────────────────────────────────

RESET_SCENE = True          # Remove the ATLAS collections (and the default cube/light/camera) first.
FPS = 30
INTRO_END = 75              # Last intro frame (2.5 s).
LOOP_START = 76
LOOP_LEN = 120              # 4 s. Every loop pattern below is periodic over this length.
FRAME_END = LOOP_START + LOOP_LEN - 1   # 195
DOOR_START_DEG = -18.0      # Negative Z rotation swings the door towards the camera.
DOOR_OPEN_DEG = -105.0
DOOR_OPEN_FRAME = 72        # Door settles here; the web HUD appears at the same moment (2.4 s).

RES_X, RES_Y = 1080, 1350   # 4:5 portrait, downscaled to 720×900 for the web.
SAMPLES = 128

BG_HEX = "#090e1b"          # Must match the Hero background in CSS.
ACCENT_HEX = "#ffaa01"

# Enclosure dimensions (metres), proportions taken from the reference photo.
W, H, D = 0.80, 1.40, 0.40  # Body width, height, depth.
T = 0.02                    # Visual wall thickness (folded sheet edge).
P = 0.55                    # Pedestal height: the body sits on z = P.
DOOR_T = 0.025

PLATE_Y = D / 2 - T - 0.03  # Mounting plate centre (y grows towards the back).
PLATE_FRONT = PLATE_Y - 0.0015


# ── Small helpers ──────────────────────────────────────────────────────────

def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(hex_str: str) -> tuple:
    h = hex_str.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


def rgba(hex_str: str) -> tuple:
    return (*hex_to_linear(hex_str), 1.0)


def get_coll(name: str, parent: bpy.types.Collection) -> bpy.types.Collection:
    coll = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if coll.name not in parent.children:
        parent.children.link(coll)
    return coll


def box_mesh(name: str, sx: float, sy: float, sz: float, offset=(0.0, 0.0, 0.0)) -> bpy.types.Mesh:
    """Box of the given size; `offset` moves the geometry so the origin can sit on a pivot."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=offset, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return me


def add_obj(name, data, coll, location=(0, 0, 0), mat=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    coll.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    obj.location = location
    if mat is not None and data is not None:
        data.materials.append(mat)
    return obj


def add_bevel(obj, width=0.002, segments=3):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    return mod


def box(name, size, location, mat, coll, bevel=0.002, parent=None, offset=(0, 0, 0)):
    obj = add_obj(name, box_mesh(name, *size, offset=offset), coll, location, mat, parent)
    if bevel:
        add_bevel(obj, bevel)
    return obj


def tube(name, a, b, s, mat, coll, bevel=0.002):
    """Square tube of side `s` from point a to point b (pedestal frame)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    obj = box(name, (s, s, d.length), (a + b) / 2, mat, coll, bevel)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = d.to_track_quat("Z", "Y")
    return obj


def empty(name, coll, location, parent=None, size=0.05):
    obj = add_obj(name, None, coll, location, parent=parent)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = size
    return obj


def proxy(obj):
    """Mark geometry that stands in for a commercial CAD part (hidden by import_cad)."""
    obj["atlas_proxy"] = True
    return obj


def cable(name, points, radius, mat, coll, parent=None):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    return add_obj(name, cu, coll, mat=mat, parent=parent)


def anim_fcurves(id_data):
    """F-curves of an ID's action: legacy `action.fcurves` (4.x) or the slot channelbag (4.4+/5.x)."""
    ad = id_data.animation_data
    if hasattr(ad.action, "fcurves"):
        return ad.action.fcurves
    from bpy_extras.anim_utils import action_get_channelbag_for_slot
    return action_get_channelbag_for_slot(ad.action, ad.action_slot).fcurves


def set_interp(fcurves, interpolation, easing="AUTO"):
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = interpolation
            kp.easing = easing


# ── Materials ──────────────────────────────────────────────────────────────

def new_material(name):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat, nt, bsdf


def mat_epoxy(name, color_hex, rough_lo=0.38, rough_hi=0.55):
    """Textured epoxy powder coat: fine noise drives roughness and a very soft bump."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba(color_hex)
    bsdf.inputs["Metallic"].default_value = 0.0
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 900.0     # ~1 mm grain in object space (metres).
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.6
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = (rough_lo, rough_lo, rough_lo, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (rough_hi, rough_hi, rough_hi, 1)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.0004
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def mat_simple(name, color_hex, roughness=0.5, metallic=0.0, coat=0.0):
    mat, _, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba(color_hex)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def mat_galvanized(name):
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba("#c4c8cc")
    bsdf.inputs["Metallic"].default_value = 1.0
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 45.0      # Zinc spangle, a few cm wide.
    noise.inputs["Detail"].default_value = 2.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = (0.26, 0.26, 0.26, 1)
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = (0.40, 0.40, 0.40, 1)
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    return mat


def mat_duct(name, axis):
    """Grey PVC duct; slots only on the side walls (normals not facing the camera)."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Roughness"].default_value = 0.55
    coord = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = axis                     # "X" for horizontal ducts, "Z" for vertical.
    wave.inputs["Scale"].default_value = 26.0       # ≈ 12 mm slot pitch.
    wave.inputs["Distortion"].default_value = 0.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = rgba("#0c0d0f")      # Slot.
    ramp.color_ramp.elements[1].position = 0.28
    ramp.color_ramp.elements[1].color = rgba("#7b7f84")      # Finger.
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    absy = nt.nodes.new("ShaderNodeMath")
    absy.operation = "ABSOLUTE"
    side = nt.nodes.new("ShaderNodeMath")
    side.operation = "LESS_THAN"
    side.inputs[1].default_value = 0.5
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.inputs["Color1"].default_value = rgba("#7b7f84")     # Cover (front face).
    nt.links.new(coord.outputs["Object"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(geo.outputs["Normal"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Y"], absy.inputs[0])
    nt.links.new(absy.outputs["Value"], side.inputs[0])
    nt.links.new(side.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix.inputs["Color2"])
    nt.links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def mat_emission(name, color_hex, strength=0.0, base_hex="#050505"):
    """Emissive material; returns (material, strength socket) so it can be keyed."""
    mat, _, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba(base_hex)
    bsdf.inputs["Roughness"].default_value = 0.2
    bsdf.inputs["Emission Color"].default_value = rgba(color_hex)
    socket = bsdf.inputs["Emission Strength"]
    socket.default_value = strength
    return mat, socket


def build_materials():
    return {
        "epoxy": mat_epoxy("ATL_Epoxy_RAL7032", "#cfc8b3"),
        "pedestal": mat_epoxy("ATL_Pedestal_BlackMatte", "#0b0c0e", 0.55, 0.7),
        "rubber": mat_simple("ATL_Rubber_Gasket", "#0b0b0b", roughness=0.85),
        "galv": mat_galvanized("ATL_Galvanized_Plate"),
        "duct_h": mat_duct("ATL_Duct_H", "X"),
        "duct_v": mat_duct("ATL_Duct_V", "Z"),
        "rail": mat_simple("ATL_DIN_Rail", "#b9bec4", roughness=0.3, metallic=1.0),
        "copper": mat_simple("ATL_Copper", "#d9906a", roughness=0.22, metallic=1.0),
        "wire_blue": mat_simple("ATL_Wire_Blue", "#1f4fa8", roughness=0.4, coat=0.3),
        "wire_black": mat_simple("ATL_Wire_Black", "#121212", roughness=0.4, coat=0.3),
        "wire_grey": mat_simple("ATL_Wire_Grey", "#8d9196", roughness=0.4, coat=0.3),
        "wire_yg": mat_simple("ATL_Wire_YellowGreen", "#9ab832", roughness=0.4, coat=0.3),
        "plastic_dark": mat_simple("ATL_Plastic_Dark", "#1b1d21", roughness=0.45),
        "plastic_light": mat_simple("ATL_Plastic_Light", "#d7d9dc", roughness=0.4),
        "plastic_term": mat_simple("ATL_Plastic_Terminal", "#9aa0a6", roughness=0.45),
        "safety_yellow": mat_simple("ATL_Safety_Yellow", "#f2c500", roughness=0.4),
        "label": mat_simple("ATL_Label_White", "#f1f1ee", roughness=0.6),
    }


# ── Scene reset & setup ────────────────────────────────────────────────────

def reset_scene():
    root = bpy.data.collections.get("ATLAS_Panel")
    if root:
        for obj in list(root.all_objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        for child in list(root.children_recursive):
            bpy.data.collections.remove(child)
        bpy.data.collections.remove(root)
    for name in ("Cube", "Light", "Camera"):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)


def setup_units_and_render(scene):
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "MILLIMETERS"

    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.samples = SAMPLES
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    cy.use_denoising = True
    cy.denoiser = "OPENIMAGEDENOISE"
    cy.max_bounces = 8
    try:
        cy.device = "GPU"   # Falls back to CPU if no GPU is configured in Preferences.
    except TypeError:
        pass

    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = RES_X, RES_Y, 100
    r.fps = FPS
    r.film_transparent = True       # The background is composited as a flat #090e1b plate.
    r.dither_intensity = 0.0        # Keep the background byte-exact (no dithering noise).
    r.use_motion_blur = True
    r.motion_blur_shutter = 0.35
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8"
    r.filepath = "//render/frames/"

    # "Standard" maps scene-linear values straight to sRGB, so the composited
    # background lands exactly on #090e1b. AgX/Filmic would shift it.
    scene.display_settings.display_device = "sRGB"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    scene.frame_start = 1
    scene.frame_end = FRAME_END


def setup_world(scene):
    world = scene.world or bpy.data.worlds.new("ATL_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = rgba(BG_HEX)
    bg.inputs["Strength"].default_value = 0.4   # Only for faint reflections; never seen directly.


def configure_glare(glare):
    """Subtle fog glow on emitters only. Settings are properties in 4.x and input sockets in 5.x."""
    if "Type" in glare.inputs:                       # Blender 5.x
        glare.inputs["Type"].default_value = "Fog Glow"
        glare.inputs["Quality"].default_value = "High"
        glare.inputs["Threshold"].default_value = 1.0
        glare.inputs["Strength"].default_value = 0.35
        glare.inputs["Size"].default_value = 0.25
        return glare.outputs["Image"]
    glare.glare_type = "FOG_GLOW"                    # Blender 4.x
    glare.quality = "HIGH"
    glare.threshold = 1.0
    glare.size = 6
    glare.mix = -0.6
    return glare.outputs[0]


def setup_compositor(scene):
    if hasattr(scene, "compositing_node_group"):    # Blender 5.x: compositor is a node group.
        tree = bpy.data.node_groups.get("ATL_Compositor")
        if tree:
            bpy.data.node_groups.remove(tree)
        tree = bpy.data.node_groups.new("ATL_Compositor", "CompositorNodeTree")
        tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        scene.compositing_node_group = tree
        out_socket = tree.nodes.new("NodeGroupOutput").inputs[0]
    else:                                            # Blender 4.x
        scene.use_nodes = True
        tree = scene.node_tree
        tree.nodes.clear()
        out_socket = tree.nodes.new("CompositorNodeComposite").inputs["Image"]

    rl = tree.nodes.new("CompositorNodeRLayers")
    glare = tree.nodes.new("CompositorNodeGlare")
    glare_out = configure_glare(glare)
    plate = tree.nodes.new("CompositorNodeRGB")
    plate.outputs[0].default_value = rgba(BG_HEX)
    over = tree.nodes.new("CompositorNodeAlphaOver")
    bg_in = over.inputs["Background"] if "Background" in over.inputs else over.inputs[1]
    fg_in = over.inputs["Foreground"] if "Foreground" in over.inputs else over.inputs[2]
    viewer = tree.nodes.new("CompositorNodeViewer")
    tree.links.new(rl.outputs["Image"], glare.inputs["Image"])
    tree.links.new(plate.outputs[0], bg_in)          # Flat #090e1b plate.
    tree.links.new(glare_out, fg_in)                 # Render, with shadow-catcher alpha.
    tree.links.new(over.outputs["Image"], out_socket)
    tree.links.new(over.outputs["Image"], viewer.inputs["Image"])


# ── Geometry ───────────────────────────────────────────────────────────────

def build_enclosure(coll, m):
    zc = P + H / 2
    box("Body_Back", (W, T, H), (0, D / 2 - T / 2, zc), m["epoxy"], coll)
    box("Body_Side_L", (T, D, H), (-W / 2 + T / 2, 0, zc), m["epoxy"], coll)
    box("Body_Side_R", (T, D, H), (W / 2 - T / 2, 0, zc), m["epoxy"], coll)
    box("Body_Bottom", (W, D, T), (0, 0, P + T / 2), m["epoxy"], coll)
    box("Body_Top", (W, D, T), (0, 0, P + H - T / 2), m["epoxy"], coll)
    # Folded front flange around the opening.
    lip, y = 0.035, -D / 2 + 0.004
    box("Body_Lip_L", (lip, 0.008, H), (-W / 2 + lip / 2, y, zc), m["epoxy"], coll)
    box("Body_Lip_R", (lip, 0.008, H), (W / 2 - lip / 2, y, zc), m["epoxy"], coll)
    box("Body_Lip_T", (W, 0.008, lip), (0, y, P + H - lip / 2), m["epoxy"], coll)
    box("Body_Lip_B", (W, 0.008, lip), (0, y, P + lip / 2), m["epoxy"], coll)
    # Rain canopy (visera) with a ventilation gap.
    for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        box(f"Canopy_Spacer_{i}", (0.03, 0.03, 0.025),
            (sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), P + H + 0.0125), m["epoxy"], coll, 0.001)
    box("Canopy", (W + 0.12, D + 0.16, 0.05), (0, -0.04, P + H + 0.05), m["epoxy"], coll, 0.004)
    # Galvanized mounting plate.
    box("Mounting_Plate", (W - 0.10, 0.003, H - 0.12), (0, PLATE_Y, zc), m["galv"], coll, 0.0008)
    # Side lock (right flank, as in the photo).
    box("Lock_Body", (0.012, 0.05, 0.06), (W / 2 + 0.006, -D / 2 + 0.06, P + 0.22), m["rail"], coll, 0.002)


def build_door(coll, m):
    """Door origin sits exactly on the hinge axis (front-left vertical edge of the body)."""
    hinge = (-W / 2, -D / 2 - DOOR_T / 2 - 0.002, P + H / 2)
    door = box("Door", (W, DOOR_T, H), hinge, m["epoxy"], coll, 0.003, offset=(W / 2, 0, 0))
    door.rotation_mode = "XYZ"
    inner = DOOR_T / 2                                   # Inner face, local +Y.

    # Inner stiffener frame (perforated rails in the photo).
    fw, fd, ins = 0.035, 0.018, 0.085
    for name, size, loc in [
        ("Door_Frame_L", (fw, fd, H - 2 * ins), (ins, inner + fd / 2, 0)),
        ("Door_Frame_R", (fw, fd, H - 2 * ins), (W - ins, inner + fd / 2, 0)),
        ("Door_Frame_T", (W - 2 * ins, fd, fw), (W / 2, inner + fd / 2, H / 2 - ins)),
        ("Door_Frame_B", (W - 2 * ins, fd, fw), (W / 2, inner + fd / 2, -H / 2 + ins)),
    ]:
        box(name, size, loc, m["epoxy"], coll, 0.0015, parent=door)

    # Perimeter rubber gasket: closed poly curve with round profile.
    cu = bpy.data.curves.new("Door_Gasket", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.006
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    g, y = 0.028, inner + 0.003
    corners = [(g, y, -H / 2 + g), (W - g, y, -H / 2 + g), (W - g, y, H / 2 - g), (g, y, H / 2 - g)]
    sp.points.add(len(corners) - 1)
    for pt, c in zip(sp.points, corners):
        pt.co = (*c, 1.0)
    sp.use_cyclic_u = True
    add_obj("Door_Gasket", cu, coll, mat=m["rubber"], parent=door)

    # Hinges (visual only; the pivot is the door origin).
    for i, z in enumerate((H / 2 - 0.18, 0.0, -H / 2 + 0.18)):
        box(f"Hinge_{i}", (0.02, 0.03, 0.07), (-0.004, 0.0, z), m["rail"], coll, 0.002, parent=door)

    # ATLAS nameplate on the inner face, top-left (as in the photo).
    plate_loc = (0.20, inner + 0.0015, H / 2 - 0.20)
    plate = box("ATLAS_Plate", (0.13, 0.003, 0.075), plate_loc, m["label"], coll, 0.0008, parent=door)
    txt = bpy.data.curves.new("ATLAS_Logo", "FONT")
    txt.body = "ATLAS"
    txt.size = 0.032
    txt.extrude = 0.0006
    txt.align_x = "CENTER"
    txt.align_y = "CENTER"
    logo = add_obj("ATLAS_Logo", txt, coll, (0, 0.0022, 0.012), m["plastic_dark"], parent=plate)
    # Face local +Y (the inner side) with the text upright and readable from inside.
    logo.rotation_euler = (math.radians(90), 0, math.radians(180))

    # Door harness: black bundle running across the inner face towards the hinge.
    zc = 0.22
    cable("Door_Harness", [
        (0.02, inner + 0.03, zc - 0.05), (0.18, inner + 0.025, zc),
        (0.45, inner + 0.025, zc), (0.62, inner + 0.03, zc + 0.08), (0.66, inner + 0.03, zc + 0.2),
    ], 0.007, m["wire_black"], coll, parent=door)
    return door


def build_pedestal(coll, m):
    s = 0.04
    box("Pedestal_Skirt", (W, D, 0.06), (0, 0, P - 0.03), m["pedestal"], coll, 0.002)
    for side in (-1, 1):
        x = side * (W / 2 - 0.03)
        tube(f"Pedestal_Leg_F_{side}", (x, -D / 2 + 0.03, P - 0.06), (x, -D / 2 - 0.20, s / 2), s, m["pedestal"], coll)
        tube(f"Pedestal_Leg_B_{side}", (x, D / 2 - 0.03, P - 0.06), (x, D / 2 + 0.20, s / 2), s, m["pedestal"], coll)
        tube(f"Pedestal_Runner_{side}", (x, -D / 2 - 0.26, s / 2), (x, D / 2 + 0.26, s / 2), s, m["pedestal"], coll)
    tube("Pedestal_Cross", (-W / 2 + 0.03, D / 2 + 0.10, 0.18), (W / 2 - 0.03, D / 2 + 0.10, 0.18), 0.03, m["pedestal"], coll)


def duct(name, length, vertical, center, m, coll):
    w, d = 0.06, 0.08
    size = (w, d, length) if vertical else (length, d, w)
    loc = (center[0], PLATE_FRONT - d / 2, center[1])
    return box(name, size, loc, m["duct_v" if vertical else "duct_h"], coll, 0.0015)


def build_ducts(coll, m):
    x_in = W / 2 - 0.08            # Vertical ducts at the plate edges.
    z_lo, z_hi = P + 0.09, P + H - 0.09
    duct("Duct_V_L", z_hi - z_lo, True, (-x_in, (z_lo + z_hi) / 2), m, coll)
    duct("Duct_V_R", z_hi - z_lo, True, (x_in, (z_lo + z_hi) / 2), m, coll)
    duct("Duct_V_Mid", 0.50, True, (0.04, P + 0.62), m, coll)
    span = 2 * x_in - 0.06
    for i, z in enumerate((P + H - 0.12, P + H - 0.33, P + H - 0.55, P + 0.41, P + 0.12)):
        duct(f"Duct_H_{i}", span, False, (0, z), m, coll)


def array_proxy(name, unit_size, count, location, mat, coll, parent):
    obj = proxy(box(name, unit_size, location, mat, coll, 0.0006, parent=parent))
    arr = obj.modifiers.new("Array", "ARRAY")
    arr.count = count
    arr.relative_offset_displace = (1.02, 0, 0)
    return obj


def build_placeholders(root, m):
    """Named empties where the imported CAD (.glb) is parented. Proxies keep the render complete meanwhile."""
    coll = get_coll("CAD_Placeholders", root)
    fy = PLATE_FRONT                                    # Plate front face.

    def slot(name, loc):
        sub = get_coll(name, coll)
        return sub, empty(name, sub, loc)

    # DIN rails (own engineering, kept).
    rails = get_coll("DIN_Rails", root)
    for i, z in enumerate((P + H - 0.225, P + H - 0.44)):
        box(f"DIN_Rail_{i}", (0.56, 0.0075, 0.035), (0, fy - 0.004, z), m["rail"], rails, 0.0005)

    # Row 1: breakers / fuse holders + terminals.
    c, e = slot("CAD_Breakers_Row1", (-0.25, fy - 0.0075, P + H - 0.225))
    array_proxy("Proxy_Breakers", (0.018, 0.07, 0.085), 10, (0, -0.035, 0), m["plastic_light"], c, e)
    c, e = slot("CAD_Terminals_Row1", (0.04, fy - 0.0075, P + H - 0.225))
    array_proxy("Proxy_Terminals_R1", (0.0062, 0.045, 0.06), 34, (0, -0.0225, 0), m["plastic_term"], c, e)

    # Row 2: terminals + comms module (TX/RX LEDs).
    c, e = slot("CAD_Terminals_Row2", (-0.25, fy - 0.0075, P + H - 0.44))
    array_proxy("Proxy_Terminals_R2", (0.0062, 0.045, 0.06), 52, (0, -0.0225, 0), m["wire_blue"], c, e)
    c, comms = slot("CAD_Comms_Module", (0.20, fy - 0.0075, P + H - 0.44))
    proxy(box("Proxy_Comms", (0.045, 0.075, 0.10), (0, -0.0375, 0), m["plastic_dark"], c, 0.002, parent=comms))

    # PowerFlex drive (main hero element).
    c, pf = slot("CAD_PowerFlex", (-0.15, fy, P + 0.86))
    proxy(box("Proxy_PF_Body", (0.26, 0.22, 0.30), (0, -0.11, -0.06), m["plastic_light"], c, 0.004, parent=pf))
    proxy(box("Proxy_PF_Top", (0.26, 0.225, 0.13), (0, -0.1125, 0.155), m["plastic_dark"], c, 0.004, parent=pf))
    proxy(box("Proxy_PF_HIM", (0.075, 0.012, 0.11), (0.0, -0.231, 0.15), m["plastic_dark"], c, 0.002, parent=pf))

    # Right column: contactors + rotary disconnect.
    c, e = slot("CAD_Contactors", (0.20, fy, P + 0.88))
    for i in range(2):
        proxy(box(f"Proxy_Contactor_{i}", (0.045, 0.09, 0.085), (-0.03 + i * 0.05, -0.045, 0), m["plastic_light"], c, 0.002, parent=e))
    c, e = slot("CAD_Disconnect", (0.20, fy, P + 0.66))
    proxy(box("Proxy_Disconnect", (0.07, 0.08, 0.11), (0, -0.04, 0), m["plastic_term"], c, 0.003, parent=e))
    for i in range(3):
        cyl = bpy.data.meshes.new(f"Lug_{i}")
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.006, radius2=0.006, depth=0.02)
        bm.to_mesh(cyl)
        bm.free()
        add_obj(f"Copper_Lug_{i}", cyl, c, (-0.02 + i * 0.02, -0.06, -0.065), m["copper"], parent=e)

    # Bottom row: auxiliary drives + yellow safety modules.
    c, e = slot("CAD_Aux_Drives", (-0.20, fy, P + 0.26))
    for i in range(2):
        proxy(box(f"Proxy_AuxDrive_{i}", (0.07, 0.11, 0.17), (i * 0.12, -0.055, 0), m["plastic_dark"], c, 0.003, parent=e))
    c, safety = slot("CAD_Safety_Modules", (0.16, fy, P + 0.24))
    for i in range(3):
        proxy(box(f"Proxy_Safety_{i}", (0.0225, 0.11, 0.17), (i * 0.026, -0.055, 0), m["safety_yellow"], c, 0.0015, parent=safety))

    return {"pf": pf, "comms": comms, "safety": safety}


def build_wiring(coll, m):
    """Short drops from devices into the ducts: enough to read as dense wiring at hero scale."""
    rng = random.Random(7)
    y0 = PLATE_FRONT - 0.03
    rows = [
        (P + H - 0.27, P + H - 0.31, -0.26, 0.24, 18),   # Row 1 → duct below.
        (P + H - 0.48, P + H - 0.52, -0.26, 0.24, 22),   # Row 2 → duct below.
        (P + 0.36, P + 0.44, -0.24, 0.24, 12),           # Bottom row → duct above.
    ]
    mats = [m["wire_blue"], m["wire_blue"], m["wire_black"], m["wire_grey"]]
    n = 0
    for z_from, z_to, x0, x1, count in rows:
        for i in range(count):
            x = x0 + (x1 - x0) * i / (count - 1) + rng.uniform(-0.004, 0.004)
            sag = rng.uniform(0.004, 0.012)
            cable(f"Wire_{n:03d}", [
                (x, y0, z_from), (x + rng.uniform(-0.01, 0.01), y0 - sag, (z_from + z_to) / 2), (x, y0 + 0.01, z_to),
            ], 0.0011, rng.choice(mats), coll)
            n += 1
    # PowerFlex output power cables (thicker, black) into the lower duct.
    for i in range(3):
        x = -0.20 + i * 0.05
        cable(f"PF_Power_{i}", [(x, y0 - 0.04, P + 0.70), (x, y0 - 0.05, P + 0.55), (x, y0, P + 0.44)], 0.0045, m["wire_black"], coll)
    cable("PE_Earth", [(0.33, y0, P + 0.16), (0.30, y0 - 0.03, P + 0.30), (0.33, y0, P + 0.50)], 0.002, m["wire_yg"], coll)


# ── Emissive parts (LCD + LEDs) ────────────────────────────────────────────

def led(name, color_hex, location, parent, coll, radius=0.0032):
    mat, socket = mat_emission(f"ATL_LED_{name}", color_hex, 0.0, base_hex="#101010")
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=radius)
    bm.to_mesh(me)
    bm.free()
    add_obj(name, me, coll, location, mat, parent)
    return mat, socket


def key_socket(mat, socket, frame_values, interpolation):
    for f, v in frame_values:
        socket.default_value = v
        socket.keyframe_insert("default_value", frame=f)
    set_interp(anim_fcurves(mat.node_tree), interpolation)


def blink_pattern(seed, n=LOOP_LEN):
    """Organic TX/RX traffic: packets of 2–4 short flashes at irregular intervals; off at both ends."""
    rng = random.Random(seed)
    on = [0] * n
    t = rng.randint(4, 12)
    while t < n - 8:
        for _ in range(rng.randint(2, 4)):
            for k in range(rng.choice((2, 2, 3))):
                if t + k < n - 2:
                    on[t + k] = 1
            t += rng.randint(4, 6)
        t += rng.randint(10, 26)
    return on


def pattern_to_keys(pattern, start, on_value, off_value):
    keys, prev = [], None
    for i, v in enumerate(pattern):
        if v != prev:
            keys.append((start + i, on_value if v else off_value))
            prev = v
    keys.append((start + len(pattern) - 1, on_value if pattern[-1] else off_value))
    return keys


def build_emissives(coll, anchors):
    pf, comms, safety = anchors["pf"], anchors["comms"], anchors["safety"]

    # PowerFlex HIM LCD.
    lcd_mat, lcd = mat_emission("ATL_LCD_PowerFlex", "#9fd4ff", 0.0, base_hex="#0a1a24")
    add_obj("PF_LCD", box_mesh("PF_LCD", 0.052, 0.002, 0.036), coll, (0.0, -0.238, 0.175), lcd_mat, pf)
    keys = [(1, 0.0), (30, 0.0), (33, 2.2), (35, 0.6), (38, 2.8), (41, 1.9), (50, 3.0), (INTRO_END, 3.0)]
    for i in range(0, LOOP_LEN + 1, 6):           # One sine period over the loop → seamless.
        keys.append((LOOP_START + i, 3.0 + 0.25 * math.sin(2 * math.pi * i / LOOP_LEN)))
    key_socket(lcd_mat, lcd, keys, "LINEAR")

    green, amber = "#38ff6a", ACCENT_HEX
    off = 0.05

    # RUN: heartbeat 24 on / 6 off, period 30 → 4 periods per loop.
    run_mat, run = led("LED_RUN", green, (-0.06, -0.226, 0.215), pf, coll)
    keys = [(1, 0.0), (48, 0.0), (50, 40.0), (INTRO_END, 40.0)]
    for p in range(0, LOOP_LEN, 30):
        keys += [(LOOP_START + p, 40.0), (LOOP_START + p + 24, off)]
    keys.append((FRAME_END, off))
    key_socket(run_mat, run, keys, "CONSTANT")

    # TX / RX on the comms module: independent traffic patterns.
    for name, x, seed in (("LED_TX", -0.008, 11), ("LED_RX", 0.008, 23)):
        mat, sock = led(name, amber, (x, -0.077, 0.035), comms, coll, 0.0026)
        intro = [(1, 0.0), (52, 0.0), (55, 35.0), (57, off), (63, 35.0), (65, off), (INTRO_END, off)]
        key_socket(mat, sock, intro + pattern_to_keys(blink_pattern(seed), LOOP_START, 35.0, off), "CONSTANT")

    # Safety modules: steady green once powered.
    for i in range(3):
        mat, sock = led(f"LED_Safety_{i}", green, (i * 0.026, -0.111, 0.06), safety, coll, 0.0022)
        key_socket(mat, sock, [(1, 0.0), (46 + i * 2, 0.0), (47 + i * 2, 18.0)], "CONSTANT")


# ── Lights & camera ────────────────────────────────────────────────────────

def area_light(name, coll, location, target, energy, color, size, size_y=None):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = color
    if size_y:
        data.shape = "RECTANGLE"
        data.size, data.size_y = size, size_y
    else:
        data.size = size
    obj = add_obj(name, data, coll, location)
    con = obj.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    return obj


def build_lights_camera(scene, root):
    coll = get_coll("Lights_Camera", root)
    interior = empty("Target_Interior", coll, (0.0, 0.05, P + 0.75))
    rim_target = empty("Target_Rim", coll, (W / 2, D / 2, P + 0.8))
    frame_target = empty("Target_Camera", coll, (-0.12, 0.0, 1.02))

    cool = (0.86, 0.93, 1.0)
    area_light("Key_Cool", coll, (-1.4, -2.4, 2.1), interior, 120.0, cool, 1.4)
    area_light("Fill_Min", coll, (2.6, -1.8, 1.1), interior, 18.0, (1.0, 1.0, 1.0), 2.0)
    # Placed behind the body so it only grazes the right rear edge.
    area_light("Rim_Amber", coll, (0.75, 2.4, 1.7), rim_target, 30.0, hex_to_linear(ACCENT_HEX), 0.12, 1.6)
    area_light("Interior_Top", coll, (0.0, 0.0, P + H - 0.06), interior, 12.0, cool, 0.5, 0.08)

    # Contact-shadow catcher: renders only the shadow, composited over #090e1b.
    floor = add_obj("Floor_ShadowCatcher", box_mesh("Floor", 12, 12, 0.001, (0, 0, -0.0005)), coll)
    floor.is_shadow_catcher = True

    cam_data = bpy.data.cameras.new("Cam_80mm")
    cam_data.lens = 80.0               # Long lens: no converging verticals.
    cam_data.sensor_width = 36.0
    cam_data.sensor_fit = "AUTO"
    az, dist, lift = math.radians(30), 6.2, 0.35
    t = frame_target.location
    cam = add_obj("Camera", cam_data, coll, (t.x + math.sin(az) * dist, t.y - math.cos(az) * dist, t.z + lift))
    con = cam.constraints.new("TRACK_TO")
    con.target = frame_target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    scene.camera = cam


# ── Animation ──────────────────────────────────────────────────────────────

def animate_door(door):
    door.rotation_euler.z = math.radians(DOOR_START_DEG)
    door.keyframe_insert("rotation_euler", index=2, frame=1)
    door.rotation_euler.z = math.radians(DOOR_OPEN_DEG)
    door.keyframe_insert("rotation_euler", index=2, frame=DOOR_OPEN_FRAME)
    fc = anim_fcurves(door).find("rotation_euler", index=2)
    fc.keyframe_points[0].interpolation = "QUART"   # Mechanical ease-out: quick release, soft stop.
    fc.keyframe_points[0].easing = "EASE_OUT"
    fc.extrapolation = "CONSTANT"                   # Door stays still for the whole loop.


# ── CAD import helper (run later, from the Python console) ─────────────────

def import_cad(empty_name: str, filepath: str, hide_proxies: bool = True):
    """
    Import a .glb exported from FreeCAD and parent it to a placeholder empty.
    Usage (Python console):  import_cad("CAD_PowerFlex", "/path/powerflex753.glb")
    The model's origin should be its rear-centre (the face mounted on the plate).
    If the import comes in millimetres (anything > 5 m), it is scaled by 0.001.
    """
    target = bpy.data.objects[empty_name]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=filepath)
    new = [o for o in bpy.data.objects if o not in before]
    coll = target.users_collection[0]
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        coll.objects.link(o)
    roots = [o for o in new if o.parent is None]
    bpy.context.view_layer.update()
    for o in roots:
        if max(o.dimensions) > 5.0:
            o.scale = [s * 0.001 for s in o.scale]
        o.parent = target
        o.location = (0, 0, 0)
    if hide_proxies:
        for child in target.children_recursive:
            if child.get("atlas_proxy"):
                child.hide_render = child.hide_viewport = True
    return new


# ── Main ───────────────────────────────────────────────────────────────────

def main():
    scene = bpy.context.scene
    if RESET_SCENE:
        reset_scene()
    setup_units_and_render(scene)
    setup_world(scene)
    setup_compositor(scene)

    m = build_materials()
    root = get_coll("ATLAS_Panel", scene.collection)
    build_enclosure(get_coll("Enclosure", root), m)
    door = build_door(get_coll("Door", root), m)
    build_pedestal(get_coll("Pedestal", root), m)
    build_ducts(get_coll("Cable_Ducts", root), m)
    anchors = build_placeholders(root, m)
    build_wiring(get_coll("Wiring", root), m)
    build_emissives(get_coll("Emissives", root), anchors)
    build_lights_camera(scene, root)
    animate_door(door)

    scene.frame_set(1)
    print(f"ATLAS panel ready: frames 1–{FRAME_END} @ {FPS} fps "
          f"(intro 1–{INTRO_END}, loop {LOOP_START}–{FRAME_END}).")


if __name__ == "__main__":
    main()
