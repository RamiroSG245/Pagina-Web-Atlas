"""
setup_atlas_panel.py — Atlas Tecnologías hero panel scene (Blender 4.x and 5.x, Cycles).

Builds the whole enclosure procedurally from the reference photo: body, canopy, door
pivoted on its hinge axis with gasket, perforated stiffeners, rear of the pushbuttons,
tied harness, slotted document holder and the real ATLAS label; pedestal; mounting plate;
slotted ducts with real finger geometry; DIN rails with breakers, relays and terminals;
a PowerFlex-style drive; contactors, rotary disconnect with shaft, motor starters and
yellow safety modules; Bézier harnesses; studio lighting for a dark UI; an 80 mm camera;
a seamless #090e1b background and the two-part animation:

    Intro  frames   1–75  (0.0–2.5 s @ 30 fps): door opens 18° → 105°, LCD powers up.
    Loop   frames  76–195 (2.5–6.5 s, 120 f):   door still, LEDs + LCD pulse, periodic.

Every procedural device hangs from a named empty (CAD_*). If a real model arrives later,
import_cad() parents it to that empty, hides the procedural stand-in and runs
polish_imported_materials() on it.

Run: Blender > Scripting > open this file > Run Script, or headless:
    Blender -b --factory-startup --python blender/setup_atlas_panel.py
Saves blender/atlas_panel.blend next to this script (SAVE_BLEND).
Units: 1 Blender unit = 1 m. Display unit is millimetres.
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

# ── Configuration ──────────────────────────────────────────────────────────

RESET_SCENE = True          # Remove the ATLAS collections (and the default cube/light/camera) first.
SAVE_BLEND = True           # Write atlas_panel.blend next to this script.
FPS = 30
INTRO_END = 75              # Last intro frame (2.5 s).
LOOP_START = 76
LOOP_LEN = 120              # 4 s. Every loop pattern below is periodic over this length.
FRAME_END = LOOP_START + LOOP_LEN - 1   # 195
DOOR_START_DEG = -18.0      # Negative Z rotation swings the door towards the camera.
DOOR_OPEN_DEG = -105.0
DOOR_OPEN_FRAME = 72        # Door settles here; the web HUD appears at the same moment (2.4 s).

RES_X, RES_Y = 864, 1080    # 4:5 portrait: ≥ 2x the Hero column width on Retina; encoded at 720×900.
SAMPLES = 64                # Adaptive + OpenImageDenoise: clean at web size.
EXPOSURE = -0.35            # View exposure (stops). The background plate is compensated (see setup_compositor).
GLARE_THRESHOLD = 4.0       # Only LEDs (emission 18–40) bloom; lit sheet metal never does.
CATCHER_ALPHA_FLOOR = 0.26  # Drops the uniform ~20 % veil the catcher leaves with light linking; contact shadow survives.

BG_HEX = "#090e1b"          # Must match the Hero background in CSS.
ACCENT_HEX = "#ffaa01"

# Enclosure dimensions (metres), proportions taken from the reference photo.
W, H, D = 0.80, 1.40, 0.40  # Body width, height, depth.
T = 0.02                    # Visual wall thickness (folded sheet edge).
P = 0.55                    # Pedestal height: the body sits on z = P.
DOOR_T = 0.025
DOOR_INNER = DOOR_T / 2     # Door inner face, in door-local +Y.

PLATE_Y = D / 2 - T - 0.03  # Mounting plate centre (y grows towards the back).
PLATE_FRONT = PLATE_Y - 0.0015

# Layout of the mounting plate (world z of rows and ducts).
DUCT_W, DUCT_D = 0.06, 0.08
DUCT_X = W / 2 - 0.08                       # Vertical ducts at the plate edges.
Z_DUCTS_H = (1.83, 1.62, 1.40, 0.90, 0.66)  # Horizontal ducts.
Z_ROW1, Z_ROW2 = 1.725, 1.51                # DIN rail rows.
Z_PF = 1.165                                # PowerFlex centre (between the 1.40 and 0.90 ducts).
Z_BOTTOM = 0.78                             # Bottom row centre.
X_MID_DUCT = 0.04


def script_dir() -> str:
    """Folder of this script, whether run headless (--python) or from Blender's Text Editor."""
    candidates = []
    if "__file__" in globals():
        candidates.append(os.path.abspath(__file__))
    for text in bpy.data.texts:
        if text.filepath and text.name.startswith("setup_atlas_panel"):
            candidates.append(bpy.path.abspath(text.filepath))
    for path in candidates:
        if os.path.isfile(path):
            return os.path.dirname(path)
    return bpy.path.abspath("//") or os.getcwd()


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


def box_mesh(name, sx, sy, sz, offset=(0.0, 0.0, 0.0)):
    """Box of the given size; `offset` moves the geometry so the origin can sit on a pivot."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=offset, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return me


def cyl_mesh(name, radius, depth, segments=20):
    """Cylinder along local Y (pointing out of the mounting plate / door)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=depth,
                          matrix=Matrix.Rotation(math.radians(90), 4, "X"))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4      # Smooth the side, keep the caps flat.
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
    """Bevelled box. The bevel is capped to a quarter of the thinnest side so tiny parts stay clean."""
    obj = add_obj(name, box_mesh(name, *size, offset=offset), coll, location, mat, parent)
    width = min(bevel, 0.25 * min(size))
    if width > 0.0002:
        add_bevel(obj, width, 3 if width > 0.001 else 2)
    return obj


def cyl(name, radius, depth, location, mat, coll, parent=None, segments=20):
    return add_obj(name, cyl_mesh(name, radius, depth, segments), coll, location, mat, parent)


def orient(obj, direction):
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector(direction).to_track_quat("Z", "Y")


def tube(name, a, b, s, mat, coll, bevel=0.002):
    """Square tube of side `s` from point a to point b (pedestal frame)."""
    a, b = Vector(a), Vector(b)
    obj = box(name, (s, s, (b - a).length), (a + b) / 2, mat, coll, bevel)
    orient(obj, b - a)
    return obj


def array(obj, count, pitch, axis=0, name="Array"):
    """Constant-offset array (repeated hardware: terminals, breakers, duct fingers, holes)."""
    mod = obj.modifiers.new(name, "ARRAY")
    mod.count = count
    mod.use_relative_offset = False
    mod.use_constant_offset = True
    offset = [0.0, 0.0, 0.0]
    offset[axis] = pitch
    mod.constant_offset_displace = offset
    return obj


def empty(name, coll, location, parent=None, size=0.05):
    obj = add_obj(name, None, coll, location, parent=parent)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = size
    return obj


def proxy(obj):
    """Mark procedural geometry that stands in for a commercial part (hidden by import_cad)."""
    obj["atlas_proxy"] = True
    return obj


def cable(name, points, radius, mat, coll, parent=None):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    cu.resolution_u = 10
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


def micro_surface(nt, bsdf, scale, rough_lo, rough_hi, bump_strength, bump_distance=0.0004, detail=6.0):
    """Fine noise → roughness range + soft bump. Breaks up flat CG surfaces."""
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    noise.inputs["Roughness"].default_value = 0.6
    remap = nt.nodes.new("ShaderNodeMapRange")
    remap.inputs["From Min"].default_value = 0.3
    remap.inputs["From Max"].default_value = 0.7
    remap.inputs["To Min"].default_value = rough_lo
    remap.inputs["To Max"].default_value = rough_hi
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = bump_distance
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], remap.inputs["Value"])
    nt.links.new(remap.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def mat_epoxy(name, color_hex, rough_lo=0.42, rough_hi=0.58):
    """Textured epoxy powder coat (~1 mm grain)."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba(color_hex)
    bsdf.inputs["Metallic"].default_value = 0.0
    micro_surface(nt, bsdf, 900.0, rough_lo, rough_hi, 0.08)
    return mat


def mat_plastic(name, color_hex, rough_lo=0.34, rough_hi=0.46, bump=0.03, scale=350.0):
    """Technical plastic: moderate specular, slight roughness variation (not toy-glossy, not dead-matte)."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba(color_hex)
    bsdf.inputs["Specular IOR Level"].default_value = 0.45
    micro_surface(nt, bsdf, scale, rough_lo, rough_hi, bump, 0.0003, detail=4.0)
    return mat


def mat_metal(name, color_hex, rough_lo=0.22, rough_hi=0.34):
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba(color_hex)
    bsdf.inputs["Metallic"].default_value = 1.0
    micro_surface(nt, bsdf, 120.0, rough_lo, rough_hi, 0.02, 0.0002, detail=3.0)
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
    noise.inputs["Scale"].default_value = 22.0      # Soft zinc spangle; low contrast so gaps never read as camouflage.
    noise.inputs["Detail"].default_value = 1.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "LINEAR"
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.30, 0.30, 0.30, 1)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (0.35, 0.35, 0.35, 1)
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    return mat


