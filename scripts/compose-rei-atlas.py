#!/usr/bin/env python3
"""Compose a Rei form atlas from the rei-review-center frame tree.

Layout (v2 extended protocol, INDEPENDENTLY derived from the Rei frame tree in
GOAL-REI-01 M1 - NOT copied from Asuka):
  row 0 idle(6) | row 1 running-right(8) | row 2 running-left(8) | row 3 waving(4)
  row 4 jumping(5) | row 5 failed(8) | row 6 waiting(6) | row 7 running(6)
  row 8 review(6) | row 9 gaze angles 000-157.5 (8) | row 10 gaze 180-337.5 (8)
Cell 192x208, 8 columns -> 1536x2288. Unused cells stay fully transparent.

Usage: compose-rei-atlas.py <review-center-dir> <form-dir> <out-png>
"""
import sys
from pathlib import Path

from PIL import Image

REVIEW = Path(sys.argv[1])
FORM = sys.argv[2]
OUT = Path(sys.argv[3])

CELL_W, CELL_H, COLS = 192, 208, 8
FRAMES_PER_ROW = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8]

frames_dir = REVIEW / "media" / "frames" / FORM
dirs_dir = REVIEW / "media" / "directions" / FORM

ROW_SOURCES = [
    ("idle", 6),
    ("running-right", 8),
    ("running-left", 8),
    ("waving", 4),
    ("jumping", 5),
    ("failed", 8),
    ("waiting", 6),
    ("running", 6),
    ("review", 6),
]
GAZE_ROWS = [(9, 0, 157.5), (10, 180, 337.5)]  # (row, angle-start, angle-end)


def load_action_frames(action, expected):
    d = frames_dir / action
    files = sorted(d.glob("*.png"))
    if len(files) != expected:
        raise SystemExit(f"FAIL: {FORM}/{action}: expected {expected} frames, found {len(files)}")
    return [Image.open(f).convert("RGBA") for f in files]


def load_gaze_frames(angle_lo, angle_hi):
    """Return 8 frames whose filename angle falls in [lo, hi] (degrees, inclusive)."""
    picked = []
    for f in sorted(dirs_dir.glob("*.png")):
        try:
            ang = float(f.stem)
        except ValueError:
            continue
        if angle_lo <= ang <= angle_hi:
            picked.append((ang, Image.open(f).convert("RGBA")))
    picked.sort(key=lambda t: t[0])
    if len(picked) != 8:
        raise SystemExit(f"FAIL: {FORM} gaze [{angle_lo},{angle_hi}]: expected 8 frames, found {len(picked)}")
    return [im for _, im in picked]


atlas = Image.new("RGBA", (COLS * CELL_W, len(FRAMES_PER_ROW) * CELL_H), (0, 0, 0, 0))

for row, (action, expected) in enumerate(ROW_SOURCES):
    frames = load_action_frames(action, expected)
    for col, im in enumerate(frames):
        if im.size != (CELL_W, CELL_H):
            raise SystemExit(f"FAIL: {FORM}/{action} frame {col} is {im.size}, expected ({CELL_W},{CELL_H})")
        atlas.paste(im, (col * CELL_W, row * CELL_H))

for row, lo, hi in GAZE_ROWS:
    for col, im in enumerate(load_gaze_frames(lo, hi)):
        atlas.paste(im, (col * CELL_W, row * CELL_H))

OUT.parent.mkdir(parents=True, exist_ok=True)
atlas.save(OUT, "PNG")
transparent = FRAMES_PER_ROW and sum(FRAMES_PER_ROW)
total_cells = COLS * len(FRAMES_PER_ROW)
print(f"OK: {OUT} ({atlas.size[0]}x{atlas.size[1]}, {transparent}/{total_cells} valid frames, {total_cells - transparent} padding cells)")
