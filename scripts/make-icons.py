"""Draws the InviteSweep icon (a list with a sweep mark) at every size Chrome needs.

Run: python3 scripts/make-icons.py  (needs Pillow). Output: public/icon/<size>.png
"""
from pathlib import Path

from PIL import Image, ImageDraw

TEAL = (15, 118, 110, 255)
WHITE = (255, 255, 255, 255)
SOFT = (255, 255, 255, 140)
S = 512  # draw large, then downscale for clean edges

img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle((16, 16, S - 16, S - 16), radius=110, fill=TEAL)

# Three list rows; the lower two fade as if swept away.
rows = [(150, WHITE), (250, SOFT), (350, (255, 255, 255, 80))]
for y, colour in rows:
    d.ellipse((112, y - 26, 164, y + 26), fill=colour)
    d.rounded_rectangle((196, y - 22, 400, y + 22), radius=22, fill=colour)

out = Path(__file__).resolve().parent.parent / "public" / "icon"
out.mkdir(parents=True, exist_ok=True)
for size in (16, 32, 48, 128):
    img.resize((size, size), Image.LANCZOS).save(out / f"{size}.png")
print(f"wrote icons to {out}")