def mat_label(name, image_path):
    """Printed label: the real ATLAS logo as an image texture, satin finish."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Roughness"].default_value = 0.42
    bsdf.inputs["Specular IOR Level"].default_value = 0.4
    if os.path.isfile(image_path):
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(image_path, check_existing=True)
        tex.interpolation = "Cubic"
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        print(f"[atlas] Label texture not found: {image_path} (using plain white)")
        bsdf.inputs["Base Color"].default_value = rgba("#f1f1ee")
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
        "pedestal": mat_epoxy("ATL_Pedestal_BlackMatte", "#050506", 0.62, 0.78),
        "rubber": mat_simple("ATL_Rubber_Gasket", "#090909", roughness=0.82),
        "galv": mat_galvanized("ATL_Galvanized_Plate"),
        "duct": mat_plastic("ATL_Duct_Grey", "#8a8e93", 0.45, 0.55, 0.02),
        "duct_core": mat_simple("ATL_Duct_Core", "#17181a", roughness=0.7),
        "rail": mat_metal("ATL_DIN_Rail", "#c3c8ce", 0.2, 0.32),
        "steel": mat_metal("ATL_Steel_Hardware", "#a9adb2", 0.25, 0.38),
        "screw": mat_metal("ATL_Screw_Zinc", "#d0d3d6", 0.18, 0.3),
        "copper": mat_metal("ATL_Copper", "#d9906a", 0.18, 0.3),
        "wire_blue": mat_plastic("ATL_Wire_Blue", "#1f4fa8", 0.3, 0.4, 0.0),
        "wire_black": mat_plastic("ATL_Wire_Black", "#121212", 0.32, 0.42, 0.0),
        "wire_grey": mat_plastic("ATL_Wire_Grey", "#8d9196", 0.32, 0.42, 0.0),
        "wire_white": mat_plastic("ATL_Wire_White", "#e6e6e2", 0.32, 0.42, 0.0),
        "wire_red": mat_plastic("ATL_Wire_Red", "#b0231f", 0.32, 0.42, 0.0),
        "wire_yg": mat_plastic("ATL_Wire_YellowGreen", "#9ab832", 0.32, 0.42, 0.0),
        "tie": mat_plastic("ATL_Cable_Tie", "#1a1a1a", 0.4, 0.5, 0.0),
        "pl_white": mat_plastic("ATL_Plastic_DriveWhite", "#e3e4e2"),
        "pl_light": mat_plastic("ATL_Plastic_LightGrey", "#c9ccce"),
        "pl_term": mat_plastic("ATL_Plastic_TerminalGrey", "#9aa0a6"),
        "pl_blue": mat_plastic("ATL_Plastic_TerminalBlue", "#2c5fb3"),
        "pl_dark": mat_plastic("ATL_Plastic_Charcoal", "#2a2c30"),
        "pl_black": mat_plastic("ATL_Plastic_Black", "#141518", 0.38, 0.46),
        "pl_textured": mat_plastic("ATL_Plastic_TexturedCover", "#34373b", 0.42, 0.5, 0.18, 1600.0),
        "pl_yellow": mat_plastic("ATL_Plastic_SafetyYellow", "#f2c200"),
        "pl_yg": mat_plastic("ATL_Plastic_TerminalPE", "#8fb52e"),
        "pl_red": mat_plastic("ATL_Plastic_Red", "#b3261e"),
        "recess": mat_simple("ATL_Recess_Dark", "#0a0a0b", roughness=0.8),
        "label_white": mat_plastic("ATL_Label_Backing", "#efefec", 0.38, 0.44, 0.0),
        "label_atlas": mat_label("ATL_Label_ATLAS", os.path.join(script_dir(), "textures", "atlas_label.png")),
    }


# ── Imported CAD: material polish ──────────────────────────────────────────

def polish_imported_materials(obj, bevel_width=0.0006):
    """
    Make imported CAD (FreeCAD .glb/.obj) sit with the procedural scene: CAD exports usually
    carry flat, unlit-looking materials (single roughness, no micro detail) and hard normals.
    For every mesh under `obj` (inclusive):
      - missing material → charcoal technical plastic;
      - Principled BSDF without a roughness texture → noise-driven roughness range + soft bump
        (metals 0.20–0.34, plastics 0.34–0.46) and Specular IOR Level 0.45 on plastics;
      - smooth shading by angle (30°) and a tiny bevel so edges catch the key and rim lights.
    Safe to run more than once: already-polished materials are skipped.
    """
    fallback = bpy.data.materials.get("ATL_Plastic_Charcoal") or mat_plastic("ATL_Plastic_Charcoal", "#2a2c30")
    meshes = [o for o in [obj, *obj.children_recursive] if o.type == "MESH"]
    for mesh_obj in meshes:
        me = mesh_obj.data
        if not me.materials:
            me.materials.append(fallback)
        for i, mat in enumerate(me.materials):
            if mat is None:
                me.materials[i] = fallback
                continue
            if mat.get("atlas_polished") or not mat.use_nodes:
                continue
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is None or bsdf.inputs["Roughness"].is_linked:
                continue
            metallic = bsdf.inputs["Metallic"].default_value > 0.5
            if metallic:
                micro_surface(nt, bsdf, 120.0, 0.20, 0.34, 0.02, 0.0002, detail=3.0)
            else:
                bsdf.inputs["Specular IOR Level"].default_value = 0.45
                micro_surface(nt, bsdf, 350.0, 0.34, 0.46, 0.03, 0.0003, detail=4.0)
            mat["atlas_polished"] = True
        if hasattr(me, "set_sharp_from_angle"):           # Blender 4.1+
            me.set_sharp_from_angle(angle=math.radians(30))
        if not mesh_obj.modifiers.get("Bevel"):
            add_bevel(mesh_obj, bevel_width, 2)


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


def enable_gpu(scene):
    """Use Metal (macOS), OptiX or CUDA when available; otherwise Cycles stays on CPU."""
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
    except KeyError:
        return "CPU"
    for backend in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type == backend]
        if gpus:
            for d in prefs.devices:
                d.use = d.type == backend
            scene.cycles.device = "GPU"
            return backend
    scene.cycles.device = "CPU"
    return "CPU"


def setup_units_and_render(scene):
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "MILLIMETERS"

    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.samples = SAMPLES
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.025
    cy.use_denoising = True
    cy.denoiser = "OPENIMAGEDENOISE"
    cy.max_bounces = 6
    cy.diffuse_bounces = 3
    cy.glossy_bounces = 3
    scene.render.use_persistent_data = True   # Keep BVH/textures between frames of the animation.
    print(f"[atlas] Cycles device: {enable_gpu(scene)}")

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
    scene.view_settings.exposure = EXPOSURE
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
        glare.inputs["Threshold"].default_value = GLARE_THRESHOLD
        glare.inputs["Strength"].default_value = 0.35
        glare.inputs["Size"].default_value = 0.08
        return glare.outputs["Image"]
    glare.glare_type = "FOG_GLOW"                    # Blender 4.x
    glare.quality = "HIGH"
    glare.threshold = GLARE_THRESHOLD
    glare.size = 5
    glare.mix = -0.6
    return glare.outputs[0]


def catcher_floor(tree, rl):
    """Drop the faint, far shadow-catcher alpha (< CATCHER_ALPHA_FLOOR) and rescale the rest.
    Catcher pixels are black with alpha, so replacing alpha only lightens far shadows; the dense
    contact shadow under the pedestal survives, and the frame edges stay exactly #090e1b."""
    blender5 = bpy.app.version >= (5, 0, 0)            # 5.x compositor reuses the shader Map Range node.
    remap = tree.nodes.new("ShaderNodeMapRange" if blender5 else "CompositorNodeMapRange")
    if blender5:
        remap.inputs["From Min"].default_value = CATCHER_ALPHA_FLOOR
        remap.inputs["From Max"].default_value = 1.0
        remap.clamp = True
    else:                                              # Blender 4.x compositor Map Range
        remap.inputs["From Min"].default_value = CATCHER_ALPHA_FLOOR
        remap.use_clamp = True
    set_alpha = tree.nodes.new("CompositorNodeSetAlpha")
    if "Type" in set_alpha.inputs:
        set_alpha.inputs["Type"].default_value = "Replace Alpha"
    else:
        set_alpha.mode = "REPLACE_ALPHA"
    tree.links.new(rl.outputs["Alpha"], remap.inputs[0])
    tree.links.new(rl.outputs["Image"], set_alpha.inputs["Image"])
    tree.links.new(remap.outputs[0], set_alpha.inputs["Alpha"])
    return set_alpha.outputs["Image"]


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
    # The plate goes through the same view exposure as the render: pre-compensate it so the
    # output still lands exactly on #090e1b.
    gain = 2.0 ** -EXPOSURE
    plate.outputs[0].default_value = (*(c * gain for c in hex_to_linear(BG_HEX)), 1.0)
    over = tree.nodes.new("CompositorNodeAlphaOver")
    bg_in = over.inputs["Background"] if "Background" in over.inputs else over.inputs[1]
    fg_in = over.inputs["Foreground"] if "Foreground" in over.inputs else over.inputs[2]
    viewer = tree.nodes.new("CompositorNodeViewer")
    # Glare runs after the composite so it can never blur the alpha into the background;
    # with the high threshold it only touches the LEDs, far from the frame edges.
    tree.links.new(plate.outputs[0], bg_in)          # Flat #090e1b plate.
    tree.links.new(catcher_floor(tree, rl), fg_in)   # Render, with shadow-catcher alpha.
    tree.links.new(over.outputs["Image"], glare.inputs["Image"])
    tree.links.new(glare_out, out_socket)
    tree.links.new(glare_out, viewer.inputs["Image"])


