"""
setup_hotoil_panel.py — Hero panel #2: "Tablero de Control - Hot Oil" (Blender 5.x, Cycles).

Procedural model built from the topographic drawings 0001-TC-E-TOP-001 Rev B (sheets 1–3):
  - Main enclosure 800 × 1500 × 500 mm (Tecnobox GP081505T) on a 50 mm plinth, sloped canopy
    with an engraved plate, door hinged on the left with a PanelView Plus 7 10.4" HMI (lit even
    when closed), emergency stop and quarter-turn locks.
  - TS1 side cabinet (500 × 600 × 225 mm) on the right wall; its door faces +X (sheet 1 shows it
    edge-on from the front) and is hinged on its rear edge, i.e. on the right when facing it.
  - Mounting plate 710 × 1400 mm: ducts 80×80 (vertical), 40×70 (top) and 6 × 40×80; six DIN rows
    (180/200/160/160/160/160 mm) with the devices listed in the drawings.

Studio, background and render settings are imported from setup_atlas_panel.py (Tablero 1), so both
clips share exposure, #090e1b plate, shadow catcher, glare, lens and camera azimuth. Timing matches
too: intro 1–75 (doors open, interior powers up) and a periodic 120-frame loop 76–195.

No customer names anywhere: plates read TABLERO DE CONTROL · HOT OIL and TABLERO ELÉCTRICO TS1.
Textures come from make_hotoil_textures.sh (blender/textures/hotoil_*.png).

Run headless:
    Blender -b --factory-startup --python blender/setup_hotoil_panel.py
Saves blender/hotoil_panel.blend. Units: 1 BU = 1 m.
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector


def _here() -> str:
    if "__file__" in globals() and os.path.isfile(__file__):
        return os.path.dirname(os.path.abspath(__file__))
    for text in bpy.data.texts:
        if text.filepath and text.name.startswith("setup_hotoil_panel"):
            return os.path.dirname(bpy.path.abspath(text.filepath))
    return bpy.path.abspath("//") or os.getcwd()


HERE = _here()
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import setup_atlas_panel as base  # noqa: E402  (Tablero 1: shared helpers, studio and compositor)
from setup_atlas_panel import (  # noqa: E402
    add_obj, anim_fcurves, area_light, array, blink_pattern, box, box_mesh, breaker_row, cable, contactor,
    cyl, empty, get_coll, hook_to, key_socket, light_link_collection, mat_emission, mat_label, mat_metal,
    mat_plastic, mat_simple, new_material, pattern_to_keys, proxy, relay_row, rgba, starter, terminal_row,
)

# ── Configuration ──────────────────────────────────────────────────────────

SAVE_BLEND = True
INTRO_END, LOOP_START, LOOP_LEN, FRAME_END = base.INTRO_END, base.LOOP_START, base.LOOP_LEN, base.FRAME_END

MAIN_DOOR_FRAMES = (6, 72)      # Closed for 0.2 s, then swings open; settles with Tablero 1's door (f72).
TS1_DOOR_FRAMES = (12, 75)      # Same move, 6 frames (0.2 s) later.
MAIN_DOOR_DEG = 102.0          # Main door: wide enough to show the ATLAS label, less dead width.
TS1_DOOR_DEG = 78.0            # TS1 door: just past perpendicular, keeps the silhouette compact.
HMI_LID_DEG = 115.0            # HMI cover lid: raised from frame 1 (static).
LED_BAR_FRAMES = (16, 40)       # Interior light ramps up as the door clears the opening.

# Camera: same lens, azimuth and lift as Tablero 1 (perspective 1:1). Distance keeps a 0.8 m wide
# cabinet the same size on screen; the target re-centres the shorter, wider silhouette.
CAM_LENS, CAM_AZ_DEG, CAM_LIFT = 80.0, 30.0, 0.35
CAM_DIST = 5.4
CAM_TARGET = (-0.03, 0.0, 0.84)
RES_X = 1296                    # 1296×1080 (1080 high like T1, encodes to 1080×900): ~10 % side margin.

# Enclosure (metres), from the drawings.
W, H, D = 0.80, 1.50, 0.50
T = 0.02
PL = 0.05                       # Plinth height (replaces the 520 mm legs).
BODY_TOP = PL + H
DOOR_T = 0.025
DOOR_INNER = DOOR_T / 2

PLATE_W, PLATE_H = 0.71, 1.40
PLATE_Y = D / 2 - T - 0.03
PLATE_FRONT = PLATE_Y - 0.0015
PLATE_TOP = BODY_TOP - 0.05

V_DUCT_W, V_DUCT_D = 0.08, 0.08
V_DUCT_X = PLATE_W / 2 - V_DUCT_W / 2
H_DUCT_W = 0.04
ROW_PITCH = (0.22, 0.24, 0.20, 0.20, 0.20, 0.20)   # Row height + one 40 mm duct (sheet 3).
DUCT_Z = [PLATE_TOP - 0.045 - sum(ROW_PITCH[:i]) for i in range(7)]
ROW_Z = [(DUCT_Z[i] + DUCT_Z[i + 1]) / 2 for i in range(6)]
X_LO, X_HI = -V_DUCT_X + V_DUCT_W / 2 + 0.006, V_DUCT_X - V_DUCT_W / 2 - 0.006

# TS1 side cabinet.
TS_DEPTH, TS_LEN, TS_H = 0.225, 0.50, 0.60
TS_X0, TS_X1 = W / 2, W / 2 + TS_DEPTH
TS_ZC = BODY_TOP - 0.18 - TS_H / 2

# HMI and E-stop on the main door (door-local: x from the hinge, z from the door centre).
HMI_X, HMI_Z = W / 2, H / 2 - 0.267 - 0.15
ESTOP_Z = H / 2 - 0.777

GREEN, AMBER, RED = "#38ff6a", base.ACCENT_HEX, "#ff3b2f"
OFF = 0.05


def tex(name):
    return os.path.join(HERE, "textures", name)


# ── Local helpers ──────────────────────────────────────────────────────────

def decal(name, w, h, coll, location, mat, parent=None, rot_z=0.0):
    """Quad facing local -Y, readable from the front (UV right = +X)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for loop, co in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop.uv = co
    obj = add_obj(name, me, coll, location, mat, parent)
    obj.rotation_euler.z = rot_z
    return obj


def ring(name, radius, thickness, coll, location, mat, parent=None, rot=(0, 0, 0), segments=32):
    """Thin torus (circle curve with bevel) in the local XZ plane."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = thickness
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    sp.points.add(segments - 1)
    for i, pt in enumerate(sp.points):
        a = 2 * math.pi * i / segments
        pt.co = (radius * math.cos(a), 0, radius * math.sin(a), 1)
    sp.use_cyclic_u = True
    obj = add_obj(name, cu, coll, location, mat, parent)
    obj.rotation_euler = rot
    return obj


def led2(name, color_hex, location, parent, coll, radius=0.0025):
    mat, sock = mat_emission(f"ATL_LED_{name}", color_hex, 0.0, base_hex="#101010")
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=radius)
    bm.to_mesh(me)
    bm.free()
    return mat, sock, add_obj(name, me, coll, location, mat, parent)


def key_steady(mat, sock, on_frame, value):
    key_socket(mat, sock, [(1, 0.0), (on_frame - 1, 0.0), (on_frame, value)], "CONSTANT")


def key_blink(mat, sock, seed, on_frame, value):
    intro = [(1, 0.0), (on_frame - 1, 0.0), (on_frame, value), (on_frame + 3, OFF), (INTRO_END, OFF)]
    key_socket(mat, sock, intro + pattern_to_keys(blink_pattern(seed), LOOP_START, value, OFF), "CONSTANT")


def key_flicker(mat, sock, on_frame, value, depth=0.3, period=20):
    """Soft flame-signal shimmer, periodic over the loop."""
    keys = [(1, 0.0), (on_frame - 1, 0.0), (on_frame, value), (INTRO_END, value)]
    for i in range(0, LOOP_LEN + 1, 4):
        keys.append((LOOP_START + i, value * (1 - depth / 2 + depth / 2 * math.sin(2 * math.pi * i / period))))
    key_socket(mat, sock, keys, "LINEAR")


def frame_slot(root_coll, name, frame, loc):
    sub = get_coll(name, root_coll)
    return sub, empty(name, sub, loc, parent=frame)


# ── Materials ──────────────────────────────────────────────────────────────

def mat_screen(name, path, strength):
    """Self-lit LCD: the texture drives the emission; dark glossy glass on top."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba("#020305")
    bsdf.inputs["Roughness"].default_value = 0.12
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path, check_existing=True)
    t.interpolation = "Cubic"
    nt.links.new(t.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def mat_decal_alpha(name, path):
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Roughness"].default_value = 0.4
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path, check_existing=True)
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
    return mat


