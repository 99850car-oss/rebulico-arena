# Generates the Android launcher icons and splash screens (original artwork) into resources/android/.
# Usage: python3 tools/make-icons.py
import math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'resources', 'android')
INK, TEAL, TEAL2, SUN, CORAL, PAPER = (29, 20, 36), (42, 122, 140), (12, 42, 56), (255, 210, 63), (255, 107, 90), (255, 248, 232)
FONT = os.path.join(os.path.dirname(__file__), '..', 'resources', 'fonts', 'ArchivoBlack-Regular.ttf')

def burst(d, cx, cy, r, points=12, inner=0.62, fill=SUN, outline=INK, w=6):
    pts = []
    for k in range(points * 2):
        a = math.pi * k / points - math.pi / 2
        rr = r if k % 2 == 0 else r * inner
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, fill=fill, outline=outline, width=w)

def shell(d, cx, cy, s, w):
    # cartoon cannon shell pointing up-right
    body = [(-0.28, 0.45), (0.28, 0.45), (0.3, -0.05), (0.18, -0.35), (0, -0.5), (-0.18, -0.35), (-0.3, -0.05)]
    ang = math.radians(35)
    rot = lambda x, y: (cx + (x * math.cos(ang) - y * math.sin(ang)) * s, cy + (x * math.sin(ang) + y * math.cos(ang)) * s)
    d.polygon([rot(x, y) for x, y in body], fill=CORAL, outline=INK, width=w)
    band = [(-0.29, 0.12), (0.29, 0.12), (0.29, 0.25), (-0.29, 0.25)]
    d.polygon([rot(x, y) for x, y in band], fill=PAPER, outline=INK, width=max(2, w // 2))

def art(size, background=True):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    s = size
    if background:
        for i in range(s // 2, 0, -1):
            t = i / (s / 2)
            c = tuple(int(TEAL[j] * (1 - t) + TEAL2[j] * t) for j in range(3))
            d.ellipse([s / 2 - i * 1.45, s / 2 - i * 1.45, s / 2 + i * 1.45, s / 2 + i * 1.45], fill=c)
    k = 1 if background else 0.66
    burst(d, s / 2, s / 2, s * 0.42 * k, w=max(3, s // 40))
    shell(d, s / 2, s / 2 + s * 0.02 * k, s * 0.62 * k, max(3, s // 45))
    return img

def rounded(img, radius):
    m = Image.new('L', img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], radius, fill=255)
    out = img.copy(); out.putalpha(m); return out

def circle(img):
    m = Image.new('L', img.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, img.size[0] - 1, img.size[1] - 1], fill=255)
    out = img.copy(); out.putalpha(m); return out

def splash(w, h):
    img = Image.new('RGB', (w, h), TEAL2)
    d = ImageDraw.Draw(img)
    cx, cy = w / 2, h / 2
    for k in range(16):
        a0, a1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 0.5) / 16
        R = max(w, h)
        d.polygon([(cx, cy), (cx + math.cos(a0) * R, cy + math.sin(a0) * R), (cx + math.cos(a1) * R, cy + math.sin(a1) * R)], fill=(20, 70, 86))
    m = min(w, h)
    icon = art(int(m * 0.42), background=False)
    img.paste(icon, (int(cx - icon.size[0] / 2), int(cy - icon.size[1] * 0.75)), icon)
    font = ImageFont.truetype(FONT, int(m * 0.11))
    text = 'REBULIÇO ARENA'
    tw = d.textlength(text, font=font)
    for dx, dy in [(-4, 0), (4, 0), (0, -4), (0, 6)]:
        d.text((cx - tw / 2 + dx * m / 500, cy + m * 0.16 + dy * m / 500), text, font=font, fill=INK)
    d.text((cx - tw / 2, cy + m * 0.16), text, font=font, fill=SUN)
    return img

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for name, f in DENS.items():
    folder = os.path.join(ROOT, f'mipmap-{name}'); os.makedirs(folder, exist_ok=True)
    n = int(48 * f)
    rounded(art(n * 2).resize((n, n), Image.LANCZOS), n // 5).save(os.path.join(folder, 'ic_launcher.png'))
    circle(art(n * 2).resize((n, n), Image.LANCZOS)).save(os.path.join(folder, 'ic_launcher_round.png'))
    fg = int(108 * f)
    art(fg * 2, background=False).resize((fg, fg), Image.LANCZOS).save(os.path.join(folder, 'ic_launcher_foreground.png'))
SPL = {'mdpi': (480, 320), 'hdpi': (800, 480), 'xhdpi': (1280, 720), 'xxhdpi': (1600, 960), 'xxxhdpi': (1920, 1280)}
for name, (w, h) in SPL.items():
    for orient, (ww, hh) in (('land', (w, h)), ('port', (h, w))):
        folder = os.path.join(ROOT, f'drawable-{orient}-{name}'); os.makedirs(folder, exist_ok=True)
        splash(ww, hh).save(os.path.join(folder, 'splash.png'))
os.makedirs(os.path.join(ROOT, 'drawable'), exist_ok=True)
splash(480, 320).save(os.path.join(ROOT, 'drawable', 'splash.png'))
rounded(art(1024), 200).save(os.path.join(ROOT, '..', 'icon-1024.png'))
print('icons and splash written to', os.path.abspath(ROOT))