# ── Enclosure, pedestal, ducts ─────────────────────────────────────────────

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
    # Side lock and handle (right flank, as in the photo).
    box("Lock_Body", (0.012, 0.05, 0.06), (W / 2 + 0.006, -D / 2 + 0.06, P + 0.22), m["steel"], coll, 0.002)
    lock = cyl("Lock_Cylinder", 0.011, 0.01, (W / 2 + 0.013, -D / 2 + 0.06, P + 0.22), m["steel"], coll)
    lock.rotation_euler = (0, 0, math.radians(90))
    # Cable glands in the floor plate, where the field cables enter.
    for i, x in enumerate((-0.2, -0.1, 0.0, 0.1)):
        g = cyl(f"Cable_Gland_{i}", 0.014, 0.018, (x, 0.02, P + T + 0.009), m["pl_black"], coll)
        g.rotation_euler = (math.radians(90), 0, 0)


def build_pedestal(coll, m):
    s = 0.04
    box("Pedestal_Skirt", (W, D, 0.06), (0, 0, P - 0.03), m["pedestal"], coll, 0.002)
    for side in (-1, 1):
        x = side * (W / 2 - 0.03)
        tube(f"Pedestal_Leg_F_{side}", (x, -D / 2 + 0.03, P - 0.06), (x, -D / 2 - 0.20, s / 2), s, m["pedestal"], coll)
        tube(f"Pedestal_Leg_B_{side}", (x, D / 2 - 0.03, P - 0.06), (x, D / 2 + 0.20, s / 2), s, m["pedestal"], coll)
        tube(f"Pedestal_Runner_{side}", (x, -D / 2 - 0.26, s / 2), (x, D / 2 + 0.26, s / 2), s, m["pedestal"], coll)
    tube("Pedestal_Cross", (-W / 2 + 0.03, D / 2 + 0.10, 0.18), (W / 2 - 0.03, D / 2 + 0.10, 0.18), 0.03, m["pedestal"], coll)


def duct(name, length, vertical, cx, cz, m, coll):
    """Slotted duct with real fingers: dark core, finger arrays on both side walls, front cover."""
    a = 2 if vertical else 0           # Axis along the duct.
    c = 0 if vertical else 2           # In-plane axis across the duct (side walls face ±c).
    yc = PLATE_FRONT - DUCT_D / 2
    centre = [cx, yc, cz]

    def size(along, across, depth):
        s = [0.0, depth, 0.0]
        s[a], s[c] = along, across
        return tuple(s)

    box(f"{name}_Core", size(length, DUCT_W - 0.006, DUCT_D - 0.004), tuple(centre), m["duct_core"], coll, 0)
    pitch, finger = 0.012, 0.0072
    count = max(1, int((length - 0.004) / pitch))
    for s in (-1, 1):
        loc = list(centre)
        loc[a] = centre[a] - length / 2 + 0.002 + finger / 2
        loc[c] = centre[c] + s * (DUCT_W / 2 - 0.0013)
        loc[1] = yc + 0.002
        f = box(f"{name}_Fingers_{'A' if s < 0 else 'B'}", size(finger, 0.0026, DUCT_D - 0.008), tuple(loc), m["duct"], coll, 0)
        array(f, count, pitch, a)
    cover = list(centre)
    cover[1] = PLATE_FRONT - DUCT_D + 0.002
    box(f"{name}_Cover", size(length, DUCT_W + 0.004, 0.004), tuple(cover), m["duct"], coll, 0.0012)


def build_ducts(coll, m):
    z_lo, z_hi = P + 0.09, P + H - 0.09
    duct("Duct_V_L", z_hi - z_lo, True, -DUCT_X, (z_lo + z_hi) / 2, m, coll)
    duct("Duct_V_R", z_hi - z_lo, True, DUCT_X, (z_lo + z_hi) / 2, m, coll)
    top, bottom = Z_DUCTS_H[2] - DUCT_W / 2, Z_DUCTS_H[3] + DUCT_W / 2
    duct("Duct_V_Mid", top - bottom, True, X_MID_DUCT, (top + bottom) / 2, m, coll)
    span = 2 * DUCT_X - DUCT_W
    for i, z in enumerate(Z_DUCTS_H):
        duct(f"Duct_H_{i}", span, False, 0.0, z, m, coll)


# ── Door ───────────────────────────────────────────────────────────────────