def mat_corrugated(name, rings):
    """Black corrugated conduit: ring bump along the curve (curve UV u runs 0–1 along the length)."""
    mat, nt, bsdf = new_material(name)
    bsdf.inputs["Base Color"].default_value = rgba("#101113")
    bsdf.inputs["Roughness"].default_value = 0.48
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 2 * math.pi * rings
    sine = nt.nodes.new("ShaderNodeMath")
    sine.operation = "SINE"
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    bump.inputs["Distance"].default_value = 0.0015
    nt.links.new(coord.outputs["UV"], sep.inputs[0])
    nt.links.new(sep.outputs["X"], mul.inputs[0])
    nt.links.new(mul.outputs[0], sine.inputs[0])
    nt.links.new(sine.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def conduit(name, points, radius, coll, parent=None, pitch=0.0075):
    obj = cable(name, points, radius, None, coll, parent)
    rings = max(4, round(obj.data.splines[0].calc_length() / pitch))
    obj.data.materials.append(mat_corrugated(f"ATL_Conduit_{name}", rings))
    return obj


def build_materials():
    m = base.build_materials()
    m.update({
        "ab_red": mat_plastic("ATL_AB_SafetyRed", "#c11d18", 0.3, 0.4),
        "ab_body": mat_plastic("ATL_AB_Housing", "#2b2e33", 0.38, 0.46),
        "ab_front": mat_plastic("ATL_AB_FrontGrey", "#5b5f66", 0.36, 0.44),
        "psu_metal": mat_metal("ATL_PSU_Aluminium", "#b8bdc3", 0.3, 0.42),
        "ups_metal": mat_metal("ATL_UPS_DarkMetal", "#7b8087", 0.32, 0.44),
        "hw_blue": mat_plastic("ATL_Honeywell_Blue", "#1d57c9", 0.28, 0.36),
        "hw_base": mat_plastic("ATL_Honeywell_Subbase", "#3b3e44", 0.4, 0.5),
        "battery": mat_plastic("ATL_Battery_Case", "#2c2e33", 0.45, 0.55),
        "battery_lid": mat_plastic("ATL_Battery_Lid", "#1b1c1f", 0.4, 0.5),
        "filter": mat_simple("ATL_Filter_Mat", "#3a3b3e", roughness=0.95),
        "heater": mat_metal("ATL_Heater_Anodized", "#1c1d20", 0.35, 0.5),
        "chrome": mat_metal("ATL_Chrome", "#d8dbde", 0.08, 0.16),
        "plate_main": mat_label("ATL_Plate_HotOil", tex("hotoil_plate_main.png")),
        "plate_ts1": mat_label("ATL_Plate_TS1", tex("hotoil_plate_ts1.png")),
        "estop_legend": mat_label("ATL_EStop_Legend", tex("hotoil_estop.png")),
        "hazard": mat_decal_alpha("ATL_Hazard_Triangle", tex("hotoil_hazard.png")),
        "hmi": mat_screen("ATL_HMI_Procesos", tex("hotoil_hmi.png"), 1.45),
        "hmi_bezel": mat_plastic("ATL_HMI_Bezel_LightGrey", "#b3b7bb", 0.32, 0.4),
        "hmi_inner": mat_plastic("ATL_HMI_Bezel_DarkGrey", "#3c4046", 0.3, 0.38),
        "sticker": mat_label("ATL_Hazard_Sticker", tex("hotoil_hazard_sticker.png")),
    })
    for t_ in "RST":
        m[f"tag_{t_}"] = mat_label(f"ATL_Tag_{t_}", tex(f"hotoil_tag_{t_}.png"))
    return m


# ── Scene reset ────────────────────────────────────────────────────────────

def reset_scene():
    root = bpy.data.collections.get("ATLAS_HotOil")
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


# ── Enclosure, plinth, canopy ──────────────────────────────────────────────

def build_enclosure(coll, m):
    zc = PL + H / 2
    e = m["epoxy"]
    box("Body_Back", (W, T, H), (0, D / 2 - T / 2, zc), e, coll)
    box("Body_Side_L", (T, D, H), (-W / 2 + T / 2, 0, zc), e, coll)
    box("Body_Side_R", (T, D, H), (W / 2 - T / 2, 0, zc), e, coll)
    box("Body_Bottom", (W, D, T), (0, 0, PL + T / 2), e, coll)
    box("Body_Top", (W, D, T), (0, 0, BODY_TOP - T / 2), e, coll)
    lip, y = 0.035, -D / 2 + 0.004
    box("Body_Lip_L", (lip, 0.008, H), (-W / 2 + lip / 2, y, zc), e, coll)
    box("Body_Lip_R", (lip, 0.008, H), (W / 2 - lip / 2, y, zc), e, coll)
    box("Body_Lip_T", (W, 0.008, lip), (0, y, BODY_TOP - lip / 2), e, coll)
    box("Body_Lip_B", (W, 0.008, lip), (0, y, PL + lip / 2), e, coll)
    box("Plinth", (W - 0.01, D - 0.01, PL), (0, 0, PL / 2), m["pedestal"], coll, 0.002)

    # Sloped canopy (higher at the front, sheet 2), spacers, front fascia with the engraved plate.
    for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
        box(f"Canopy_Spacer_{i}", (0.03, 0.03, 0.03), (sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), BODY_TOP + 0.015), e, coll, 0.001)
    slab = box("Canopy", (W + 0.08, 0.73, 0.025), (0, -0.015, BODY_TOP + 0.062), e, coll, 0.004)
    slab.rotation_euler.x = math.radians(-5.0)
    fy = -0.015 - 0.365
    box("Canopy_Fascia", (W + 0.08, 0.016, 0.115), (0, fy, BODY_TOP + 0.078), e, coll, 0.003)
    box("Canopy_Plate_Backing", (0.62, 0.003, 0.082), (0, fy - 0.0095, BODY_TOP + 0.08), m["pl_black"], coll, 0.001)
    decal("Canopy_Plate_Text", 0.6, 0.0733, coll, (0, fy - 0.0112, BODY_TOP + 0.08), m["plate_main"])
    for i, sx in enumerate((-1, 1)):
        cyl(f"Canopy_Plate_Rivet_{i}", 0.0028, 0.002, (sx * 0.302, fy - 0.0116, BODY_TOP + 0.08), m["screw"], coll)

    # Galvanized mounting plate and floor glands (instrument cable entry area).
    box("Mounting_Plate", (PLATE_W, 0.003, PLATE_H), (0, PLATE_Y, PLATE_TOP - PLATE_H / 2), m["galv"], coll, 0.0008)
    for i, x in enumerate((-0.21, -0.07, 0.07, 0.21)):
        for k, y in enumerate((-0.06, 0.06)):
            g = cyl(f"Gland_{i}_{k}", 0.016, 0.02, (x, y, PL + T + 0.01), m["pl_black"], coll)
            g.rotation_euler.x = math.radians(90)


HMI_BOX = (0.45, 0.30, 0.062)   # Tecnobox HMI cover: width, height, depth (sheet 1: 450 × 300).
SHEET = 0.0025


