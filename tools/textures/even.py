# Evens out a texture photo for the game: its average becomes a plain mid
# grey, so the colour set in the game (or in Blender) decides the colour and
# the photo only adds its light and dark detail. The game multiplies the two
# (and doubles the material colour to make up for the grey).
#
# Run (needs Python 3 with Pillow and numpy, not part of the game):
#   python3 tools/textures/even.py <photo.jpg> <out.jpg> <size px> [contrast] [grey|colour]
#
# contrast > 1 deepens the detail, < 1 softens it. "grey" drops the photo's
# own colour; "colour" keeps a little of its colour variation (grass that's
# greener in places), with the average still neutral.

import sys

import numpy as np
from PIL import Image


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def main():
    src, dst, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
    contrast = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    mode = sys.argv[5] if len(sys.argv) > 5 else 'grey'
    img = Image.open(src).convert('RGB').resize((size, size), Image.LANCZOS)
    lin = to_linear(np.asarray(img, dtype=np.float64) / 255)
    # Each channel relative to its own average: 1 is average.
    rel = lin / lin.reshape(-1, 3).mean(axis=0)
    lum = rel @ np.array([0.2126, 0.7152, 0.0722])
    if mode == 'grey':
        rel = np.repeat(lum[..., None], 3, axis=2)
    else:
        # Keep a third of the colour variation around the brightness.
        rel = lum[..., None] + (rel - lum[..., None]) * 0.35
    rel = np.power(np.clip(rel, 1e-4, None), contrast)
    rel = rel / rel.reshape(-1, 3).mean(axis=0)
    out = np.clip(rel * 0.5, 0, 1)
    Image.fromarray((to_srgb(out) * 255 + 0.5).astype(np.uint8)).save(dst, quality=78, optimize=True, progressive=True)


if __name__ == '__main__':
    main()