def label_quad(name, w, h, coll, location, mat, parent):
    """Quad facing door-local +Y with UVs oriented so the texture reads correctly from inside."""
    verts = [(w / 2, 0, -h / 2), (-w / 2, 0, -h / 2), (-w / 2, 0, h / 2), (w / 2, 0, h / 2)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for loop, co in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop.uv = co
    return add_obj(name, me, coll, location, mat, parent)


def build_door(coll, m):
    """Door origin sits exactly on the hinge axis (front-left vertical edge of the body)."""
    hinge = (-W / 2, -D / 2 - DOOR_T / 2 - 0.002, P + H / 2)
    door = box("Door", (W, DOOR_T, H), hinge, m["epoxy"], coll, 0.003, offset=(W / 2, 0, 0))
    door.rotation_mode = "XYZ"
    door.rotation_euler.z = math.radians(DOOR_START_DEG)
    y0 = DOOR_INNER

    # Perforated inner stiffener frame.
    fw, fd, ins = 0.035, 0.018, 0.085
    rails = [
        ("L", (fw, fd, H - 2 * ins), (ins, y0 + fd / 2, 0), 2),
        ("R", (fw, fd, H - 2 * ins), (W - ins, y0 + fd / 2, 0), 2),
        ("T", (W - 2 * ins, fd, fw), (W / 2, y0 + fd / 2, H / 2 - ins), 0),
        ("B", (W - 2 * ins, fd, fw), (W / 2, y0 + fd / 2, -H / 2 + ins), 0),
    ]
    for tag, size, loc, axis in rails:
        box(f"Door_Frame_{tag}", size, loc, m["epoxy"], coll, 0.0015, parent=door)
        length = size[axis]
        count = int((length - 0.04) / 0.03)
        start = list(loc)
        start[axis] = loc[axis] - (count - 1) * 0.03 / 2
        start[1] = y0 + fd + 0.0003
        holes = box(f"Door_Frame_{tag}_Holes", (0.006, 0.0008, 0.006), tuple(start), m["recess"], coll, 0, parent=door)
        array(holes, count, 0.03, axis)

    # Perimeter rubber gasket.
    cu = bpy.data.curves.new("Door_Gasket", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.0075
    cu.bevel_resolution = 3
    sp = cu.splines.new("POLY")
    g, y = 0.028, y0 + 0.004
    corners = [(g, y, -H / 2 + g), (W - g, y, -H / 2 + g), (W - g, y, H / 2 - g), (g, y, H / 2 - g)]
    sp.points.add(len(corners) - 1)
    for pt, c in zip(sp.points, corners):
        pt.co = (*c, 1.0)
    sp.use_cyclic_u = True
    add_obj("Door_Gasket", cu, coll, mat=m["rubber"], parent=door)

    # Hinges (visual only; the pivot is the door origin).
    for i, z in enumerate((H / 2 - 0.18, 0.0, -H / 2 + 0.18)):
        box(f"Hinge_{i}", (0.02, 0.03, 0.07), (-0.004, 0.0, z), m["steel"], coll, 0.002, parent=door)

    # ATLAS label (real logo texture) on a backing plate, top-left of the inner face.
    lx, lz = 0.215, H / 2 - 0.165
    box("ATLAS_Plate", (0.17, 0.002, 0.066), (lx, y0 + 0.001, lz), m["label_white"], coll, 0.0008, parent=door)
    label_quad("ATLAS_Label", 0.155, 0.0515, coll, (lx, y0 + 0.0022, lz), m["label_atlas"], door)
    for i, sx in enumerate((-1, 1)):
        cyl(f"ATLAS_Rivet_{i}", 0.0022, 0.0015, (lx + sx * 0.079, y0 + 0.0025, lz), m["screw"], coll, parent=door)

    # Rear of the door-mounted pushbuttons / pilot lights: nut ring + contact block + terminals.
    pb_z = 0.33
    pb_xs = [0.17 + i * 0.055 for i in range(5)]
    for i, x in enumerate(pb_xs):
        cyl(f"PB_Nut_{i}", 0.017, 0.006, (x, y0 + 0.003, pb_z), m["pl_black"], coll, parent=door)
        box(f"PB_Adapter_{i}", (0.03, 0.012, 0.03), (x, y0 + 0.012, pb_z), m["pl_black"], coll, 0.0015, parent=door)
        box(f"PB_Contact_{i}", (0.028, 0.03, 0.026), (x, y0 + 0.033, pb_z), m["pl_white"], coll, 0.0015, parent=door)
        for k, sx in enumerate((-1, 1)):
            box(f"PB_Screw_{i}_{k}", (0.005, 0.002, 0.005), (x + sx * 0.008, y0 + 0.049, pb_z - 0.006), m["screw"], coll, 0, parent=door)

    # Door harness: trunk from the hinge (where the cabinet bundle arrives) to the last pushbutton,
    # with no loose tail. Each contact block drops one wire straight from its bottom centre into
    # the trunk, and a cable tie sits on every junction, like a combed harness.
    hz, hy = 0.16, y0 + 0.024
    trunk_end = pb_xs[-1] + 0.004
    trunk = [(0.03, hy, hz), (0.08, hy, hz), ((0.08 + trunk_end) / 2, hy, hz), (trunk_end, hy, hz)]   # Level: no Bézier overshoot.
    cable("Door_Harness", trunk, 0.0075, m["wire_black"], coll, parent=door)
    tie_xs = [0.075, 0.122] + pb_xs
    for i, tx in enumerate(tie_xs):
        tie = box(f"Door_Tie_{i}", (0.0035, 0.0195, 0.0195), (tx, hy, hz), m["tie"], coll, 0.0008, parent=door)
        tie["atlas_tie"] = True
    colours = [m["wire_blue"], m["wire_black"], m["wire_blue"], m["wire_red"], m["wire_blue"]]
    block_y, block_bottom = y0 + 0.033, pb_z - 0.013
    for i, x in enumerate(pb_xs):
        cable(f"PB_Wire_{i}", [
            (x, block_y, block_bottom + 0.002),          # Starts inside the contact block.
            (x, block_y - 0.001, block_bottom - 0.04),
            (x, hy + 0.002, hz + 0.03),
            (x, hy, hz),                                  # Ends inside the trunk, under the tie.
        ], 0.0016, colours[i], coll, parent=door)

    # Slotted document holder (portaplanos), lower part of the inner face.
    px, pz, pw, ph, pd = 0.30, -0.45, 0.24, 0.25, 0.035
    front = box("DocHolder_Front", (pw, 0.003, ph), (px, y0 + pd, pz), m["epoxy"], coll, 0.0012, parent=door)
    box("DocHolder_Side_L", (0.003, pd, ph), (px - pw / 2, y0 + pd / 2, pz), m["epoxy"], coll, 0.001, parent=door)
    box("DocHolder_Side_R", (0.003, pd, ph), (px + pw / 2, y0 + pd / 2, pz), m["epoxy"], coll, 0.001, parent=door)
    box("DocHolder_Bottom", (pw, pd, 0.003), (px, y0 + pd / 2, pz - ph / 2), m["epoxy"], coll, 0.001, parent=door)
    cutter = box("DocHolder_SlotCutter", (0.026, 0.02, 0.016), (px - 0.08, y0 + pd, pz - 0.08), None, coll, 0, parent=door)
    array(cutter, 5, 0.04, 0, "ArrayX")
    array(cutter, 5, 0.04, 2, "ArrayZ")
    cutter.hide_render = True
    cutter.display_type = "WIRE"
    slots = front.modifiers.new("Slots", "BOOLEAN")
    slots.operation = "DIFFERENCE"
    slots.object = cutter
    return door


def hook_to(curve_obj, target, point_indices):
    """Hook Bézier control points (with their handles) to `target`, frozen at the current pose."""
    mod = curve_obj.modifiers.new("Hook_Door", "HOOK")
    mod.object = target
    indices = []
    for i in point_indices:
        indices += [3 * i, 3 * i + 1, 3 * i + 2]
    mod.vertex_indices_set(indices)
    bpy.context.view_layer.update()
    mod.matrix_inverse = target.matrix_world.inverted()
    return mod


def build_door_crossing(coll, door, m):
    """Bundle from the left vertical duct, over the hinge, into the door harness. The door-side
    points are hooked to the door, so the bundle follows it while it opens."""
    bpy.context.view_layer.update()
    to_world = door.matrix_world
    yd = PLATE_FRONT - DUCT_D
    points = [
        Vector((-DUCT_X, yd + 0.01, 1.30)),
        Vector((-DUCT_X - 0.01, yd - 0.06, 1.33)),
        Vector((-W / 2 + 0.03, -D / 2 + 0.02, 1.34)),
        to_world @ Vector((-0.01, DOOR_INNER + 0.05, hz_world_to_local(1.31))),
        to_world @ Vector((0.03, DOOR_INNER + 0.024, 0.16)),      # Same height as the door trunk start.
    ]
    obj = cable("Door_Crossing_Harness", points, 0.0075, m["wire_black"], coll)
    hook_to(obj, door, [3, 4])


def hz_world_to_local(z_world):
    return z_world - (P + H / 2)


# ── Procedural hardware ────────────────────────────────────────────────────

def din_rail(name, x0, x1, z, coll, m):
    """35 mm top-hat rail: back strip + two lips, with end stops."""
    fy = PLATE_FRONT
    box(f"{name}_Base", (x1 - x0, 0.0015, 0.027), ((x0 + x1) / 2, fy - 0.0075, z), m["rail"], coll, 0.0004)
    for s in (-1, 1):
        box(f"{name}_Lip_{s}", (x1 - x0, 0.0075, 0.0015), ((x0 + x1) / 2, fy - 0.00375, z + s * 0.0135), m["rail"], coll, 0.0004)
        box(f"{name}_Flange_{s}", (x1 - x0, 0.0015, 0.004), ((x0 + x1) / 2, fy - 0.0075, z + s * 0.0155), m["rail"], coll, 0.0004)
    slots = box(f"{name}_Slots", (0.012, 0.0004, 0.0055), (x0 + 0.012, fy - 0.0084, z), m["recess"], coll, 0)
    array(slots, int((x1 - x0 - 0.02) / 0.025), 0.025)


def end_stop(name, x, z, coll, m, parent=None):
    box(name, (0.009, 0.042, 0.05), (x, PLATE_FRONT - 0.03, z), m["pl_term"], coll, 0.0012, parent)


def slot(root_coll, name, loc):
    sub = get_coll(name, root_coll)
    return sub, empty(name, sub, loc)


def breaker_row(c, e, count, m):
    """Miniature circuit breakers (17.5 mm modules): stepped body, toggle lever, screw access."""
    pitch = 0.018
    parts = [
        ("Base", (0.0172, 0.055, 0.085), (0, -0.0275, 0), m["pl_white"], 0.0012),
        ("Crown", (0.0172, 0.018, 0.045), (0, -0.064, 0), m["pl_white"], 0.0012),
        ("Lever", (0.0062, 0.011, 0.012), (0, -0.0785, 0.006), m["pl_black"], 0.0008),
        ("LeverSlot", (0.0075, 0.0006, 0.02), (0, -0.0733, 0.002), m["recess"], 0),
        ("Screw_T", (0.0072, 0.0012, 0.0065), (0, -0.0556, 0.032), m["recess"], 0),
        ("Screw_B", (0.0072, 0.0012, 0.0065), (0, -0.0556, -0.032), m["recess"], 0),
        ("Indicator", (0.006, 0.0008, 0.004), (0, -0.0733, -0.014), m["pl_red"], 0),
    ]
    for tag, size, loc, mat, bev in parts:
        array(proxy(box(f"{e.name}_{tag}", size, loc, mat, c, bev, parent=e)), count, pitch)
    return count * pitch


def relay_row(c, e, count, m):
    """Slim interface relays: grey base, blue relay cover, release lever."""
    pitch = 0.0127
    parts = [
        ("Base", (0.0122, 0.05, 0.09), (0, -0.025, 0), m["pl_term"], 0.0008),
        ("Cover", (0.0112, 0.022, 0.045), (0, -0.061, 0.012), m["pl_blue"], 0.0009),
        ("Lever", (0.006, 0.006, 0.008), (0, -0.053, -0.024), m["pl_black"], 0.0006),
        ("Screw_T", (0.006, 0.0012, 0.005), (0, -0.0506, 0.038), m["recess"], 0),
        ("Screw_B", (0.006, 0.0012, 0.005), (0, -0.0506, -0.038), m["recess"], 0),
    ]
    for tag, size, loc, mat, bev in parts:
        array(proxy(box(f"{e.name}_{tag}", size, loc, mat, c, bev, parent=e)), count, pitch)
    return count * pitch


def terminal_row(c, e, count, mat, m, fused=False):
    """Feed-through terminals (6.2 mm): body, screw recesses, bridge channel; fused ones get a lever."""
    pitch = 0.0062
    parts = [
        ("Body", (0.0058, 0.045, 0.068), (0, -0.0225, 0), mat, 0.0006),
        ("Ridge", (0.0058, 0.006, 0.03), (0, -0.048, 0), mat, 0.0005),
        ("Screw_T", (0.0036, 0.0012, 0.0055), (0, -0.0456, 0.024), m["recess"], 0),
        ("Screw_B", (0.0036, 0.0012, 0.0055), (0, -0.0456, -0.024), m["recess"], 0),
        ("Bridge", (0.0022, 0.0008, 0.009), (0, -0.0512, 0), m["recess"], 0),
    ]
    if fused:
        parts.append(("FuseLever", (0.0052, 0.012, 0.022), (0, -0.057, 0.006), m["pl_black"], 0.0006))
    for tag, size, loc, mt, bev in parts:
        array(proxy(box(f"{e.name}_{tag}", size, loc, mt, c, bev, parent=e)), count, pitch)
    return count * pitch


def build_rows(root, m):
    coll = get_coll("CAD_Placeholders", root)
    rails = get_coll("DIN_Rails", root)
    fy = PLATE_FRONT
    x_lo, x_hi = -DUCT_X + DUCT_W / 2 + 0.004, DUCT_X - DUCT_W / 2 - 0.004
    din_rail("DIN_Rail_Row1", x_lo, x_hi, Z_ROW1, rails, m)
    din_rail("DIN_Rail_Row2", x_lo, x_hi, Z_ROW2, rails, m)

    # Row 1: breakers | relays | terminals | fused terminals, rail visible at the right end.
    x = x_lo + 0.014
    end_stop("Row1_EndStop_L", x - 0.01, Z_ROW1, rails, m)
    c, e = slot(coll, "CAD_Breakers_Row1", (x, fy - 0.0075, Z_ROW1))
    x += breaker_row(c, e, 6, m) + 0.01
    c, e = slot(coll, "CAD_Relays_Row1", (x, fy - 0.0075, Z_ROW1))
    x += relay_row(c, e, 8, m) + 0.01
    c, e = slot(coll, "CAD_Terminals_Row1", (x, fy - 0.0075, Z_ROW1))
    x += terminal_row(c, e, 20, m["pl_term"], m) + 0.004
    c, e = slot(coll, "CAD_FuseTerminals_Row1", (x, fy - 0.0075, Z_ROW1))
    x += terminal_row(c, e, 8, m["pl_dark"], m, fused=True)
    end_stop("Row1_EndStop_R", x + 0.002, Z_ROW1, rails, m)

    # Row 2: grey | blue | PE terminals, comms module (TX/RX), fused terminals.
    x = x_lo + 0.014
    end_stop("Row2_EndStop_L", x - 0.01, Z_ROW2, rails, m)
    c, e = slot(coll, "CAD_Terminals_Row2", (x, fy - 0.0075, Z_ROW2))
    x += terminal_row(c, e, 16, m["pl_term"], m) + 0.002
    c2, e2 = slot(coll, "CAD_Terminals_Row2_Blue", (x, fy - 0.0075, Z_ROW2))
    x += terminal_row(c2, e2, 18, m["pl_blue"], m) + 0.002
    c3, e3 = slot(coll, "CAD_Terminals_Row2_PE", (x, fy - 0.0075, Z_ROW2))
    x += terminal_row(c3, e3, 5, m["pl_yg"], m) + 0.03
    c, comms = slot(coll, "CAD_Comms_Module", (x, fy - 0.0075, Z_ROW2))
    proxy(box("Comms_Body", (0.045, 0.072, 0.1), (0, -0.036, 0), m["pl_dark"], c, 0.0025, parent=comms))
    proxy(box("Comms_Front", (0.041, 0.006, 0.07), (0, -0.075, 0.004), m["pl_black"], c, 0.0015, parent=comms))
    for i in range(2):
        proxy(box(f"Comms_RJ45_{i}", (0.013, 0.002, 0.011), (-0.009 + i * 0.018, -0.0785, -0.02), m["recess"], c, 0, parent=comms))
    x += 0.04
    c, e = slot(coll, "CAD_FuseTerminals_Row2", (x, fy - 0.0075, Z_ROW2))
    x += terminal_row(c, e, 10, m["pl_dark"], m, fused=True)
    end_stop("Row2_EndStop_R", x + 0.002, Z_ROW2, rails, m)
    return {"comms": comms}


def build_powerflex(root, m):
    """PowerFlex-style drive: white body, dark upper housing in relief, HIM with LCD and keypad,
    side ventilation slots, textured bottom cover. No printed text."""
    coll = get_coll("CAD_Placeholders", root)
    c, pf = slot(coll, "CAD_PowerFlex", (-0.15, PLATE_FRONT, Z_PF))
    w, h, d = 0.23, 0.40, 0.20
    zb = -h / 2
    p = lambda o: proxy(o)
    p(box("PF_Heatsink", (w - 0.012, 0.05, h - 0.01), (0, -0.025, 0), m["pl_black"], c, 0.003, parent=pf))
    p(box("PF_Body", (w, d - 0.04, 0.27), (0, -0.04 - (d - 0.04) / 2, zb + 0.05 + 0.135), m["pl_white"], c, 0.006, parent=pf))
    p(box("PF_Bottom_Cover", (w - 0.004, d - 0.05, 0.05), (0, -0.045 - (d - 0.05) / 2, zb + 0.025), m["pl_textured"], c, 0.004, parent=pf))
    vents = p(box("PF_Bottom_Vents", (0.16, 0.0008, 0.0035), (0, -d + 0.004, zb + 0.016), m["recess"], c, 0, parent=pf))
    array(vents, 4, 0.008, 2)
    top_h = h - 0.32
    p(box("PF_Top_Housing", (w, d - 0.035, top_h), (0, -0.04 - (d - 0.035) / 2, h / 2 - top_h / 2), m["pl_dark"], c, 0.006, parent=pf))
    p(box("PF_Top_Relief", (w - 0.03, 0.008, top_h - 0.02), (0, -d - 0.003, h / 2 - top_h / 2), m["pl_black"], c, 0.003, parent=pf))
    # Raised front cover: kept 4.5 mm proud of the body so no face is coplanar (Cycles renders those black).
    p(box("PF_Front_Panel", (w - 0.03, 0.006, 0.2), (0, -d - 0.0015, zb + 0.06 + 0.11), m["pl_white"], c, 0.003, parent=pf))
    p(box("PF_Seam", (w - 0.01, 0.002, 0.003), (0, -d - 0.0005, zb + 0.32), m["recess"], c, 0, parent=pf))
    # Side ventilation slots (both flanks).
    for s, tag in ((-1, "L"), (1, "R")):
        slots = p(box(f"PF_SideVents_{tag}", (0.0008, 0.09, 0.0035), (s * (w / 2 + 0.0003), -0.11, zb + 0.08), m["recess"], c, 0, parent=pf))
        array(slots, 16, 0.011, 2)
    # HIM: bezel, LCD (emissive, created later), keypad matrix.
    him_z = h / 2 - top_h / 2
    p(box("PF_HIM_Bezel", (0.078, 0.012, 0.11), (0, -d - 0.012, him_z - 0.004), m["pl_black"], c, 0.003, parent=pf))
    p(box("PF_HIM_LCD_Frame", (0.06, 0.002, 0.042), (0, -d - 0.0185, him_z + 0.026), m["recess"], c, 0, parent=pf))
    keys = p(box("PF_HIM_Keys", (0.011, 0.004, 0.0065), (-0.016, -d - 0.0195, him_z - 0.012), m["pl_dark"], c, 0.0012, parent=pf))
    array(keys, 3, 0.016, 0, "ArrayX")
    array(keys, 4, -0.011, 2, "ArrayZ")
    p(box("PF_HIM_NavKey", (0.022, 0.0045, 0.009), (0, -d - 0.0198, him_z - 0.0), m["pl_term"], c, 0.0015, parent=pf))
    return pf


def contactor(c, e, name, m, light=True):
    """Contactor: base with stepped terminal tiers top/bottom, raised crown, screw heads."""
    body = m["pl_light"] if light else m["pl_black"]
    proxy(box(f"{name}_Base", (0.044, 0.07, 0.09), (0, -0.035, 0), body, c, 0.002, parent=e))
    proxy(box(f"{name}_Crown", (0.038, 0.03, 0.042), (0, -0.085, 0.002), body, c, 0.002, parent=e))
    proxy(box(f"{name}_Window", (0.016, 0.001, 0.012), (0, -0.1005, 0.008), m["recess"], c, 0, parent=e))
    for s in (-1, 1):
        proxy(box(f"{name}_Tier_{s}", (0.044, 0.008, 0.016), (0, -0.074, s * 0.036), m["pl_term"], c, 0.0012, parent=e))
        for k in range(3):
            cyl(f"{name}_Screw_{s}_{k}", 0.0028, 0.002, (-0.013 + k * 0.013, -0.079, s * 0.036), m["screw"], c, parent=e, segments=12)


def starter(c, e, name, m):
    """Dark motor starter / aux drive: tall body, stepped terminals, dial and test button."""
    proxy(box(f"{name}_Body", (0.072, 0.085, 0.15), (0, -0.0425, 0), m["pl_black"], c, 0.003, parent=e))
    proxy(box(f"{name}_Front", (0.06, 0.012, 0.075), (0, -0.091, 0.0), m["pl_dark"], c, 0.002, parent=e))
    for s in (-1, 1):
        proxy(box(f"{name}_Tier_{s}", (0.072, 0.012, 0.03), (0, -0.064, s * 0.06), m["pl_dark"], c, 0.0015, parent=e))
        for k in range(3):
            cyl(f"{name}_Screw_{s}_{k}", 0.0032, 0.002, (-0.022 + k * 0.022, -0.0705, s * 0.06), m["screw"], c, parent=e, segments=12)
    dial = cyl(f"{name}_Dial", 0.011, 0.006, (-0.012, -0.1, 0.012), m["pl_term"], c, parent=e)
    proxy(dial)
    proxy(box(f"{name}_DialMark", (0.002, 0.0008, 0.009), (-0.012, -0.1034, 0.016), m["pl_white"], c, 0, parent=e))
    proxy(box(f"{name}_Test", (0.01, 0.004, 0.008), (0.016, -0.099, -0.014), m["pl_red"], c, 0.001, parent=e))


def build_power_section(root, m):
    coll = get_coll("CAD_Placeholders", root)
    fy = PLATE_FRONT
    # Right column: two contactors above the rotary disconnect.
    c, e = slot(coll, "CAD_Contactors", (0.125, fy, 1.285))
    for i in range(2):
        sub = empty(f"Contactor_{i}", c, (i * 0.052, 0, 0), parent=e, size=0.02)
        contactor(c, sub, f"Contactor_{i}", m)
    c, disc = slot(coll, "CAD_Disconnect", (0.15, fy, 1.07))
    proxy(box("Disc_Body", (0.078, 0.08, 0.125), (0, -0.04, 0), m["pl_term"], c, 0.003, parent=disc))
    proxy(box("Disc_Face", (0.06, 0.008, 0.08), (0, -0.084, -0.008), m["pl_light"], c, 0.002, parent=disc))
    for k in range(3):
        cyl(f"Disc_Lug_{k}", 0.006, 0.014, (-0.022 + k * 0.022, -0.065, 0.05), m["copper"], c, parent=disc, segments=14)
    proxy(cyl("Disc_Handle_Base", 0.021, 0.01, (0, -0.093, -0.008), m["pl_black"], c, parent=disc))
    proxy(box("Disc_Handle_Lever", (0.012, 0.016, 0.05), (0, -0.104, 0.006), m["pl_black"], c, 0.003, parent=disc))
    # Extension shaft to the door operator: polished steel rod, clearly separate from the plastics.
    proxy(cyl("Disc_Shaft", 0.0045, 0.15, (0.0, -0.18, -0.008), m["steel"], c, parent=disc, segments=16))
    proxy(cyl("Disc_Shaft_Coupler", 0.009, 0.02, (0.0, -0.11, -0.008), m["steel"], c, parent=disc, segments=16))

    # Bottom-left: two dark motor starters.
    c, e = slot(coll, "CAD_Aux_Drives", (-0.23, fy, Z_BOTTOM))
    for i in range(2):
        sub = empty(f"Starter_{i}", c, (i * 0.095, 0, 0), parent=e, size=0.02)
        starter(c, sub, f"Starter_{i}", m)

    # Bottom-right: three yellow safety modules.
    c, safety = slot(coll, "CAD_Safety_Modules", (0.12, fy, Z_BOTTOM))
    for i in range(3):
        mod = empty(f"Safety_{i}", c, (i * 0.04, 0, 0), parent=safety, size=0.02)
        proxy(box(f"Safety_{i}_Body", (0.0355, 0.115, 0.158), (0, -0.0575, 0), m["pl_yellow"], c, 0.0022, parent=mod))
        for s in (-1, 1):
            proxy(box(f"Safety_{i}_Terminals_{s}", (0.033, 0.006, 0.02), (0, -0.117, s * 0.062), m["pl_dark"], c, 0.001, parent=mod))
            for k in range(3):
                proxy(box(f"Safety_{i}_Screw_{s}_{k}", (0.006, 0.0012, 0.006), (-0.0105 + k * 0.0105, -0.1206, s * 0.062), m["screw"], c, 0, parent=mod))
        grille = proxy(box(f"Safety_{i}_Grille", (0.024, 0.0012, 0.0024), (0.0, -0.1156, -0.035), m["recess"], c, 0, parent=mod))
        array(grille, 5, 0.0065, 2)
        proxy(box(f"Safety_{i}_Window", (0.024, 0.0012, 0.026), (0.0, -0.1156, 0.02), m["pl_black"], c, 0.0004, parent=mod))

    # Earth bar (copper) at the bottom right corner.
    rails = get_coll("DIN_Rails", root)
    box("Earth_Bar", (0.06, 0.01, 0.012), (0.255, fy - 0.025, 0.71), m["copper"], rails, 0.001)
    for k in range(4):
        cyl(f"Earth_Screw_{k}", 0.003, 0.004, (0.234 + k * 0.014, fy - 0.032, 0.71), m["screw"], rails, segments=12)
    return {"safety": safety}


# ── Wiring ─────────────────────────────────────────────────────────────────

def build_wiring(coll, m):
    """Wires from device terminals into the duct fingers, power cables, field cables from the glands."""
    rng = random.Random(7)
    fy = PLATE_FRONT
    y_term = fy - 0.042
    x_lo, x_hi = -DUCT_X + DUCT_W / 2 + 0.02, DUCT_X - DUCT_W / 2 - 0.05
    duct_edge = DUCT_W / 2
    palette = [m["wire_blue"]] * 5 + [m["wire_black"], m["wire_grey"], m["wire_white"], m["wire_red"]]

    def drops(prefix, z_dev, z_duct, count, x0=x_lo, x1=x_hi):
        for i in range(count):
            x = x0 + (x1 - x0) * i / (count - 1) + rng.uniform(-0.002, 0.002)
            ym = y_term - rng.uniform(0.004, 0.012)
            cable(f"{prefix}_{i:02d}", [
                (x, y_term, z_dev), (x + rng.uniform(-0.004, 0.004), ym, (z_dev + z_duct) / 2),
                (x, fy - 0.035, z_duct),
            ], 0.0011, rng.choice(palette), coll)

    half = 0.044
    drops("W_R1_Up", Z_ROW1 + half, Z_DUCTS_H[0] - duct_edge, 22, x_lo, 0.13)
    drops("W_R1_Dn", Z_ROW1 - half, Z_DUCTS_H[1] + duct_edge, 24, x_lo, 0.13)
    drops("W_R2_Up", Z_ROW2 + half, Z_DUCTS_H[1] - duct_edge, 24, x_lo, 0.10)
    drops("W_R2_Dn", Z_ROW2 - half, Z_DUCTS_H[2] + duct_edge, 26, x_lo, 0.10)
    drops("W_Bot_Up", Z_BOTTOM + 0.075, Z_DUCTS_H[3] - duct_edge, 10, -0.26, 0.21)
    drops("W_Bot_Dn", Z_BOTTOM - 0.075, Z_DUCTS_H[4] + duct_edge, 10, -0.26, 0.21)

    # PowerFlex: line and motor cables (thick black) from the bottom cover into the duct.
    for i in range(3):
        x = -0.2 + i * 0.05
        cable(f"PF_Power_{i}", [(x, fy - 0.11, Z_PF - 0.2), (x + 0.004, fy - 0.12, Z_PF - 0.225),
                                (x, fy - 0.06, Z_DUCTS_H[3] + duct_edge)], 0.0045, m["wire_black"], coll)
    # PowerFlex control: blue bundle from the HIM side into the mid vertical duct.
    for i in range(4):
        cable(f"PF_Ctrl_{i}", [(-0.03, fy - 0.12 + i * 0.008, Z_PF + 0.05 + i * 0.01), (0.0, fy - 0.08, Z_PF + 0.03 + i * 0.01),
                               (X_MID_DUCT - duct_edge, fy - 0.04, Z_PF + 0.02 + i * 0.012)], 0.0012, m["wire_blue"], coll)
    # Contactors → mid duct (side entry) and disconnect → contactors (power).
    for i in range(2):
        for k in range(3):
            x = 0.125 + i * 0.052 - 0.013 + k * 0.013
            cable(f"Cont_Top_{i}{k}", [(x, fy - 0.08, 1.285 + 0.036), (x, fy - 0.07, 1.34), (x, fy - 0.04, Z_DUCTS_H[2] - duct_edge)],
                  0.0018, m["wire_black"], coll)
    for k in range(3):
        x = 0.15 - 0.022 + k * 0.022
        cable(f"Disc_Line_{k}", [(x, fy - 0.07, 1.07 + 0.057), (x + 0.01, fy - 0.075, 1.18), (0.125 + k * 0.026 - 0.013, fy - 0.08, 1.285 - 0.036)],
              0.003, m["wire_black"], coll)
    # Field cables from the floor glands into the bottom duct.
    for i, x in enumerate((-0.2, -0.1, 0.0, 0.1)):
        cable(f"Field_Cable_{i}", [(x, 0.02, P + T + 0.018), (x, 0.03, P + T + 0.035), (x + 0.01, fy - 0.04, Z_DUCTS_H[4] - duct_edge)],
              0.0055, m["wire_grey"] if i % 2 else m["wire_black"], coll)
    cable("PE_Earth", [(0.255, fy - 0.035, 0.72), (0.26, fy - 0.06, 0.70), (DUCT_X - 0.02, fy - 0.04, 0.68)], 0.002, m["wire_yg"], coll)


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


def build_emissives(coll, pf, comms, safety):
    green, amber = "#38ff6a", ACCENT_HEX
    off = 0.05

    # PowerFlex HIM LCD: soft cool backlight, powers up during the intro, pulses in the loop.
    lcd_mat, lcd = mat_emission("ATL_LCD_PowerFlex", "#a8d8ff", 0.0, base_hex="#0a1a24")
    him_z = 0.20 - 0.04
    add_obj("PF_LCD", box_mesh("PF_LCD", 0.052, 0.0015, 0.034), coll, (0.0, -0.2 - 0.0195, him_z + 0.026), lcd_mat, pf)
    keys = [(1, 0.0), (30, 0.0), (33, 1.6), (35, 0.4), (38, 2.0), (41, 1.4), (50, 2.2), (INTRO_END, 2.2)]
    for i in range(0, LOOP_LEN + 1, 6):           # One sine period over the loop → seamless.
        keys.append((LOOP_START + i, 2.2 + 0.2 * math.sin(2 * math.pi * i / LOOP_LEN)))
    key_socket(lcd_mat, lcd, keys, "LINEAR")

    # RUN on the HIM: heartbeat 24 on / 6 off, period 30 → 4 periods per loop.
    run_mat, run = led("LED_RUN", green, (0.03, -0.2 - 0.019, him_z - 0.045), pf, coll, 0.0026)
    keys = [(1, 0.0), (48, 0.0), (50, 40.0), (INTRO_END, 40.0)]
    for p in range(0, LOOP_LEN, 30):
        keys += [(LOOP_START + p, 40.0), (LOOP_START + p + 24, off)]
    keys.append((FRAME_END, off))
    key_socket(run_mat, run, keys, "CONSTANT")

    # TX / RX on the comms module: independent traffic patterns.
    for name, x, seed in (("LED_TX", -0.008, 11), ("LED_RX", 0.008, 23)):
        mat, sock = led(name, amber, (x, -0.079, 0.03), comms, coll, 0.0024)
        intro = [(1, 0.0), (52, 0.0), (55, 35.0), (57, off), (63, 35.0), (65, off), (INTRO_END, off)]
        key_socket(mat, sock, intro + pattern_to_keys(blink_pattern(seed), LOOP_START, 35.0, off), "CONSTANT")

    # Safety modules: POWER steady green, CH1 green with a slow periodic check, STATUS amber traffic.
    for i, mod in enumerate(sorted(safety.children, key=lambda o: o.name)):
        y = -0.1162
        mat, sock = led(f"LED_Safety_{i}_PWR", green, (-0.008, y, 0.043), mod, coll, 0.0019)
        key_socket(mat, sock, [(1, 0.0), (46 + i * 2, 0.0), (47 + i * 2, 22.0)], "CONSTANT")
        mat, sock = led(f"LED_Safety_{i}_CH", green, (0.0, y, 0.043), mod, coll, 0.0019)
        keys = [(1, 0.0), (52, 0.0), (53, 22.0)]
        blink_at = (20 + i * 31) % LOOP_LEN               # One short off-blink per loop, staggered.
        keys += [(LOOP_START, 22.0), (LOOP_START + blink_at, off), (LOOP_START + blink_at + 4, 22.0), (FRAME_END, 22.0)]
        key_socket(mat, sock, keys, "CONSTANT")
        mat, sock = led(f"LED_Safety_{i}_STA", amber, (0.008, y, 0.043), mod, coll, 0.0019)
        key_socket(mat, sock, [(1, 0.0), (INTRO_END, off)] + pattern_to_keys(blink_pattern(101 + i), LOOP_START, 26.0, off), "CONSTANT")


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
    obj.visible_camera = False      # Area lights are one-sided: seen from behind they render as black quads.
    con = obj.constraints.new("TRACK_TO")
    con.target = target
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    return obj


def light_link_collection(name, objects, state):
    """Collection used as a light's receiver set (Blender 4.0+ light linking)."""
    coll = bpy.data.collections.get(name)
    if coll:
        bpy.data.collections.remove(coll)
    coll = bpy.data.collections.new(name)
    for obj in objects:
        coll.objects.link(obj)
    for entry in coll.collection_objects:
        entry.light_linking.link_state = state
    return coll


def build_lights_camera(scene, root):
    coll = get_coll("Lights_Camera", root)
    interior = empty("Target_Interior", coll, (0.0, 0.05, P + 0.75))
    rim_target = empty("Target_Rim", coll, (W / 2 - 0.02, D / 2 - 0.02, P + 0.8))
    frame_target = empty("Target_Camera", coll, (-0.12, 0.0, 1.02))

    # Contact-shadow catcher: renders only the shadow, composited over #090e1b. Large, so its
    # far edge sits on the horizon instead of cutting across the frame.
    floor = add_obj("Floor_ShadowCatcher", box_mesh("Floor", 80, 80, 0.001, (0, 0, -0.0005)), coll)
    floor.is_shadow_catcher = True

    cool = (0.86, 0.93, 1.0)
    # Key: more lateral, lower and larger (softer) so the upper-left interior no longer clips.
    studio = [
        area_light("Key_Cool", coll, (-2.3, -1.9, 1.75), interior, 85.0, cool, 2.0),
        area_light("Fill_Min", coll, (2.6, -1.8, 1.1), interior, 18.0, (1.0, 1.0, 1.0), 2.0),
        # Behind the body so it only grazes the rear-right edge and the bevels.
        # Rim: neutral cool white, low power — only separates the silhouette from #090e1b.
        area_light("Rim_Neutral", coll, (0.35, 2.4, 2.0), rim_target, 22.0, (0.92, 0.96, 1.0), 0.1, 1.5),
        # Panel light: forward of the plate and wide, so the top row and side walls keep texture.
        area_light("Interior_Top", coll, (0.0, -0.13, P + H - 0.09), interior, 2.0, cool, 0.6, 0.2),
    ]
    studio[2].data.spread = math.radians(18)   # Collimated rim, straight behind: grazes edges, never the flank.

    # Light linking: studio lights ignore the floor, so they cast no long shadows on the catcher.
    # Only a soft overhead light reaches the floor → a clean contact shadow under the pedestal.
    exclude_floor = light_link_collection("LL_Exclude_Floor", [floor], "EXCLUDE")
    for light in studio:
        light.light_linking.receiver_collection = exclude_floor
    # The rim also skips the pedestal: no hot streaks on the legs and runners.
    pedestal = list(bpy.data.collections["Pedestal"].objects)
    studio[2].light_linking.receiver_collection = light_link_collection("LL_Rim_Exclude", [floor, *pedestal], "EXCLUDE")
    below = empty("Target_Floor", coll, (0.0, 0.0, 0.0))
    contact = area_light("Contact_Overhead", coll, (0.0, -0.05, 3.2), below, 220.0, (1.0, 1.0, 1.0), 2.6)
    contact.light_linking.receiver_collection = light_link_collection("LL_Only_Floor", [floor], "INCLUDE")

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

def import_cad(empty_name: str, filepath: str, hide_proxies: bool = True, polish: bool = True):
    """
    Import a .glb exported from FreeCAD and parent it to a placeholder empty (CAD_*).
    Usage (Python console):  import_cad("CAD_PowerFlex", "/path/powerflex753.glb")
    The model's origin should be its rear-centre (the face mounted on the plate).
    If the import comes in millimetres (anything > 5 m), it is scaled by 0.001.
    Then runs polish_imported_materials() so it matches the procedural materials.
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
        if polish:
            polish_imported_materials(o)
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
    rows = build_rows(root, m)
    pf = build_powerflex(root, m)
    power = build_power_section(root, m)
    wiring = get_coll("Wiring", root)
    build_wiring(wiring, m)
    build_door_crossing(wiring, door, m)
    build_emissives(get_coll("Emissives", root), pf, rows["comms"], power["safety"])
    build_lights_camera(scene, root)
    animate_door(door)

    scene.frame_set(1)
    print(f"[atlas] Panel ready: frames 1–{FRAME_END} @ {FPS} fps "
          f"(intro 1–{INTRO_END}, loop {LOOP_START}–{FRAME_END}).")

    if SAVE_BLEND:
        path = os.path.join(script_dir(), "atlas_panel.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path, relative_remap=True)
        print(f"[atlas] Saved {path}")


if __name__ == "__main__":
    main()
