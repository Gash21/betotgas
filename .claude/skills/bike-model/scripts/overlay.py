"""Lay the outline of a real bike over our model at the same scale.

Side view:  overlay.py drawing.jpg matic side out.png --front-axle 790 --rear-axle 1243 --ground 810 --wheelbase 1.325
Front view: overlay.py drawing.jpg matic front out.png --center 440 --metres-per-pixel 0.00292 --ground 810
Pixels are read from the drawing. The front of the bike must point left in a side view.
"""
import argparse
import json
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

MODELS = Path(__file__).resolve().parents[4] / "models"
PIXELS_PER_METRE = 640
TOP = 1.3
BOTTOM = -0.03
GRID_METRES = 0.1


def model_bounds(name):
    glb = (MODELS / "out" / f"{name}.glb").read_bytes()
    scene = json.loads(glb[20 : 20 + struct.unpack_from("<I", glb, 12)[0]])
    lows, highs = [], []

    def visit(index, offset):
        node = scene["nodes"][index]
        offset = np.add(offset, node.get("translation", [0, 0, 0]))
        if "mesh" in node:
            for part in scene["meshes"][node["mesh"]]["primitives"]:
                box = scene["accessors"][part["attributes"]["POSITION"]]
                lows.append(np.add(box["min"], offset))
                highs.append(np.add(box["max"], offset))
        for child in node.get("children", []):
            visit(child, offset)

    for root in scene["scenes"][0]["nodes"]:
        visit(root, [0, 0, 0])
    return np.min(lows, axis=0), np.max(highs, axis=0)


def crop(image, origin_x, ground_y, pixels_per_metre, left, right):
    box = (
        origin_x + left * pixels_per_metre,
        ground_y - TOP * pixels_per_metre,
        origin_x + right * pixels_per_metre,
        ground_y - BOTTOM * pixels_per_metre,
    )
    size = (round((right - left) * PIXELS_PER_METRE), round((TOP - BOTTOM) * PIXELS_PER_METRE))
    return image.crop([round(edge) for edge in box]).resize(size, Image.LANCZOS)


def render_model(name, view, left, right):
    with tempfile.TemporaryDirectory() as folder:
        picture = Path(folder) / "view.png"
        sculta = MODELS / "node_modules/sculta-3d/bin/sculta.mjs"
        sculta_view = {"side": "right", "front": "front"}[view]
        subprocess.run(
            ["node", sculta, "eval", "--scene", "--render", picture, "--view", sculta_view, "--size", "1400",
             MODELS / "src" / f"{name}.sculta"],
            check=True, capture_output=True,
        )
        image = Image.open(picture).convert("RGB")
    pixels = np.asarray(image).astype(int)
    is_bike = (pixels.max(2) < 150) | (pixels.max(2) - pixels.min(2) > 40)
    is_bike[:70, :120] = False
    rows, columns = np.where(is_bike)
    low, high = model_bounds(name)
    # glTF faces +Z, so the front of the bike is the left edge of the side view.
    first, last = (-high[2], -low[2]) if view == "side" else (low[0], high[0])
    scale = (columns.max() - columns.min()) / (last - first)
    return crop(image, columns.min() - first * scale, rows.max() + low[1] * scale, scale, left, right)


def with_grid(image, left):
    image = image.convert("RGB")
    draw = ImageDraw.Draw(image)
    for step in range(round(left / GRID_METRES), round((left + image.width / PIXELS_PER_METRE) / GRID_METRES) + 1):
        x = (step * GRID_METRES - left) * PIXELS_PER_METRE
        draw.line([(x, 0), (x, image.height)], fill=(255, 190, 190))
        draw.text((x + 2, 2), f"{step * GRID_METRES:.1f}", fill=(200, 0, 0))
    for step in range(round(TOP / GRID_METRES) + 1):
        y = (TOP - step * GRID_METRES) * PIXELS_PER_METRE
        draw.line([(0, y), (image.width, y)], fill=(190, 190, 255))
        draw.text((2, y - 11), f"{step * GRID_METRES:.1f}", fill=(0, 0, 200))
    return image


parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("drawing")
parser.add_argument("model")
parser.add_argument("view", choices=["side", "front"])
parser.add_argument("out")
parser.add_argument("--ground", type=float, required=True)
parser.add_argument("--front-axle", type=float)
parser.add_argument("--rear-axle", type=float)
parser.add_argument("--wheelbase", type=float)
parser.add_argument("--center", type=float)
parser.add_argument("--metres-per-pixel", type=float)
options = parser.parse_args()

if options.view == "side":
    left, right = -1.0, 1.15
    metres_per_pixel = options.wheelbase / (options.rear_axle - options.front_axle)
    origin = (options.front_axle + options.rear_axle) / 2
else:
    left, right = -0.46, 0.46
    metres_per_pixel, origin = options.metres_per_pixel, options.center

drawing = crop(Image.open(options.drawing).convert("L"), origin, options.ground, 1 / metres_per_pixel, left, right)
model = render_model(options.model, options.view, left, right)
overlay = np.asarray(model) * 0.55 + 255 * 0.45
overlay[np.asarray(drawing) < 150] = (0, 70, 255)

panels = [with_grid(drawing, left), model, Image.fromarray(overlay.astype("uint8"))]
sheet = Image.new("RGB", (model.width, sum(panel.height for panel in panels)), "white")
for index, panel in enumerate(panels):
    sheet.paste(panel, (0, index * model.height))
sheet.save(options.out)
