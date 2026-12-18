"""Render the modular clips of the Hot Oil panel (one moving part per clip).

Usage: Blender -b blender/hotoil_panel.blend --python blender/render_hotoil_clips.py -- <clip> [frame ...]
  clip: main | hmi | ts1. Extra numbers render only those clip frames (checks).
Output: blender/render/hotoil/<clip>/0001.png … (existing frames are skipped, so a run can resume).

  main  72 f  main door 0 → 102°, LED bar and devices power up (scene frames 4–75). Ends on the frame
              before the existing loop (76–195). TS1 still, lid raised.
  hmi   22 f  HMI lid 0 → 115° with the main door shut. TS1 still.
  ts1   36 f  TS1 door 0 → 78°, main door open and lit. Only the TS1 area is used (see export_hotoil_clips.sh).

In `main` and `hmi` TS1 is shut: the web shows the TS1 overlay only while that door is not closed, so
at rest the door edge always has the right light (it changes with the main door). The existing loop was
rendered with TS1 open; export_hotoil_clips.sh patches its static TS1 area. The .blend is not modified.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
LID_DEG, TS1_DEG = 115.0, 78.0
MAIN_FIRST = 4                  # Scene frame of clip frame 1: door still shut, starts moving at f6.
LENGTHS = {"main": 72, "hmi": 22, "ts1": 36}

args = sys.argv[sys.argv.index("--") + 1:]
clip, only = args[0], [int(a) for a in args[1:]]
scene = bpy.context.scene
lid, ts1 = bpy.data.objects["HMI_Lid"], bpy.data.objects["TS1_Door"]
ts1.animation_data_clear()      # Driven from here; the main door and the LEDs keep their keyframes.


def swing(i, n, hold=1):
    """0 → 1 over the clip: short ease-in, long soft stop (same feel as the main door)."""
    t = min(max((i - hold) / (n - 1 - hold), 0.0), 1.0)
    u = t * t * (3 - 2 * t) * 0.35 + (1 - (1 - t) ** 3) * 0.65
    return u * min(1.0, t / 0.12) ** 0.6


def pose(obj, axis, deg_at, i, n):
    """Key previous/current/next so motion blur sees the real speed."""
    obj.animation_data_clear()
    frame = scene.frame_current
    for k in (-1, 0, 1):
        obj.rotation_euler[axis] = math.radians(deg_at(min(max(i + k, 0), n - 1)))
        obj.keyframe_insert("rotation_euler", index=axis, frame=frame + k)


n = LENGTHS[clip]
out = os.path.join(HERE, "render", "hotoil", clip)
os.makedirs(out, exist_ok=True)
for i in range(n):
    path = os.path.join(out, f"{i + 1:04d}.png")
    if (only and i + 1 not in only) or os.path.exists(path):
        continue
    frame = {"main": MAIN_FIRST + i, "hmi": MAIN_FIRST, "ts1": 76}[clip]
    scene.frame_set(frame)
    lid.rotation_euler.x = math.radians(-LID_DEG)
    ts1.rotation_euler.z = 0.0
    if clip == "hmi":
        pose(lid, 0, lambda j: -LID_DEG * swing(j, n), i, n)
    elif clip == "ts1":
        pose(ts1, 2, lambda j: TS1_DEG * swing(j, n), i, n)
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"[clip] {clip} {i + 1}/{n}", flush=True)
print(f"[clip] {clip} done", flush=True)
