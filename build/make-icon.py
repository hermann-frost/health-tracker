# Usage (from the project root): python3 build/make-icon.py   (needs Pillow and the Noto Sans CJK / DejaVu fonts)
# Draws the app icon: black background, green "digital rain" glyph columns, glowing "HT" (Health Tracker) in the centre.
import random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

S = 1024
rng = random.Random(42)
GLYPH_FONT = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc', 44, index=0)
LETTERS = 'HT'
LETTER_FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 540)
CHARS = [chr(c) for c in range(0xFF66, 0xFF9E)] + list('0123456789')

def glyph(ch, color):
    """One mirrored glyph on a transparent tile (the film's rain uses mirrored characters)."""
    t = Image.new('RGBA', (52, 56), (0, 0, 0, 0))
    ImageDraw.Draw(t).text((26, 28), ch, font=GLYPH_FONT, fill=color, anchor='mm')
    return t.transpose(Image.FLIP_LEFT_RIGHT)

rain = Image.new('RGBA', (S, S), (0, 0, 0, 0))
col_w, row_h = 52, 54
cols = S // col_w + 1
for c in range(cols):
    for _ in range(rng.choice([1, 2, 2])):
        length = rng.randint(6, 16)
        head = rng.randint(-2, S // row_h + 6)
        for i in range(length):
            row = head - i
            if row < 0 or row * row_h > S:
                continue
            f = i / max(1, length - 1)                     # 0 = head, 1 = end of tail
            if i == 0:
                color = (215, 255, 220, 255)
            else:
                g = int(255 * (1 - f) ** 1.3 + 40)
                color = (0, min(255, g), int(g * 0.28), int(255 * (1 - f * 0.6)))
            rain.alpha_composite(glyph(rng.choice(CHARS), color), (c * col_w - 6, row * row_h))

# soft bloom for the rain
bloom = rain.filter(ImageFilter.GaussianBlur(7))
rain_lit = Image.alpha_composite(bloom, rain)

# dim the rain in the middle so the letters stand out
mask = Image.new('L', (S, S), 0)
md = ImageDraw.Draw(mask)
for r in range(560, 0, -8):
    v = int(255 * (1 - (r / 560) ** 2) * 0.72)
    md.ellipse([S/2 - r, S/2 - r, S/2 + r, S/2 + r], fill=v)
dim = Image.new('RGBA', (S, S), (0, 0, 0, 255))
dim.putalpha(mask)

img = Image.new('RGBA', (S, S), (0, 0, 0, 255))
img.alpha_composite(rain_lit)
img.alpha_composite(dim)

# glowing letters
gl = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(gl).text((S / 2, S / 2 + 10), LETTERS, font=LETTER_FONT, fill=(0, 255, 70, 255), anchor='mm')
for radius, strength in [(42, 0.9), (18, 1.0), (6, 1.0)]:
    glow = gl.filter(ImageFilter.GaussianBlur(radius))
    a = glow.getchannel('A').point(lambda v: int(min(255, v * strength)))
    glow.putalpha(a)
    img.alpha_composite(glow)
# crisp letters with a light inner gradient
core = Image.new('RGBA', (S, S), (0, 0, 0, 0))
grad = Image.new('RGBA', (S, S))
gd = ImageDraw.Draw(grad)
for y in range(S):
    t = y / S
    gd.line([(0, y), (S, y)], fill=(int(120 * (1 - t)), 255, int(140 * (1 - t) + 60), 255))
letter_mask = gl.getchannel('A')
core.paste(grad, (0, 0), letter_mask)
img.alpha_composite(core)

out = img.convert('RGB')
out.save('build/icon-1024.png')
out.resize((512, 512), Image.LANCZOS).save('public/icon-512.png', optimize=True)
out.resize((180, 180), Image.LANCZOS).save('public/apple-touch-icon.png', optimize=True)

# preview: big, home-screen size, and inside an iOS-style rounded mask
prev = Image.new('RGB', (900, 420), (232, 232, 228))
def rounded(im, size):
    im = im.resize((size, size), Image.LANCZOS)
    m = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=int(size * 4 * 0.225), fill=255)
    return im, m.resize((size, size), Image.LANCZOS)
for size, x in [(360, 30), (180, 450), (60, 690)]:
    im, m = rounded(out, size)
    prev.paste(im, (x, (420 - size) // 2), m)
prev.save('build/icon-preview.png')
print('ok')
