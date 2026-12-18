"""Render verification stills of hotoil_panel.blend.
Usage: Blender -b blender/hotoil_panel.blend --python blender/render_hotoil_check.py -- <frame> <camera> <out.png> [samples] [percent]
"""
import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
frame, cam, out = int(args[0]), args[1], args[2]
s = bpy.context.scene
if len(args) > 3:
    s.cycles.samples = int(args[3])
if len(args) > 4:
    s.render.resolution_percentage = int(args[4])
s.camera = bpy.data.objects[cam]
s.frame_set(frame)
s.render.filepath = os.path.abspath(out)
bpy.ops.render.render(write_still=True)
