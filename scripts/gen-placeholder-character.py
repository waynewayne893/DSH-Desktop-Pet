#!/usr/bin/env python3
"""Generate the original geometric placeholder character pack (dsh-desktop-pet).

Output (committed to the repo — 100% original geometry, no third-party material):
  characters/placeholder/pack/spritesheet.png   1536x2288, 8x11 grid, cell 192x208
  characters/placeholder/dsh/character.manifest.json

Frame layout follows the Asuka v2 protocol (framesPerRow=[6,8,8,4,5,8,6,6,6,8,8]);
trailing cells of short rows stay fully transparent (they must never be drawn).
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PACK = ROOT / "characters" / "placeholder"
CELL_W, CELL_H = 192, 208
COLS, ROWS = 8, 11
FRAMES_PER_ROW = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8]

BODY = (70, 130, 240, 255)      # blue
BODY_DARK = (40, 90, 180, 255)
ACCENT = (255, 200, 60, 255)    # accent dot / pupil
SHADOW = (0, 0, 0, 40)


def blob(draw, cx, cy, r, color=BODY, squish=1.0):
    """Rounded body with darker base."""
    ry = r * squish
    draw.ellipse([cx - r, cy - ry, cx + r, cy + ry], fill=color)
    draw.ellipse([cx - r, cy + ry - 12, cx + r, cy + ry + 2], fill=BODY_DARK)


def eyes(draw, cx, cy, dx=0, blink=False, r=9):
    if blink:
        draw.line([cx - 22 + dx, cy, cx - 6 + dx, cy], fill=(255, 255, 255, 255), width=4)
        draw.line([cx + 6 + dx, cy, cx + 22 + dx, cy], fill=(255, 255, 255, 255), width=4)
        return
    for ex in (-14, 14):
        draw.ellipse([cx + ex + dx - r, cy - r, cx + ex + dx + r, cy + r], fill=(255, 255, 255, 255))
        draw.ellipse([cx + ex + dx - 4, cy - 4, cx + ex + dx + 4, cy + 4], fill=(20, 30, 60, 255))


def draw_cell(img, row, col):
    d = ImageDraw.Draw(img)
    cx, cy = CELL_W // 2, CELL_H // 2 - 10
    n = FRAMES_PER_ROW[row] if row < len(FRAMES_PER_ROW) else 8
    t = col / max(1, n - 1)  # 0..1 progression within the row

    if row == 0:      # idle: gentle bob
        off = math.sin(t * math.pi * 2) * 6
        blob(d, cx, cy + off, 62)
        eyes(d, cx, cy - 12 + off)
    elif row == 1:    # move right: lean + offset
        off = int(t * 26)
        blob(d, cx - 26 + off, cy, 62)
        eyes(d, cx - 26 + off, cy - 12, dx=8)
        d.line([cx - 60, cy + 66, cx - 30 + off, cy + 66], fill=SHADOW, width=6)
    elif row == 2:    # move left
        off = int(t * 26)
        blob(d, cx + 26 - off, cy, 62)
        eyes(d, cx + 26 - off, cy - 12, dx=-8)
        d.line([cx + 30 - off, cy + 66, cx + 60, cy + 66], fill=SHADOW, width=6)
    elif row == 3:    # wave: arm arc
        blob(d, cx, cy, 62)
        eyes(d, cx, cy - 12)
        a = math.sin(t * math.pi * 2) * 0.9
        ax = cx + 58 + math.cos(-1.2 + a) * 26
        ay = cy - 30 + math.sin(-1.2 + a) * 26
        d.line([cx + 40, cy - 10, ax, ay], fill=BODY, width=14)
        d.ellipse([ax - 12, ay - 12, ax + 12, ay + 12], fill=ACCENT)
    elif row == 4:    # jump: parabolic hop
        h = math.sin(t * math.pi) * 46
        blob(d, cx, cy - h, 62, squish=1.0 - 0.12 * math.sin(t * math.pi))
        eyes(d, cx, cy - h - 12)
        d.ellipse([cx - 20, cy + 44, cx + 20, cy + 58], fill=SHADOW)
    elif row == 5:    # failed: droop + sweat drop
        droop = t * 16
        blob(d, cx, cy + droop, 62, color=(110, 110, 130, 255), squish=1.0 + 0.15 * t)
        d.line([cx - 20, cy - 4 + droop, cx - 4, cy + 6 + droop], fill=(20, 30, 60, 255), width=5)
        d.line([cx + 4, cy + 6 + droop, cx + 20, cy - 4 + droop], fill=(20, 30, 60, 255), width=5)
        d.ellipse([cx + 44, cy - 46, cx + 58, cy - 26], fill=(120, 180, 255, 220))
    elif row == 6:    # waiting: blink + bubble
        blink = col % 3 == 2
        blob(d, cx, cy, 62)
        eyes(d, cx, cy - 12, blink=blink)
        rr = 10 + 4 * math.sin(t * math.pi * 2)
        d.ellipse([cx + 50, cy - 60 - rr / 2, cx + 50 + rr * 2, cy - 60 + rr * 1.5], outline=(255, 255, 255, 200), width=4)
    elif row == 7:    # running: lean + speed lines
        lean = 14
        off = (col % 2) * 6
        blob(d, cx + lean // 2 - off, cy - 4, 62)
        eyes(d, cx + lean // 2 - off, cy - 16, dx=10)
        for i in range(3):
            y = cy - 20 + i * 18
            d.line([cx - 70 - off, y, cx - 34 - off, y], fill=(255, 255, 255, 140), width=5)
    elif row == 8:    # review: check mark pulse
        blob(d, cx, cy, 62)
        eyes(d, cx, cy - 12)
        w = int(6 + 10 * math.sin(t * math.pi))
        d.line([cx - 34, cy + 24, cx - 10, cy + 46], fill=(90, 220, 120, 255), width=w)
        d.line([cx - 10, cy + 46, cx + 40, cy - 6], fill=(90, 220, 120, 255), width=w)
    elif row in (9, 10):  # gaze: 16 pointer directions across two rows
        idx = (row - 9) * 8 + col
        ang = idx * (math.pi / 8)
        blob(d, cx, cy, 62)
        dx = int(math.cos(ang) * 7)
        dy = int(math.sin(ang) * 7)
        for ex in (-14, 14):
            d.ellipse([cx + ex - 9, cy - 12 - 9, cx + ex + 9, cy - 12 + 9], fill=(255, 255, 255, 255))
            d.ellipse([cx + ex + dx - 4, cy - 12 + dy - 4, cx + ex + dx + 4, cy - 12 + dy + 4], fill=(20, 30, 60, 255))
    else:
        blob(d, cx, cy, 62)


def main():
    atlas = Image.new("RGBA", (COLS * CELL_W, ROWS * CELL_H), (0, 0, 0, 0))
    for row in range(ROWS):
        for col in range(FRAMES_PER_ROW[row] if row < len(FRAMES_PER_ROW) else 0):
            cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
            draw_cell(cell, row, col)
            atlas.paste(cell, (col * CELL_W, row * CELL_H))
    (PACK / "pack").mkdir(parents=True, exist_ok=True)
    (PACK / "dsh").mkdir(parents=True, exist_ok=True)
    atlas.save(PACK / "pack" / "spritesheet.png", "PNG")

    manifest = {
        "$schema": "dsh-desktop-pet/character-manifest-v1",
        "id": "placeholder",
        "displayName": "占位角色（原创几何）",
        "version": "1.0.0",
        "packFormat": {"spriteVersionNumber": 2, "spritesheet": "pack/spritesheet.png"},
        "atlas": {
            "cell": {"width": CELL_W, "height": CELL_H},
            "framesPerRow": FRAMES_PER_ROW,
            "neutralCell": [0, 6],
        },
        "states": {
            "fallback": {"row": 0, "loop": True},
            "idle": {"row": 0, "loop": True},
            "moving": {"row": 1, "loop": True, "flipForLeft": True},
            "waving": {"row": 3, "loop": False, "repeat": 3},
            "jumping": {"row": 4, "loop": False, "repeat": 3},
            "error": {"row": 5, "loop": False, "repeat": 3},
            "waiting": {"row": 6, "loop": True},
            "working": {"row": 7, "loop": True},
            "review": {"row": 8, "loop": False, "repeat": 3},
            "gaze": {"rows": [9, 10], "driver": "pointer", "sectorDegrees": 22.5},
        },
        "window": {"scale": 1.0, "anchor": "bottom-center", "opacity": 1.0},
        "interaction": {"drag": True, "click": {"state": "waving"}, "doubleClick": {"state": "jumping"}, "idleTimeoutSeconds": 90},
        "requirements": {"minEngine": "0.1.0"},
    }
    (PACK / "dsh" / "character.manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"placeholder pack written: {PACK}")


if __name__ == "__main__":
    main()
