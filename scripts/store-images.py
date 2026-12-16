"""Builds Chrome Web Store images from the synthetic e2e screenshots.

Run after `npm run build && SCREENSHOTS=1 npm run test:e2e`.
Writes docs/store/screenshot-*.png (1280x800) and promo-small.png (440x280).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "images"
OUT = ROOT / "docs" / "store"
FONTS = Path("/usr/share/fonts/truetype/noto")
TEAL = (15, 118, 110)
INK = (17, 24, 39)
MUTED = (75, 85, 99)
BG = (240, 247, 246)


def font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / ("NotoSans-Bold.ttf" if bold else "NotoSans-Regular.ttf")), size)


def wrap(draw: ImageDraw.ImageDraw, text: str, f: ImageFont.FreeTypeFont, width: int) -> list[str]:
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=f) <= width:
            line = trial
        else:
            lines.append(line)
            line = word
    return lines + [line]


SHOTS = [
    ("filter", "Find the invitations you want",
     "Search by name and filter headlines by keywords such as HR, Recruiter, CEO or Co-Founder."),
    ("preview", "See every name before anything happens",
     "Accept, ignore or withdraw only the people you picked, with an optional dry run first."),
    ("finished", "One at a time, at a human pace",
     "Random gaps, regular breaks and daily limits. It stops if LinkedIn asks it to slow down."),
]

OUT.mkdir(parents=True, exist_ok=True)
for i, (name, title, body) in enumerate(SHOTS, 1):
    canvas = Image.new("RGB", (1280, 800), BG)
    draw = ImageDraw.Draw(canvas)
    panel = Image.open(SRC / f"{name}.png").convert("RGB")
    panel = panel.resize((int(panel.width * 720 / panel.height), 720), Image.LANCZOS)
    x = 1280 - panel.width - 110
    shadow = Image.new("RGB", (panel.width + 2, panel.height + 2), (205, 215, 213))
    canvas.paste(shadow, (x - 1, 39))
    canvas.paste(panel, (x, 40))
    draw.text((100, 250), "InviteSweep", font=font(True, 28), fill=TEAL)
    y = 300
    for line in wrap(draw, title, font(True, 46), 560):
        draw.text((100, y), line, font=font(True, 46), fill=INK)
        y += 60
    y += 20
    for line in wrap(draw, body, font(False, 26), 540):
        draw.text((100, y), line, font=font(False, 26), fill=MUTED)
        y += 38
    canvas.save(OUT / f"screenshot-{i}.png")

tile = Image.new("RGB", (440, 280), TEAL)
draw = ImageDraw.Draw(tile)
icon = Image.open(ROOT / "public" / "icon" / "128.png").convert("RGBA").resize((88, 88), Image.LANCZOS)
tile.paste(icon, (40, 56), icon)
draw.text((144, 66), "InviteSweep", font=font(True, 38), fill="white")
draw.text((146, 116), "for your LinkedIn invitations", font=font(False, 18), fill=(204, 251, 241))
for j, line in enumerate(["Search, filter, then accept, ignore", "or withdraw at a human pace."]):
    draw.text((40, 180 + j * 28), line, font=font(False, 20), fill="white")
tile.save(OUT / "promo-small.png")
print("wrote", sorted(p.name for p in OUT.iterdir()))