def rect_gasket(name, w, h, coll, location, mat, parent, radius=0.004, plane="XZ"):
    """Rubber gasket loop: rectangle in the local XZ plane (or YZ for doors facing ±X)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    pts = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    sp.points.add(3)
    for pt, (a, b) in zip(sp.points, pts):
        pt.co = ((a, 0, b, 1) if plane == "XZ" else (0, a, b, 1))
    sp.use_cyclic_u = True
    return add_obj(name, cu, coll, location, mat, parent)


def build_hmi_cover(door, coll, m, yo):
    """Painted sheet-metal box around the HMI (same RAL as the cabinet), 4 corner screws inside the
    recess, PanelView Plus 7 bezel (light grey outer frame, dark grey inner frame, lit screen) and a
    lid hinged on the top edge: rubber gasket inside, black quarter-turn latch, small hazard sticker."""
    bw, bh, bd = HMI_BOX
    t = SHEET
    e = m["epoxy"]
    yf = yo - bd                                         # Front plane of the box.
    for tag, size, loc in (
        ("Top", (bw, bd, t), (HMI_X, yo - bd / 2, HMI_Z + bh / 2 - t / 2)),
        ("Bottom", (bw, bd, t), (HMI_X, yo - bd / 2, HMI_Z - bh / 2 + t / 2)),
        ("Left", (t, bd, bh - 2 * t), (HMI_X - bw / 2 + t / 2, yo - bd / 2, HMI_Z)),
        ("Right", (t, bd, bh - 2 * t), (HMI_X + bw / 2 - t / 2, yo - bd / 2, HMI_Z)),
    ):
        box(f"HMI_Box_{tag}", size, loc, e, coll, 0.0012, parent=door)
    rim = 0.022                                          # Folded front flange around the opening.
    for tag, size, loc in (
        ("T", (bw - 2 * t, t, rim), (HMI_X, yf + t / 2, HMI_Z + bh / 2 - t - rim / 2)),
        ("B", (bw - 2 * t, t, rim), (HMI_X, yf + t / 2, HMI_Z - bh / 2 + t + rim / 2)),
        ("L", (rim, t, bh - 2 * t - 2 * rim), (HMI_X - bw / 2 + t + rim / 2, yf + t / 2, HMI_Z)),
        ("R", (rim, t, bh - 2 * t - 2 * rim), (HMI_X + bw / 2 - t - rim / 2, yf + t / 2, HMI_Z)),
    ):
        box(f"HMI_Box_Flange_{tag}", size, loc, e, coll, 0.0008, parent=door)
    box("HMI_Box_Back", (bw - 2 * t, 0.002, bh - 2 * t), (HMI_X, yo - 0.0015, HMI_Z), e, coll, 0.0006, parent=door)
    for i, sx in enumerate((-1, 1)):
        for k, sz in enumerate((-1, 1)):
            cyl(f"HMI_Box_Screw_{i}{k}", 0.0042, 0.003, (HMI_X + sx * (bw / 2 - 0.03), yo - 0.004, HMI_Z + sz * (bh / 2 - 0.03)),
                m["screw"], coll, parent=door, segments=14)

    # PanelView Plus 7 Standard 10.4": outer bezel 0.31 × 0.245, inner frame, 211 × 158 mm active area.
    yb = yo - 0.0025
    box("HMI_Bezel_Outer", (0.31, 0.013, 0.245), (HMI_X, yb - 0.0065, HMI_Z), m["hmi_bezel"], coll, 0.009, parent=door)
    box("HMI_Bezel_Inner", (0.25, 0.003, 0.19), (HMI_X, yb - 0.0145, HMI_Z + 0.004), m["hmi_inner"], coll, 0.002, parent=door)
    decal("HMI_Screen", 0.211, 0.158, coll, (HMI_X, yb - 0.0162, HMI_Z + 0.004), m["hmi"], door)

    # Lid: origin on the hinge axis (top front edge), geometry hangs below in lid-local -Z.
    lid = empty("HMI_Lid", coll, (HMI_X, yf - 0.002, HMI_Z + bh / 2 + 0.003), parent=door, size=0.03)
    lid.rotation_mode = "XYZ"
    lid.rotation_euler.x = math.radians(-HMI_LID_DEG)   # Negative X swings the free edge forward and up.
    lw, lh, lr = bw + 0.007, bh + 0.005, 0.014
    box("HMI_Lid_Panel", (lw, t, lh), (0, -t / 2, -lh / 2), e, coll, 0.0012, parent=lid)
    for s_, tag in ((-1, "L"), (1, "R")):
        box(f"HMI_Lid_Return_{tag}", (t, lr, lh), (s_ * (lw / 2 - t / 2), lr / 2, -lh / 2), e, coll, 0.0008, parent=lid)
    box("HMI_Lid_Return_B", (lw - 2 * t, lr, t), (0, lr / 2, -lh + t / 2), e, coll, 0.0008, parent=lid)
    rect_gasket("HMI_Lid_Gasket", bw - 0.03, bh - 0.03, coll, (0, 0.0045, -lh / 2), m["rubber"], lid, 0.0042)
    lock = cyl("HMI_Lid_Latch", 0.011, 0.008, (0, -t - 0.004, -lh + 0.032), m["pl_black"], coll, parent=lid, segments=24)
    box("HMI_Lid_Latch_Plate", (0.03, 0.002, 0.02), (0, -t - 0.001, -lh + 0.032), m["pl_black"], coll, 0.002, parent=lid)
    box("HMI_Lid_Latch_Slot", (0.0035, 0.002, 0.012), (0, -t - 0.0085, -lh + 0.032), m["recess"], coll, 0, parent=lid)
    decal("HMI_Lid_Sticker", 0.03, 0.03, coll, (-lw / 2 + 0.03, -t - 0.0004, -0.032), m["sticker"], lid)
    for i, sx in enumerate((-1, 1)):
        knuckle = cyl(f"HMI_Lid_Hinge_{i}", 0.005, 0.034, (sx * (bw / 2 - 0.07), 0.001, 0.0), m["steel"], coll, parent=lid, segments=16)
        knuckle.rotation_euler.z = math.radians(90)
        box(f"HMI_Lid_Hinge_Leaf_{i}", (0.03, 0.002, 0.012), (sx * (bw / 2 - 0.07), -t - 0.001, -0.007), m["steel"], coll, 0.0005, parent=lid)
    return lid



# ── Main door ──────────────────────────────────────────────────────────────

def build_main_door(coll, em, m):
    """Origin on the hinge axis (front-left edge). Outside = local -Y, inside = local +Y."""
    hinge = (-W / 2, -D / 2 - DOOR_T / 2 - 0.002, PL + H / 2)
    door = box("Door", (W, DOOR_T, H), hinge, m["epoxy"], coll, 0.003, offset=(W / 2, 0, 0))
    door.rotation_mode = "XYZ"
    y0, yo = DOOR_INNER, -DOOR_T / 2

    # ── Outside: Tecnobox protective box bolted to the door, PanelView Plus 7 inside its recess.
    build_hmi_cover(door, coll, m, yo)

    decal("EStop_Legend", 0.09, 0.09, coll, (HMI_X, yo - 0.0008, ESTOP_Z), m["estop_legend"], door)
    cyl("EStop_Collar", 0.02, 0.012, (HMI_X, yo - 0.007, ESTOP_Z), m["pl_yellow"], coll, parent=door, segments=28)
    cyl("EStop_Stem", 0.012, 0.014, (HMI_X, yo - 0.019, ESTOP_Z), m["pl_black"], coll, parent=door, segments=24)
    mush = bpy.data.meshes.new("EStop_Mushroom")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=0.02)
    bm.to_mesh(me := mush)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    head = add_obj("EStop_Mushroom", me, coll, (HMI_X, yo - 0.03, ESTOP_Z), m["pl_red"], door)
    head.scale = (1.0, 0.45, 1.0)

    for i, z in enumerate((H / 2 - 0.293, H / 2 - 1.199)):
        cyl(f"Lock_Body_{i}", 0.016, 0.012, (W - 0.035, yo - 0.006, z), m["pl_black"], coll, parent=door, segments=24)
        box(f"Lock_Slot_{i}", (0.004, 0.002, 0.018), (W - 0.035, yo - 0.0125, z), m["recess"], coll, 0, parent=door)
    for i, z in enumerate((H / 2 - 0.2, 0.0, -H / 2 + 0.2)):
        box(f"Hinge_{i}", (0.02, 0.03, 0.08), (-0.004, 0.0, z), m["steel"], coll, 0.002, parent=door)

    # ── Inside: stiffener frame with holes, gasket, ATLAS label.
    fw, fd, ins = 0.035, 0.018, 0.085
    for tag, size, loc, axis in [
        ("L", (fw, fd, H - 2 * ins), (ins, y0 + fd / 2, 0), 2),
        ("R", (fw, fd, H - 2 * ins), (W - ins, y0 + fd / 2, 0), 2),
        ("T", (W - 2 * ins, fd, fw), (W / 2, y0 + fd / 2, H / 2 - ins), 0),
        ("B", (W - 2 * ins, fd, fw), (W / 2, y0 + fd / 2, -H / 2 + ins), 0),
    ]:
        box(f"Door_Frame_{tag}", size, loc, m["epoxy"], coll, 0.0015, parent=door)
        count = int((size[axis] - 0.04) / 0.03)
        start = list(loc)
        start[axis] = loc[axis] - (count - 1) * 0.03 / 2
        start[1] = y0 + fd + 0.0003
        array(box(f"Door_Frame_{tag}_Holes", (0.006, 0.0008, 0.006), tuple(start), m["recess"], coll, 0, parent=door), count, 0.03, axis)

    cu = bpy.data.curves.new("Door_Gasket", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.0075
    cu.bevel_resolution = 3
    sp = cu.splines.new("POLY")
    g, y = 0.028, y0 + 0.004
    corners = [(g, y, -H / 2 + g), (W - g, y, -H / 2 + g), (W - g, y, H / 2 - g), (g, y, H / 2 - g)]
    sp.points.add(3)
    for pt, c in zip(sp.points, corners):
        pt.co = (*c, 1.0)
    sp.use_cyclic_u = True
    add_obj("Door_Gasket", cu, coll, mat=m["rubber"], parent=door)

    lx, lz = 0.2, H / 2 - 0.16
    box("ATLAS_Plate", (0.17, 0.002, 0.066), (lx, y0 + 0.001, lz), m["label_white"], coll, 0.0008, parent=door)
    base.label_quad("ATLAS_Label", 0.155, 0.0515, coll, (lx, y0 + 0.0022, lz), m["label_atlas"], door)
    for i, sx in enumerate((-1, 1)):
        cyl(f"ATLAS_Rivet_{i}", 0.0022, 0.0015, (lx + sx * 0.079, y0 + 0.0025, lz), m["screw"], coll, parent=door)

    # HMI rear housing (sheet-metal can), connector and the corrugated conduit to the hinge side.
    hy = y0 + 0.032
    box("HMI_Rear_Housing", (0.29, 0.058, 0.222), (HMI_X, y0 + 0.029, HMI_Z), m["ups_metal"], coll, 0.003, parent=door)
    box("HMI_Rear_Label", (0.08, 0.0008, 0.05), (HMI_X + 0.06, y0 + 0.0585, HMI_Z + 0.04), m["label_white"], coll, 0, parent=door)
    box("HMI_Power_Plug", (0.03, 0.022, 0.018), (HMI_X - 0.13, y0 + 0.07, HMI_Z - 0.06), m["pl_dark"], coll, 0.002, parent=door)
    box("HMI_Eth_Plug", (0.016, 0.02, 0.014), (HMI_X - 0.1, y0 + 0.068, HMI_Z - 0.09), m["pl_term"], coll, 0.0015, parent=door)
    conduit("Door_Conduit", [
        (HMI_X - 0.13, y0 + 0.07, HMI_Z - 0.07),
        (HMI_X - 0.16, hy + 0.012, HMI_Z - 0.115),
        (0.16, hy, HMI_Z - 0.13),
        (0.06, hy, HMI_Z - 0.13),
    ], 0.009, coll, parent=door)
    for i, x in enumerate((0.22, 0.12)):
        box(f"Door_Conduit_Clip_{i}", (0.012, 0.022, 0.024), (x, hy - 0.004, HMI_Z - 0.13), m["tie"], coll, 0.001, parent=door)

    # E-stop rear: nut, contact blocks, wires to the conduit.
    cyl("EStop_Nut", 0.02, 0.006, (HMI_X, y0 + 0.003, ESTOP_Z), m["pl_black"], coll, parent=door)
    for k, sx in enumerate((-1, 1)):
        box(f"EStop_Contact_{k}", (0.018, 0.03, 0.03), (HMI_X + sx * 0.011, y0 + 0.02, ESTOP_Z), m["pl_red"] if k else m["pl_white"], coll, 0.0015, parent=door)
    # E-stop pair rises straight to the conduit run, tied along the way.
    ex = HMI_X - 0.16
    cable("EStop_Wires", [(HMI_X, y0 + 0.035, ESTOP_Z + 0.014), (HMI_X, y0 + 0.033, ESTOP_Z + 0.05), (ex + 0.03, hy, ESTOP_Z + 0.07),
                          (ex, hy, ESTOP_Z + 0.12), (ex, hy, HMI_Z - 0.2), (ex, hy, HMI_Z - 0.128)], 0.003, m["wire_black"], coll, door)
    for i, zz in enumerate((ESTOP_Z + 0.2, HMI_Z - 0.18)):
        box(f"EStop_Tie_{i}", (0.014, 0.008, 0.004), (ex, hy, zz), m["tie"], coll, 0.0008, parent=door)

    # Ventilation grille with filter mat, lower half.
    gx, gz, gw, gh = W / 2 + 0.03, -0.42, 0.26, 0.26
    box("Vent_Frame", (gw, 0.016, gh), (gx, y0 + 0.008, gz), m["pl_light"], coll, 0.003, parent=door)
    box("Vent_Filter", (gw - 0.03, 0.004, gh - 0.03), (gx, y0 + 0.017, gz), m["filter"], coll, 0.0005, parent=door)
    # Louvres stay unrotated: an Array follows the object's local axes, so a tilted slat would walk
    # through the door sheet. The slant is faked with a thin, deep blade.
    slat = box("Vent_Slat", (gw - 0.03, 0.007, 0.004), (gx, y0 + 0.0205, gz - gh / 2 + 0.03), m["pl_light"], coll, 0.0012, parent=door)
    array(slat, 10, 0.022, 2)
    return door


# ── TS1 side cabinet ───────────────────────────────────────────────────────

def build_ts1(root, em, m):
    coll = get_coll("TS1", root)
    e = m["epoxy"]
    zc = TS_ZC
    xm = (TS_X0 + TS_X1) / 2
    # Front/rear sides are full size; back, top and bottom sit between them. Overlapping walls would
    # leave coplanar faces on the visible front side, which Cycles renders as a black frame.
    inner_len, xin = TS_LEN - 2 * T, (TS_X0 + T + TS_X1) / 2
    box("TS1_Back", (T, inner_len, TS_H - 2 * T), (TS_X0 + T / 2, 0, zc), e, coll)
    box("TS1_Top", (TS_DEPTH - T, inner_len, T), (xin, 0, zc + TS_H / 2 - T / 2), e, coll)
    box("TS1_Bottom", (TS_DEPTH - T, inner_len, T), (xin, 0, zc - TS_H / 2 + T / 2), e, coll)
    box("TS1_Side_F", (TS_DEPTH, T, TS_H), (xm, -TS_LEN / 2 + T / 2, zc), e, coll)
    box("TS1_Side_B", (TS_DEPTH, T, TS_H), (xm, TS_LEN / 2 - T / 2, zc), e, coll)
    for i, y in enumerate((-0.14, 0.0, 0.14)):
        g = cyl(f"TS1_Gland_{i}", 0.014, 0.022, (xm + 0.02, y, zc - TS_H / 2 - 0.011), m["pl_black"], coll)
        g.rotation_euler.x = math.radians(90)

    # Mini mounting plate seen from +X: frame rotated 90° so local -Y (device front) points to +X.
    frame = empty("TS1_Plate_Frame", coll, (TS_X0 + T + 0.006, 0.0, 0.0))
    frame.rotation_euler.z = math.radians(90)
    pw, ph = 0.435, 0.52
    box("TS1_Plate", (pw, 0.003, ph), (0, 0.0015, zc), m["galv"], coll, 0.0008, parent=frame)
    dz = (zc + 0.22, zc + 0.02, zc - 0.2)
    vx = pw / 2 - 0.022
    for s in (-1, 1):
        duct(f"TS1_Duct_V_{'L' if s < 0 else 'R'}", dz[0] - dz[2] + 0.04, True, s * vx, (dz[0] + dz[2]) / 2, 0.04, 0.06, m, coll, frame)
    for i, z in enumerate(dz):
        duct(f"TS1_Duct_H_{i}", 2 * vx - 0.04, False, 0.0, z, 0.04, 0.06, m, coll, frame)
    za, zb = (dz[0] + dz[1]) / 2, (dz[1] + dz[2]) / 2
    x_lo, x_hi = -vx + 0.026, vx - 0.026
    din_rail("TS1_Rail_A", x_lo, x_hi, za, coll, m, frame)
    din_rail("TS1_Rail_B", x_lo, x_hi, zb, coll, m, frame)
    x = x_lo + 0.008
    c, e1 = frame_slot(coll, "TS1_Surge_DST", frame, (x, -0.0075, za))
    x += breaker_row(c, e1, 2, m) + 0.006
    c, e1 = frame_slot(coll, "TS1_Breaker_Q0", frame, (x, -0.0075, za))
    x += breaker_row(c, e1, 4, m) + 0.008
    c, e1 = frame_slot(coll, "TS1_Terminals_1_8", frame, (x, -0.0075, za))
    x += terminal_row(c, e1, 8, m["pl_term"], m) + 0.001
    c, e1 = frame_slot(coll, "TS1_Terminals_GND", frame, (x, -0.0075, za))
    terminal_row(c, e1, 2, m["pl_yg"], m)
    c, e1 = frame_slot(coll, "TS1_Motor_Protectors", frame, (x_lo + 0.03, -0.0075, zb))
    for i in range(2):
        contactor(c, empty(f"TS1_GM_{i}", c, (i * 0.052, 0, 0), parent=e1, size=0.02), f"TS1_GM_{i}", m)
    c, e1 = frame_slot(coll, "TS1_Soft_Starters", frame, (x_lo + 0.175, -0.0075, zb))
    for i in range(2):
        starter(c, empty(f"TS1_AS_{i}", c, (i * 0.08, 0, 0), parent=e1, size=0.02), f"TS1_AS_{i}", m)
    rng = random.Random(41)
    for i in range(10):
        xx = x_lo + 0.01 + i * 0.033
        cable(f"TS1_W_A_{i}", [(xx, -0.042, za - 0.04), (xx + rng.uniform(-0.003, 0.003), -0.045, za - 0.07), (xx, -0.03, dz[1] + 0.02)],
              0.0011, rng.choice([m["wire_blue"], m["wire_black"], m["wire_red"], m["wire_grey"]]), coll, frame)
        cable(f"TS1_W_B_{i}", [(xx, -0.07, zb - 0.07), (xx, -0.06, zb - 0.09), (xx, -0.03, dz[2] + 0.02)],
              0.0016, rng.choice([m["wire_black"], m["wire_grey"]]), coll, frame)

    # Door: hinge on the rear vertical edge, opens to the right (towards +X / back).
    door = box("TS1_Door", (DOOR_T, TS_LEN, TS_H), (TS_X1 + DOOR_T / 2 + 0.002, TS_LEN / 2, zc), e, coll, 0.003,
               offset=(0, -TS_LEN / 2, 0))
    door.rotation_mode = "XYZ"
    xo, xi = DOOR_T / 2, -DOOR_T / 2
    rz = math.radians(90)
    box("TS1_Plate_Backing", (0.003, 0.29, 0.05), (xo + 0.0015, -0.25, 0.235), m["pl_black"], coll, 0.001, parent=door)
    decal("TS1_Plate_Text", 0.28, 0.044, coll, (xo + 0.0032, -0.25, 0.235), m["plate_ts1"], door, rz)
    pilot_mats = []
    for i, (yy, col, t_) in enumerate(((-0.35, RED, "R"), (-0.25, RED, "S"), (-0.15, AMBER, "T"))):
        decal(f"TS1_Tag_{t_}", 0.03, 0.015, coll, (xo + 0.0006, yy, 0.165), m[f"tag_{t_}"], door, rz)
        b = cyl(f"TS1_Pilot_Bezel_{i}", 0.015, 0.006, (xo + 0.003, yy, 0.12), m["chrome"], coll, parent=door, segments=28)
        b.rotation_euler.z = rz
        mat, sock = mat_emission(f"ATL_Pilot_{t_}", col, 7.0, base_hex="#3a0a06" if col == RED else "#3a2a05")
        lens = cyl(f"TS1_Pilot_Lens_{i}", 0.0115, 0.008, (xo + 0.007, yy, 0.12), mat, coll, parent=door, segments=28)
        lens.rotation_euler.z = rz
        pilot_mats.append((mat, sock))
        sel = cyl(f"TS1_Selector_Body_{i}", 0.015, 0.012, (xo + 0.006, yy, 0.02), m["pl_black"], coll, parent=door, segments=28)
        sel.rotation_euler.z = rz
        ring(f"TS1_Selector_Ring_{i}", 0.0145, 0.0012, coll, (xo + 0.0125, yy, 0.02), m["chrome"], door, (0, 0, rz))
        if i < 2:
            knob = box(f"TS1_Selector_Knob_{i}", (0.012, 0.007, 0.022), (xo + 0.016, yy, 0.02), m["pl_black"], coll, 0.002, parent=door)
            knob.rotation_euler = (math.radians(45 if i else -45), 0, rz)
        else:
            pb = cyl(f"TS1_Pushbutton_{i}", 0.011, 0.006, (xo + 0.015, yy, 0.02), m["pl_black"], coll, parent=door, segments=24)
            pb.rotation_euler.z = rz
        # Rear: nut + contact block.
        nut = cyl(f"TS1_Rear_Nut_{i}", 0.017, 0.006, (xi - 0.003, yy, 0.12), m["pl_black"], coll, parent=door)
        nut.rotation_euler.z = rz
        for k, zz in enumerate((0.12, 0.02)):
            box(f"TS1_Rear_Contact_{i}_{k}", (0.03, 0.028, 0.026), (xi - 0.02, yy, zz), m["pl_white"], coll, 0.0015, parent=door)
    decal("TS1_Hazard", 0.09, 0.079, coll, (xo + 0.0006, -0.25, -0.17), m["hazard"], door, rz)
    for i, zz in enumerate((0.2, -0.2)):
        lk = cyl(f"TS1_Lock_{i}", 0.014, 0.01, (xo + 0.005, -0.46, zz), m["pl_black"], coll, parent=door, segments=24)
        lk.rotation_euler.z = rz
        box(f"TS1_Lock_Slot_{i}", (0.002, 0.004, 0.016), (xo + 0.0105, -0.46, zz), m["recess"], coll, 0, parent=door)
    for i, zz in enumerate((0.2, -0.2)):
        box(f"TS1_Hinge_{i}", (0.03, 0.02, 0.06), (0, 0.004, zz), m["steel"], coll, 0.002, parent=door)
    # Inner face: folded return around the edge + perimeter gasket, like the main door.
    fold, fd = 0.012, 0.014
    for tag, size, loc in (
        ("T", (fd, TS_LEN - 2 * fold, 0.003), (xi - fd / 2, -TS_LEN / 2, TS_H / 2 - fold)),
        ("B", (fd, TS_LEN - 2 * fold, 0.003), (xi - fd / 2, -TS_LEN / 2, -TS_H / 2 + fold)),
        ("F", (fd, 0.003, TS_H - 2 * fold), (xi - fd / 2, -TS_LEN + fold, 0)),
        ("R", (fd, 0.003, TS_H - 2 * fold), (xi - fd / 2, -fold, 0)),
    ):
        box(f"TS1_Door_Fold_{tag}", size, loc, e, coll, 0.0008, parent=door)
    rect_gasket("TS1_Door_Gasket", TS_LEN - 0.05, TS_H - 0.05, coll, (xi - 0.004, -TS_LEN / 2, 0), m["rubber"], door, 0.006, plane="YZ")
    # Door harness: trunk under the devices, one drop per contact block, ties at the junctions.
    tx, tz = xi - 0.026, -0.05
    cable("TS1_Door_Trunk", [(tx, -0.04, tz), (tx, -0.15, tz), (tx, -0.26, tz), (tx, -0.355, tz)], 0.006, m["wire_black"], coll, door)
    for i, yy in enumerate((-0.35, -0.25, -0.15)):
        cable(f"TS1_Door_Drop_{i}", [(xi - 0.02, yy, 0.12 - 0.012), (xi - 0.022, yy, 0.05), (xi - 0.024, yy, -0.02), (tx, yy, tz)],
              0.0014, [m["wire_red"], m["wire_black"], m["wire_blue"]][i], coll, door)
        tie = box(f"TS1_Door_Tie_{i}", (0.016, 0.003, 0.016), (tx, yy, tz), m["tie"], coll, 0.0007, parent=door)
        tie.rotation_euler.z = rz
    return {"door": door, "pilots": pilot_mats, "coll": coll}


def build_ts1_crossing(coll, door, m):
    bpy.context.view_layer.update()
    to_w = door.matrix_world
    xi = -DOOR_T / 2
    pts = [
        Vector((TS_X0 + 0.07, TS_LEN / 2 - 0.05, TS_ZC + 0.02)),
        Vector((TS_X0 + 0.14, TS_LEN / 2 - 0.035, TS_ZC - 0.02)),
        to_w @ Vector((xi - 0.05, -0.03, -0.045)),
        to_w @ Vector((xi - 0.026, -0.045, -0.05)),
    ]
    obj = cable("TS1_Door_Crossing", pts, 0.006, m["wire_black"], coll)
    hook_to(obj, door, [2, 3])


# ── Mounting plate hardware ────────────────────────────────────────────────

def duct(name, length, vertical, cx, cz, width, depth, m, coll, frame):
    """Slotted duct in plate-frame coordinates (plate front at local y = 0, front towards -Y)."""
    a, c = (2, 0) if vertical else (0, 2)
    yc = -depth / 2

    def size(along, across, d):
        s = [0.0, d, 0.0]
        s[a], s[c] = along, across
        return tuple(s)

    centre = [cx, yc, cz]
    box(f"{name}_Core", size(length, width - 0.006, depth - 0.004), tuple(centre), m["duct_core"], coll, 0, parent=frame)
    pitch, finger = 0.012, 0.0072
    count = max(1, int((length - 0.004) / pitch))
    for s in (-1, 1):
        loc = list(centre)
        loc[a] = centre[a] - length / 2 + 0.002 + finger / 2
        loc[c] = centre[c] + s * (width / 2 - 0.0013)
        loc[1] = yc + 0.002
        f = box(f"{name}_Fingers_{'A' if s < 0 else 'B'}", size(finger, 0.0026, depth - 0.008), tuple(loc), m["duct"], coll, 0, parent=frame)
        array(f, count, pitch, a)
    cover = list(centre)
    cover[1] = -depth + 0.002
    box(f"{name}_Cover", size(length, width + 0.004, 0.004), tuple(cover), m["duct"], coll, 0.0012, parent=frame)


def din_rail(name, x0, x1, z, coll, m, frame):
    xm, L = (x0 + x1) / 2, x1 - x0
    box(f"{name}_Base", (L, 0.0015, 0.027), (xm, -0.0075, z), m["rail"], coll, 0.0004, parent=frame)
    for s in (-1, 1):
        box(f"{name}_Lip_{s}", (L, 0.0075, 0.0015), (xm, -0.00375, z + s * 0.0135), m["rail"], coll, 0.0004, parent=frame)
        box(f"{name}_Flange_{s}", (L, 0.0015, 0.004), (xm, -0.0075, z + s * 0.0155), m["rail"], coll, 0.0004, parent=frame)
    slots = box(f"{name}_Slots", (0.012, 0.0004, 0.0055), (x0 + 0.012, -0.0084, z), m["recess"], coll, 0, parent=frame)
    array(slots, int((L - 0.02) / 0.025), 0.025)


def end_stop(name, x, z, coll, m, frame):
    box(name, (0.009, 0.042, 0.05), (x, -0.03, z), m["pl_term"], coll, 0.0012, parent=frame)


def rcd(c, e, m):
    """Two-pole residual current device: wide body, toggle, test button, window."""
    p = lambda o: proxy(o)
    p(box(f"{e.name}_Base", (0.0352, 0.055, 0.085), (0.0085, -0.0275, 0), m["pl_white"], c, 0.0012, parent=e))
    p(box(f"{e.name}_Crown", (0.0352, 0.018, 0.045), (0.0085, -0.064, 0), m["pl_white"], c, 0.0012, parent=e))
    p(box(f"{e.name}_Lever", (0.014, 0.011, 0.012), (0.0085, -0.0785, 0.006), m["pl_blue"], c, 0.0008, parent=e))
    p(box(f"{e.name}_Test", (0.006, 0.004, 0.006), (0.0195, -0.0745, -0.015), m["pl_yellow"], c, 0.0006, parent=e))
    p(box(f"{e.name}_Window", (0.008, 0.0008, 0.004), (0.0, -0.0733, -0.015), m["pl_red"], c, 0, parent=e))
    return 0.036


def stepped_terminals(c, e, count, mat, m, levels=2, pitch=0.0052):
    """Multi-level terminal blocks (UKK5 double, 3011054 triple): staggered tiers of screw recesses."""
    parts = [("Body", (pitch - 0.0004, 0.04, 0.07), (0, -0.02, 0), mat, 0.0005)]
    for k in range(levels):
        dz = 0.022 - k * 0.044 / max(1, levels - 1) if levels > 1 else 0
        dy = -0.04 - 0.006 * (levels - 1 - abs(k - (levels - 1) / 2) * 2 / max(1, levels - 1))
        parts.append((f"Tier_{k}", (pitch - 0.0004, 0.012, 0.016), (0, dy, dz), mat, 0.0005))
        parts.append((f"Screw_{k}", (0.0032, 0.0012, 0.005), (0, dy - 0.0065, dz), m["recess"], 0))
    for tag, size, loc, mt, bev in parts:
        array(proxy(box(f"{e.name}_{tag}", size, loc, mt, c, bev, parent=e)), count, pitch)
    return count * pitch


def psu_1606(c, e, em, m):
    """Allen-Bradley 1606-XLS240E: aluminium case, front terminals, DC OK LED, adjust pot."""
    w, h, d = 0.06, 0.124, 0.117
    proxy(box("PSU_Case", (w, d, h), (w / 2, -d / 2, 0), m["psu_metal"], c, 0.002, parent=e))
    proxy(box("PSU_Front", (w - 0.006, 0.003, h - 0.05), (w / 2, -d - 0.0012, 0.0), m["ab_body"], c, 0.0008, parent=e))
    for s in (-1, 1):
        proxy(box(f"PSU_Terminals_{s}", (w - 0.008, 0.012, 0.016), (w / 2, -d + 0.004, s * 0.047), m["pl_black"], c, 0.001, parent=e))
        sc = proxy(box(f"PSU_Screws_{s}", (0.004, 0.001, 0.005), (0.009, -d - 0.0025, s * 0.047), m["recess"], c, 0, parent=e))
        array(sc, 6, 0.0085)
    proxy(box("PSU_Vents", (w - 0.016, 0.001, 0.0025), (w / 2, -d - 0.003, 0.028), m["recess"], c, 0, parent=e))
    cyl("PSU_Pot", 0.003, 0.003, (w / 2 + 0.014, -d - 0.004, -0.012), m["pl_light"], c, parent=e, segments=12)
    proxy(box("PSU_Badge", (0.03, 0.0008, 0.01), (w / 2 - 0.006, -d - 0.003, 0.006), m["label_white"], c, 0, parent=e))
    mat, sock, _ = led2("PSU_DC_OK", GREEN, (w / 2 + 0.014, -d - 0.004, 0.004), e, em, 0.0022)
    key_steady(mat, sock, 30, 30.0)
    return w + 0.004


def ups_module(c, e, em, m):
    """DC-UPS next to the supply: darker case, Status / Diagnosis / Buffer LEDs."""
    w, h, d = 0.065, 0.124, 0.12
    proxy(box("UPS_Case", (w, d, h), (w / 2, -d / 2, 0), m["ups_metal"], c, 0.002, parent=e))
    proxy(box("UPS_Front", (w - 0.008, 0.003, h - 0.05), (w / 2, -d - 0.0012, 0.0), m["ab_body"], c, 0.0008, parent=e))
    for s in (-1, 1):
        proxy(box(f"UPS_Terminals_{s}", (w - 0.01, 0.012, 0.016), (w / 2, -d + 0.004, s * 0.047), m["pl_black"], c, 0.001, parent=e))
        sc = proxy(box(f"UPS_Screws_{s}", (0.004, 0.001, 0.005), (0.01, -d - 0.0025, s * 0.047), m["recess"], c, 0, parent=e))
        array(sc, 6, 0.009)
    for i, (col, f) in enumerate(((GREEN, 33), (GREEN, 35), (AMBER, 37))):
        mat, sock, _ = led2(f"UPS_LED_{i}", col, (0.016, -d - 0.004, 0.016 - i * 0.012), e, em, 0.0019)
        key_steady(mat, sock, f, 26.0 if col == GREEN else 18.0)
    return w + 0.004


def guardlogix(c, e, em, m):
    """Compact GuardLogix 5380 rack: L306ERMS3 (red safety front) + five 5069 modules + end cap."""
    h, d = 0.15, 0.11
    w = 0.09
    proxy(box("CPU_Body", (w, d, h), (w / 2, -d / 2, 0), m["ab_body"], c, 0.002, parent=e))
    proxy(box("CPU_Red_Front", (w - 0.006, 0.004, 0.09), (w / 2, -d - 0.0015, 0.022), m["ab_red"], c, 0.0015, parent=e))
    proxy(box("CPU_Status_Window", (0.03, 0.002, 0.034), (0.022, -d - 0.0045, 0.042), m["pl_black"], c, 0.0006, parent=e))
    proxy(box("CPU_Key", (0.008, 0.004, 0.012), (0.07, -d - 0.005, 0.05), m["chrome"], c, 0.0008, parent=e))
    proxy(box("CPU_SD", (0.016, 0.002, 0.003), (0.07, -d - 0.0045, 0.03), m["recess"], c, 0, parent=e))
    proxy(box("CPU_Lower", (w - 0.006, 0.004, 0.05), (w / 2, -d - 0.0015, -0.048), m["ab_front"], c, 0.0015, parent=e))
    for i in range(3):
        proxy(box(f"CPU_RJ45_{i}", (0.014, 0.003, 0.012), (0.016 + i * 0.02, -d - 0.004, -0.044), m["recess"], c, 0, parent=e))
    proxy(box("CPU_Power_RTB", (0.04, 0.01, 0.014), (w / 2, -d - 0.004, -0.066), m["pl_black"], c, 0.001, parent=e))
    # Status LEDs on the red front: RUN, OK (steady green), NET (green), I/O (green).
    for i, (tag, f) in enumerate((("RUN", 40), ("OK", 38), ("NET", 44), ("IO", 46))):
        mat, sock, _ = led2(f"CPU_{tag}", GREEN, (0.014 + (i % 2) * 0.016, -d - 0.006, 0.05 - (i // 2) * 0.014), e, em, 0.0021)
        key_steady(mat, sock, f, 30.0)
    x = w + 0.002
    modules = (("SERIAL", False), ("IB8S", True), ("OBV8S", True), ("IF8", False), ("OF4", False))
    mw = 0.022
    for i, (tag, safety) in enumerate(modules):
        cx = x + mw / 2
        proxy(box(f"M5069_{tag}_Body", (mw - 0.0006, 0.105, h), (cx, -0.0525, 0), m["ab_body"], c, 0.0012, parent=e))
        proxy(box(f"M5069_{tag}_Top", (mw - 0.002, 0.003, 0.032), (cx, -0.1065, 0.054), m["ab_red"] if safety else m["ab_front"], c, 0.0006, parent=e))
        if tag == "SERIAL":
            for k in range(2):
                proxy(box(f"M5069_{tag}_DB9_{k}", (0.011, 0.008, 0.022), (cx, -0.108, 0.012 - k * 0.038), m["chrome"], c, 0.0015, parent=e))
                proxy(box(f"M5069_{tag}_DB9_In_{k}", (0.007, 0.002, 0.016), (cx, -0.1125, 0.012 - k * 0.038), m["recess"], c, 0, parent=e))
        else:
            proxy(box(f"M5069_{tag}_RTB", (mw - 0.003, 0.014, 0.098), (cx, -0.112, -0.018), m["pl_black"], c, 0.001, parent=e))
            sc = proxy(box(f"M5069_{tag}_RTB_Screws", (0.0045, 0.001, 0.0035), (cx - 0.0045, -0.1195, 0.024), m["recess"], c, 0, parent=e))
            array(sc, 2, 0.009, 0, "ArrayX")
            array(sc, 9, -0.0098, 2, "ArrayZ")
        mat, sock, _ = led2(f"M5069_{tag}_OK", GREEN, (cx - 0.005, -0.109, 0.064), e, em, 0.0016)
        if tag == "SERIAL":
            key_steady(mat, sock, 48, 26.0)
            for k, seed in enumerate((31, 47)):
                mt, sk, _ = led2(f"M5069_SERIAL_{'TX' if k == 0 else 'RX'}", AMBER, (cx + 0.004, -0.109, 0.06 - k * 0.007), e, em, 0.0014)
                key_blink(mt, sk, seed, 52 + k * 2, 30.0)
        else:
            key_steady(mat, sock, 48 + i * 2, 26.0)
        x += mw
    proxy(box("M5069_EndCap", (0.01, 0.1, h - 0.01), (x + 0.005, -0.05, 0), m["ab_front"], c, 0.0012, parent=e))
    return {"cpu_port": (0.016, -d - 0.005, -0.044), "width": x + 0.01}


def stratix(c, e, em, m):
    """Stratix 2000 1783-US5T: compact dark switch, five RJ45 with patch cords and link/act LEDs."""
    w, h, d = 0.034, 0.12, 0.085
    proxy(box("Stratix_Body", (w, d, h), (w / 2, -d / 2, 0), m["ab_body"], c, 0.002, parent=e))
    proxy(box("Stratix_Front", (w - 0.004, 0.003, h - 0.012), (w / 2, -d - 0.001, 0), m["ab_front"], c, 0.001, parent=e))
    proxy(box("Stratix_Power", (0.02, 0.01, 0.012), (w / 2, -d + 0.002, 0.06), m["pl_black"], c, 0.001, parent=e))
    ports = []
    for i in range(5):
        z = 0.038 - i * 0.02
        proxy(box(f"Stratix_RJ45_{i}", (0.015, 0.004, 0.013), (w / 2 + 0.003, -d - 0.003, z), m["recess"], c, 0, parent=e))
        proxy(box(f"Stratix_Plug_{i}", (0.013, 0.012, 0.011), (w / 2 + 0.003, -d - 0.009, z), m["pl_light"], c, 0.0012, parent=e))
        ports.append((w / 2 + 0.003, -d - 0.015, z))
        mt, sk, _ = led2(f"Stratix_LNK_{i}", GREEN, (0.006, -d - 0.003, z + 0.004), e, em, 0.0014)
        if i < 4:
            key_blink(mt, sk, 200 + i * 13, 44 + i, 28.0) if i % 2 else key_steady(mt, sk, 44 + i, 26.0)
        mt, sk, _ = led2(f"Stratix_ACT_{i}", AMBER, (0.006, -d - 0.003, z - 0.004), e, em, 0.0014)
        if i < 4:
            key_blink(mt, sk, 300 + i * 17, 46 + i, 30.0)
    return ports


def honeywell_7800(c, e, em, m):
    """Honeywell 7800 series relay (EC7800 / RM7800): electric-blue body on a Q7800 subbase,
    black keyboard display module with VFD window and POWER / PILOT / FLAME / MAIN LEDs."""
    proxy(box("HW_Subbase", (0.135, 0.03, 0.146), (0, -0.015, 0), m["hw_base"], c, 0.003, parent=e))
    proxy(box("HW_Body", (0.128, 0.075, 0.138), (0, -0.0675, 0), m["hw_blue"], c, 0.006, parent=e))
    proxy(box("HW_Body_Ridge", (0.118, 0.006, 0.02), (0, -0.106, 0.055), m["hw_blue"], c, 0.003, parent=e))
    proxy(box("HW_KDM", (0.07, 0.012, 0.075), (0.015, -0.11, -0.012), m["pl_black"], c, 0.003, parent=e))
    proxy(box("HW_KDM_Keys", (0.01, 0.003, 0.007), (0.0, -0.1175, -0.035), m["pl_dark"], c, 0.0008, parent=e))
    array(bpy.data.objects["HW_KDM_Keys"], 3, 0.015)
    proxy(box("HW_Reset", (0.012, 0.006, 0.012), (-0.042, -0.11, -0.04), m["pl_yellow"], c, 0.002, parent=e))
    proxy(box("HW_Handle_Screw", (0.008, 0.004, 0.008), (0.0, -0.106, 0.064), m["chrome"], c, 0.001, parent=e))
    disp_mat, disp = mat_emission("ATL_Honeywell_VFD", "#6dffc4", 0.0, base_hex="#03140c")
    add_obj("HW_VFD", box_mesh("HW_VFD", 0.05, 0.0015, 0.016), c, (0.015, -0.1165, 0.006), disp_mat, e)
    key_flicker(disp_mat, disp, 42, 2.4, depth=0.12, period=60)
    for i, (tag, col, f) in enumerate((("POWER", GREEN, 36), ("PILOT", GREEN, 46), ("FLAME", GREEN, 50), ("MAIN", GREEN, 56))):
        mat, sock, _ = led2(f"HW_{tag}", col, (-0.048 + i * 0.0, -0.107, 0.035 - i * 0.012), e, em, 0.0024)
        if tag == "FLAME":
            key_flicker(mat, sock, f, 32.0, depth=0.45, period=12)
        else:
            key_steady(mat, sock, f, 30.0)


def din_socket(c, e, m):
    proxy(box("Socket_Body", (0.045, 0.05, 0.085), (0.0225, -0.025, 0), m["pl_white"], c, 0.002, parent=e))
    proxy(cyl("Socket_Face", 0.017, 0.012, (0.0225, -0.056, 0.0), m["pl_light"], c, parent=e, segments=28))
    proxy(cyl("Socket_Recess", 0.0135, 0.004, (0.0225, -0.0605, 0.0), m["recess"], c, parent=e, segments=28))
    return 0.047


def thermostat_etr203(c, e, m):
    """Eldon ETR203 double thermostat: white body, red and blue dials."""
    proxy(box("ETR203_Body", (0.035, 0.045, 0.085), (0.0175, -0.0225, 0), m["pl_white"], c, 0.002, parent=e))
    for k, (mat, z) in enumerate(((m["pl_red"], 0.016), (m["pl_blue"], -0.016))):
        d_ = cyl(f"ETR203_Dial_{k}", 0.009, 0.008, (0.0175, -0.049, z), mat, c, parent=e, segments=20)
        proxy(d_)
        proxy(box(f"ETR203_Mark_{k}", (0.002, 0.001, 0.007), (0.0175, -0.0535, z + 0.003), m["pl_white"], c, 0, parent=e))
    return 0.037


def build_plate(root, em, m):
    coll = get_coll("Plate_Hardware", root)
    frame = empty("Plate_Frame", coll, (0.0, PLATE_FRONT, 0.0))
    dcoll = get_coll("Cable_Ducts", root)
    z_lo, z_hi = DUCT_Z[6] - H_DUCT_W / 2, DUCT_Z[0] + 0.035
    for s, tag in ((-1, "L"), (1, "R")):
        duct(f"Duct_V_{tag}", z_hi - z_lo, True, s * V_DUCT_X, (z_lo + z_hi) / 2, V_DUCT_W, V_DUCT_D, m, dcoll, frame)
    span = 2 * V_DUCT_X - V_DUCT_W
    duct("Duct_H_0", span, False, 0.0, DUCT_Z[0], H_DUCT_W, 0.07, m, dcoll, frame)
    for i in range(1, 7):
        duct(f"Duct_H_{i}", span, False, 0.0, DUCT_Z[i], H_DUCT_W, 0.08, m, dcoll, frame)

    rails = get_coll("DIN_Rails", root)
    for i, z in enumerate(ROW_Z):
        din_rail(f"DIN_Rail_Row{i + 1}", X_LO, X_HI, z, rails, m, frame)
    fy = -0.0075

    def at(name, x, row):
        return frame_slot(coll, name, frame, (x, fy, ROW_Z[row]))

    # Row 1 — 220 VAC entry, distribution X1, 24 VDC supply, DC-UPS, distribution X2.
    z = ROW_Z[0]
    x = X_LO + 0.012
    end_stop("R1_EndStop_L", x - 0.008, z, rails, m, frame)
    c, e = at("CAD_R1_Entry_MCB_2P", x, 0)
    x += breaker_row(c, e, 2, m) + 0.003
    c, e = at("CAD_R1_Entry_RCD", x, 0)
    x += rcd(c, e, m) + 0.012
    c, e = at("CAD_R1_Dist_MCB", x, 0)
    x += breaker_row(c, e, 4, m) + 0.003
    c, e = at("CAD_R1_Terminals_X1", x, 0)
    x += terminal_row(c, e, 10, m["pl_term"], m) + 0.012
    c, e = at("CAD_PSU_1606_XLS240E", x - 0.008, 0)
    x += psu_1606(c, e, em, m)
    c, e = at("CAD_DC_UPS", x - 0.008, 0)
    x += ups_module(c, e, em, m) + 0.004
    c, e = at("CAD_R1_Terminals_X2", x, 0)
    x += terminal_row(c, e, 9, m["pl_term"], m)
    c, e = at("CAD_R1_Terminals_X2_Blue", x, 0)
    x += terminal_row(c, e, 9, m["pl_blue"], m)
    end_stop("R1_EndStop_R", x + 0.004, z, rails, m, frame)

    # Row 2 — Compact GuardLogix 5380 + Stratix 2000.
    c, e = at("CAD_GuardLogix_5380", X_LO + 0.012, 1)
    gl = guardlogix(c, e, em, m)
    sx = X_HI - 0.05
    c, e2 = at("CAD_Stratix_1783_US5T", sx, 1)
    ports = stratix(c, e2, em, m)
    end_stop("R2_EndStop_L", X_LO + 0.004, ROW_Z[1], rails, m, frame)
    wcoll = get_coll("Wiring", root)
    px, py, pz = gl["cpu_port"]
    cpu_port = Vector((X_LO + 0.012 + px, fy + py, ROW_Z[1] + pz))
    sw = [Vector((sx + p[0], fy + p[1], ROW_Z[1] + p[2])) for p in ports]
    # Patch cords leave each port, bend down and enter the duct under the row (run hidden inside it).
    duct_in = DUCT_Z[2] + H_DUCT_W / 2 - 0.004
    cable("Patch_CPU", [cpu_port, cpu_port + Vector((0, -0.022, -0.018)), Vector((cpu_port.x + 0.006, -0.05, duct_in + 0.012)),
                        Vector((cpu_port.x + 0.008, -0.035, duct_in - 0.01))], 0.0028, m["wire_blue"], wcoll, frame)
    for i, p in enumerate(sw[0:1]):
        cable("Patch_Switch_Uplink", [p, p + Vector((0.012, -0.02, -0.012)), Vector((p.x + 0.02, -0.06, duct_in + 0.03)),
                                      Vector((p.x + 0.022, -0.035, duct_in - 0.01))], 0.0028, m["wire_blue"], wcoll, frame)
    for i, p in enumerate(sw[1:4]):
        cable(f"Patch_Switch_{i}", [p, p + Vector((0.012, -0.02, -0.012)), Vector((p.x + 0.022, -0.06, DUCT_Z[2] + 0.04)),
                                     Vector((p.x + 0.025, -0.035, DUCT_Z[2] + 0.015))], 0.0026,
              m["wire_grey"] if i % 2 else m["wire_blue"], wcoll, frame)

    # Row 3 — micro relays, LED fuse terminals, double-level terminals | Honeywell 7800.
    z = ROW_Z[2]
    x = X_LO + 0.01
    end_stop("R3_EndStop_L", x - 0.006, z, rails, m, frame)
    c, e = at("CAD_R3_Relays_5603684", x, 2)
    x += relay_row(c, e, 16, m) + 0.006
    c, e = at("CAD_R3_Fuse_TB4_HESSI", x, 2)
    n_fuse = 8
    terminal_row(c, e, n_fuse, m["pl_dark"], m, fused=True)
    for i in range(n_fuse):     # ST-SILED 24-UK4 indicator heads: steady green, staggered start.
        mat, sock, _ = led2(f"R3_SILED_{i}", GREEN, (i * 0.0062, -0.0695, 0.012), e, em, 0.0017)
        key_steady(mat, sock, 52 + (i % 4), 22.0)
    x += n_fuse * 0.0062 + 0.006
    c, e = at("CAD_R3_UKK5_TG", x, 2)
    x += stepped_terminals(c, e, 10, m["pl_term"], m, levels=2)
    end_stop("R3_EndStop_R", x + 0.004, z, rails, m, frame)
    c, e = frame_slot(coll, "CAD_Honeywell_EC7800", frame, (X_HI - 0.072, -0.0015, z))
    honeywell_7800(c, e, em, m)

    # Row 4 — instrumentation terminals | service socket + earth block.
    z = ROW_Z[3]
    x = X_LO + 0.01
    end_stop("R4_EndStop_L", x - 0.006, z, rails, m, frame)
    c, e = at("CAD_R4_Triple_3011054", x, 3)
    x += stepped_terminals(c, e, 26, m["pl_term"], m, levels=3) + 0.004
    c, e = at("CAD_R4_UK5_3004016", x, 3)
    x += terminal_row(c, e, 10, m["pl_blue"], m) + 0.004
    end_stop("R4_EndStop_M", x, z, rails, m, frame)
    x = X_HI - 0.115
    c, e = at("CAD_R4_DIN_Socket", x, 3)
    x += din_socket(c, e, m) + 0.012
    c, e = at("CAD_R4_Earth_USLKG5", x, 3)
    x += terminal_row(c, e, 8, m["pl_yg"], m)
    end_stop("R4_EndStop_R", x + 0.004, z, rails, m, frame)

    # Row 5 — field terminals X3–X8 | actuator supply.
    z = ROW_Z[4]
    x = X_LO + 0.008
    for g in range(6):
        c, e = at(f"CAD_R5_X{g + 3}", x, 4)
        x += terminal_row(c, e, 4, m["pl_term"], m)
        c, e = at(f"CAD_R5_X{g + 3}_TG", x, 4)
        x += stepped_terminals(c, e, 2, m["pl_dark"], m, levels=2)
        c, e = at(f"CAD_R5_X{g + 3}_PE", x, 4)
        x += terminal_row(c, e, 1, m["pl_yg"], m) + 0.003
        end_stop(f"R5_Sep_{g}", x - 0.0015, z, rails, m, frame)
    x = X_HI - 0.13
    c, e = at("CAD_R5_Actuator_MCB_2P", x, 4)
    x += breaker_row(c, e, 4, m) + 0.006
    c, e = at("CAD_R5_Actuator_Terminals", x, 4)
    terminal_row(c, e, 7, m["pl_term"], m)

    # Row 6 — instrument cable entry: spare terminals + thermostat.
    z = ROW_Z[5]
    x = X_LO + 0.01
    c, e = at("CAD_R6_Spare_Terminals", x, 5)
    x += terminal_row(c, e, 30, m["pl_term"], m)
    c, e = at("CAD_R6_Spare_PE", x, 5)
    terminal_row(c, e, 4, m["pl_yg"], m)
    c, e = at("CAD_Thermostat_ETR203", X_HI - 0.06, 5)
    thermostat_etr203(c, e, m)
    return frame


def build_wiring(root, frame, m):
    coll = get_coll("Wiring", root)
    rng = random.Random(7)
    palette = [m["wire_blue"]] * 5 + [m["wire_black"], m["wire_grey"], m["wire_white"], m["wire_red"]]
    y_term = -0.042

    def drops(prefix, z_dev, z_duct, xs, radius=0.0011, pal=None):
        for i, x in enumerate(xs):
            x += rng.uniform(-0.0015, 0.0015)
            cable(f"{prefix}_{i:02d}", [(x, y_term, z_dev), (x + rng.uniform(-0.003, 0.003), y_term - rng.uniform(0.004, 0.01), (z_dev + z_duct) / 2),
                                         (x, -0.035, z_duct)], radius, rng.choice(pal or palette), coll, frame)

    def span(x0, x1, n):
        return [x0 + (x1 - x0) * i / (n - 1) for i in range(n)]

    up = lambda r: DUCT_Z[r] - H_DUCT_W / 2
    dn = lambda r: DUCT_Z[r + 1] + H_DUCT_W / 2
    drops("W_R1_Up", ROW_Z[0] + 0.044, up(0), span(X_LO + 0.015, X_LO + 0.25, 18))
    drops("W_R1_Dn", ROW_Z[0] - 0.044, dn(0), span(X_LO + 0.015, X_LO + 0.25, 18))
    drops("W_R1X2_Up", ROW_Z[0] + 0.036, up(0), span(0.13, 0.24, 10))
    drops("W_R1X2_Dn", ROW_Z[0] - 0.036, dn(0), span(0.13, 0.24, 10))
    drops("W_PSU", ROW_Z[0] - 0.056, dn(0), span(-0.01, 0.1, 6), 0.0016, [m["wire_red"], m["wire_blue"], m["wire_black"]])
    drops("W_R2_Dn", ROW_Z[1] - 0.074, dn(1), span(X_LO + 0.115, X_LO + 0.205, 14))
    drops("W_R3_Up", ROW_Z[2] + 0.046, up(2), span(X_LO + 0.01, 0.07, 22))
    drops("W_R3_Dn", ROW_Z[2] - 0.046, dn(2), span(X_LO + 0.01, 0.07, 22))
    drops("W_HW", ROW_Z[2] - 0.072, dn(2), span(X_HI - 0.12, X_HI - 0.03, 7), 0.0014)
    drops("W_R4_Up", ROW_Z[3] + 0.04, up(3), span(X_LO + 0.01, X_LO + 0.22, 20))
    drops("W_R4_Dn", ROW_Z[3] - 0.04, dn(3), span(X_LO + 0.01, X_LO + 0.22, 20))
    drops("W_R5_Up", ROW_Z[4] + 0.04, up(4), span(X_LO + 0.01, X_LO + 0.28, 22))
    drops("W_R5_Dn", ROW_Z[4] - 0.04, dn(4), span(X_LO + 0.01, X_LO + 0.28, 22), 0.0013)
    drops("W_R5A_Up", ROW_Z[4] + 0.044, up(4), span(X_HI - 0.12, X_HI - 0.01, 9), 0.0014)
    drops("W_R6_Up", ROW_Z[5] + 0.034, up(5), span(X_LO + 0.01, X_LO + 0.2, 16))

    # Instrument cables from the floor glands up into the bottom duct.
    for i, x in enumerate((-0.21, -0.07, 0.07, 0.21)):
        cable(f"Field_Cable_{i}", [(x, -PLATE_FRONT - 0.06 + 0.0, PL + T + 0.02 - 0.0), (x, -0.12, PL + T + 0.05),
                                   (x + 0.01, -0.04, DUCT_Z[6] - H_DUCT_W / 2)], 0.0055,
              m["wire_grey"] if i % 2 else m["wire_black"], coll, frame)


def build_climate_and_batteries(root, em, m):
    coll = get_coll("Climate_Power", root)
    # Batteries MCE17-12V (181 × 76 × 167 mm) on the floor, bottom corners (sheet 3).
    by = PLATE_FRONT - 0.09 - 0.038
    for i, s in enumerate((-1, 1)):
        bx = s * 0.255
        box(f"Battery_{i}_Case", (0.181, 0.076, 0.155), (bx, by, PL + T + 0.0775), m["battery"], coll, 0.004)
        box(f"Battery_{i}_Lid", (0.183, 0.078, 0.014), (bx, by, PL + T + 0.162), m["battery_lid"], coll, 0.003)
        box(f"Battery_{i}_Label", (0.11, 0.0008, 0.05), (bx, by - 0.0385, PL + T + 0.09), m["label_white"], coll, 0)
        for k, (mat, dx) in enumerate(((m["pl_red"], -0.07), (m["pl_black"], 0.07))):
            cyl(f"Battery_{i}_Post_{k}", 0.007, 0.012, (bx + dx, by, PL + T + 0.175), mat, coll).rotation_euler.x = math.radians(90)
        cable(f"Battery_{i}_Lead", [(bx - 0.07, by, PL + T + 0.18), (bx - 0.07, by + 0.01, PL + T + 0.23),
                                    (s * V_DUCT_X, PLATE_FRONT - 0.05, DUCT_Z[6] + 0.02)], 0.0028, m["wire_red"], coll)
    # Exhaust fan on the lower left wall + anti-condensation heater EHG100 above it.
    wx = -W / 2 + T
    box("Fan_Housing", (0.04, 0.12, 0.12), (wx + 0.02, 0.02, PL + 0.36), m["pl_black"], coll, 0.004)
    rz = (0, 0, math.radians(90))
    disc = cyl("Fan_Blades", 0.05, 0.006, (wx + 0.041, 0.02, PL + 0.36), m["pl_dark"], coll, segments=32)
    disc.rotation_euler = rz
    for k, r in enumerate((0.054, 0.04, 0.026)):
        ring(f"Fan_Guard_{k}", r, 0.0012, coll, (wx + 0.046, 0.02, PL + 0.36), m["chrome"], rot=rz)
    hub = cyl("Fan_Hub", 0.016, 0.01, (wx + 0.046, 0.02, PL + 0.36), m["pl_black"], coll, segments=24)
    hub.rotation_euler = rz
    box("Heater_Body", (0.03, 0.06, 0.15), (wx + 0.015, 0.06, PL + 0.6), m["heater"], coll, 0.003)
    fin = box("Heater_Fin", (0.03, 0.002, 0.15), (wx + 0.03, 0.035, PL + 0.6), m["heater"], coll, 0.0006)
    array(fin, 8, 0.007, 1)
    cable("Heater_Lead", [(wx + 0.02, 0.06, PL + 0.52), (wx + 0.03, 0.08, PL + 0.48), (-V_DUCT_X - 0.03, PLATE_FRONT - 0.06, PL + 0.45)],
          0.0022, m["wire_black"], coll)

    # LED bar under the roof, just behind the top lintel.
    bar_mat, bar = mat_emission("ATL_LED_Bar", "#fff3e0", 0.0, base_hex="#e8e8e8")
    box("LED_Bar_Housing", (0.52, 0.03, 0.014), (0, -D / 2 + 0.07, BODY_TOP - T - 0.007), m["pl_light"], coll, 0.002)
    add_obj("LED_Bar_Diffuser", box_mesh("LED_Bar_Diffuser", 0.5, 0.02, 0.002), coll, (0, -D / 2 + 0.07, BODY_TOP - T - 0.0152), bar_mat)
    f0, f1 = LED_BAR_FRAMES
    key_socket(bar_mat, bar, [(1, 0.0), (f0, 0.0), (f0 + 3, 2.5), (f0 + 5, 0.8), (f1, 9.0)], "BEZIER")
    return bar_mat


def build_door_crossing(coll, door, m):
    """Corrugated conduit (HMI) and earth strap from the body to the door, hooked to the door."""
    bpy.context.view_layer.update()
    to_w = door.matrix_world
    y0 = DOOR_INNER
    z_w = PL + H / 2 + HMI_Z - 0.13
    pts = [
        Vector((-V_DUCT_X, PLATE_FRONT - V_DUCT_D - 0.004, z_w - 0.06)),
        Vector((-V_DUCT_X - 0.012, PLATE_FRONT - V_DUCT_D - 0.07, z_w - 0.03)),
        Vector((-W / 2 + 0.05, -D / 2 + 0.03, z_w)),
        to_w @ Vector((0.03, y0 + 0.06, HMI_Z - 0.13)),
        to_w @ Vector((0.06, y0 + 0.032, HMI_Z - 0.13)),
    ]
    hook_to(conduit("Door_Crossing_Conduit", pts, 0.009, coll), door, [3, 4])
    pts = [
        Vector((-W / 2 + 0.035, -D / 2 + 0.06, PL + T + 0.04)),
        Vector((-W / 2 + 0.045, -D / 2 + 0.02, PL + T + 0.05)),
        to_w @ Vector((0.035, y0 + 0.02, -H / 2 + 0.06)),
        to_w @ Vector((0.075, y0 + 0.006, -H / 2 + 0.06)),
    ]
    hook_to(cable("Door_Earth_Strap", pts, 0.0028, m["wire_yg"], coll), door, [2, 3])


# ── Lights & cameras ───────────────────────────────────────────────────────

def build_lights_camera(scene, root, plinth):
    coll = get_coll("Lights_Camera", root)
    dz = (PL + H / 2) - (base.P + base.H / 2)     # Keep Tablero 1's key/fill/rim relative to the body.
    interior = empty("Target_Interior", coll, (0.0, 0.05, PL + 0.8))
    rim_target = empty("Target_Rim", coll, (W / 2 - 0.02, D / 2 - 0.02, PL + 0.85))
    frame_target = empty("Target_Camera", coll, CAM_TARGET)
    floor = add_obj("Floor_ShadowCatcher", box_mesh("Floor", 80, 80, 0.001, (0, 0, -0.0005)), coll)
    floor.is_shadow_catcher = True

    cool = (0.86, 0.93, 1.0)
    studio = [
        area_light("Key_Cool", coll, (-2.3, -1.9, 1.75 + dz), interior, 85.0, cool, 2.0),
        area_light("Fill_Min", coll, (2.6, -1.8, 1.1 + dz), interior, 18.0, (1.0, 1.0, 1.0), 2.0),
        area_light("Rim_Neutral", coll, (0.35, 2.4, 2.0 + dz), rim_target, 22.0, (0.92, 0.96, 1.0), 0.1, 1.5),
    ]
    studio[2].data.spread = math.radians(18)
    led_aim = empty("Target_LED_Bar", coll, (0.0, PLATE_FRONT, PL + 0.35))
    led_light = area_light("LED_Bar_Light", coll, (0.0, -D / 2 + 0.09, BODY_TOP - T - 0.03), led_aim, 0.0, (1.0, 0.95, 0.88), 0.5, 0.03)
    f0, f1 = LED_BAR_FRAMES
    for f, v in ((1, 0.0), (f0, 0.0), (f0 + 3, 0.8), (f0 + 5, 0.3), (f1, 4.6)):
        led_light.data.energy = v
        led_light.data.keyframe_insert("energy", frame=f)
    exclude_floor = light_link_collection("LL_HO_Exclude_Floor", [floor], "EXCLUDE")
    for light in (*studio, led_light):
        light.light_linking.receiver_collection = exclude_floor
    studio[2].light_linking.receiver_collection = light_link_collection("LL_HO_Rim_Exclude", [floor, plinth], "EXCLUDE")
    contact = area_light("Contact_Overhead", coll, (0.0, -0.05, 3.2), empty("Target_Floor", coll, (0, 0, 0)), 220.0, (1, 1, 1), 2.6)
    contact.light_linking.receiver_collection = light_link_collection("LL_HO_Only_Floor", [floor], "INCLUDE")

    def camera(name, target, az_deg, dist, lift, lens):
        data = bpy.data.cameras.new(name)
        # VERTICAL fit: 36 mm always spans the 1080 px height, as in T1's portrait frame. AUTO would
        # switch to the width on a landscape canvas and silently zoom in.
        data.lens, data.sensor_height, data.sensor_fit = lens, 36.0, "VERTICAL"
        az = math.radians(az_deg)
        t = target.location
        cam = add_obj(name, data, coll, (t.x + math.sin(az) * dist, t.y - math.cos(az) * dist, t.z + lift))
        con = cam.constraints.new("TRACK_TO")
        con.target, con.track_axis, con.up_axis = target, "TRACK_NEGATIVE_Z", "UP_Y"
        return cam

    scene.camera = camera("Camera", frame_target, CAM_AZ_DEG, CAM_DIST, CAM_LIFT, CAM_LENS)
    # Verification close-up of rows 1–3 (not used for the web clip).
    detail_t = empty("Target_Detail", coll, (0.02, PLATE_FRONT - 0.05, (ROW_Z[0] + ROW_Z[2]) / 2))
    camera("Camera_Detail", detail_t, 16.0, 1.75, 0.12, 80.0)


# ── Animation ──────────────────────────────────────────────────────────────

def animate_swing(obj, frames, end_deg):
    """Closed until frames[0], then a smooth mechanical swing that settles at frames[1]."""
    f0, f1 = frames
    obj.rotation_euler.z = 0.0
    obj.keyframe_insert("rotation_euler", index=2, frame=1)
    obj.keyframe_insert("rotation_euler", index=2, frame=f0)
    obj.rotation_euler.z = math.radians(end_deg)
    obj.keyframe_insert("rotation_euler", index=2, frame=f1)
    fc = anim_fcurves(obj).find("rotation_euler", index=2)
    k0, k1, k2 = sorted(fc.keyframe_points, key=lambda k: k.co.x)
    k0.interpolation = "CONSTANT"
    k1.interpolation = "BEZIER"
    for k in (k1, k2):
        k.handle_left_type = k.handle_right_type = "FREE"
    k1.handle_right = (f0 + 0.12 * (f1 - f0), 0.0)                       # Short unlatch ease-in.
    k2.handle_left = (f1 - 0.62 * (f1 - f0), math.radians(end_deg))      # Long soft stop, like T1's quart ease-out.
    fc.extrapolation = "CONSTANT"


# ── Main ───────────────────────────────────────────────────────────────────

def main():
    scene = bpy.context.scene
    reset_scene()
    base.setup_units_and_render(scene)
    scene.render.resolution_x = RES_X
    scene.render.filepath = "//render/hotoil/frames/"
    base.setup_world(scene)
    base.setup_compositor(scene)

    m = build_materials()
    root = get_coll("ATLAS_HotOil", scene.collection)
    em = get_coll("Emissives", root)
    build_enclosure(get_coll("Enclosure", root), m)
    door = build_main_door(get_coll("Door", root), em, m)
    ts1 = build_ts1(root, em, m)
    frame = build_plate(root, em, m)
    build_wiring(root, frame, m)
    build_climate_and_batteries(root, em, m)
    wiring = get_coll("Wiring", root)
    build_door_crossing(wiring, door, m)
    build_ts1_crossing(ts1["coll"], ts1["door"], m)
    build_lights_camera(scene, root, bpy.data.objects["Plinth"])
    animate_swing(door, MAIN_DOOR_FRAMES, -MAIN_DOOR_DEG)
    animate_swing(ts1["door"], TS1_DOOR_FRAMES, TS1_DOOR_DEG)

    scene.frame_set(1)
    print(f"[atlas] Hot Oil panel ready: frames 1–{FRAME_END} (intro 1–{INTRO_END}, loop {LOOP_START}–{FRAME_END}).")
    if SAVE_BLEND:
        path = os.path.join(HERE, "hotoil_panel.blend")
        bpy.ops.wm.save_as_mainfile(filepath=path, relative_remap=True)
        print(f"[atlas] Saved {path}")


if __name__ == "__main__":
    main()
