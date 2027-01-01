from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, math, shutil

ROOT = r'E:\madj'
APP = os.path.join(ROOT, 'app')
BUILD = os.path.join(ROOT, 'build')
RES = os.path.join(ROOT, 'build-resources')
for d in (APP, BUILD, RES):
    os.makedirs(d, exist_ok=True)

def font(paths, size):
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

FONT_BOLD = [r'C:\Windows\Fonts\segoeuib.ttf', r'C:\Windows\Fonts\arialbd.ttf', r'C:\Windows\Fonts\seguisb.ttf']
FONT_REG = [r'C:\Windows\Fonts\segoeui.ttf', r'C:\Windows\Fonts\arial.ttf']

def make_icon(S=512):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    # rounded background with gradient
    bg = Image.new('RGB', (S, S), (10, 5, 6))
    px = bg.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * S)
            r = int(38 + (10 - 38) * t)
            g = int(8 + (4 - 8) * t)
            b = int(11 + (7 - 11) * t)
            # red glow from top-left
            glow = max(0.0, 1.0 - math.hypot(x - S * 0.25, y - S * 0.18) / (S * 0.75))
            r = min(255, int(r + 110 * glow ** 2))
            g = min(255, int(g + 12 * glow ** 2))
            b = min(255, int(b + 12 * glow ** 2))
            px[x, y] = (r, g, b)
    mask = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([8, 8, S - 8, S - 8], radius=int(S * 0.22), fill=255)
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    # border
    d.rounded_rectangle([10, 10, S - 10, S - 10], radius=int(S * 0.22), outline=(239, 68, 68, 235), width=max(4, S // 48))
    d.rounded_rectangle([24, 24, S - 24, S - 24], radius=int(S * 0.19), outline=(239, 68, 68, 55), width=max(2, S // 150))
    # M letter
    f = font(FONT_BOLD, int(S * 0.58))
    text = 'M'
    bb = d.textbbox((0, 0), text, font=f)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    tx = (S - tw) / 2 - bb[0]
    ty = (S - th) / 2 - bb[1] - S * 0.03
    # glow/shadow
    glow_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow_layer)
    gd.text((tx + S * 0.012, ty + S * 0.02), text, font=f, fill=(220, 38, 38, 220))
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(S // 38))
    img = Image.alpha_composite(img, glow_layer)
    d = ImageDraw.Draw(img)
    d.text((tx, ty), text, font=f, fill=(255, 245, 244, 255))
    # red slash accent through M
    d.polygon([(S * 0.18, S * 0.73), (S * 0.82, S * 0.58), (S * 0.82, S * 0.68), (S * 0.18, S * 0.83)], fill=(239, 68, 68, 235))
    # bottom caption
    f2 = font(FONT_BOLD, int(S * 0.085))
    cap = 'HELPER'
    cb = d.textbbox((0, 0), cap, font=f2)
    d.text(((S - (cb[2] - cb[0])) / 2 - cb[0], S * 0.845), cap, font=f2, fill=(255, 220, 218, 235))
    return img

icon = make_icon(512)
icon.save(os.path.join(APP, 'icon.png'))
icon.save(os.path.join(APP, 'icon-rounded.png'))
sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
icon.save(os.path.join(APP, 'icon.ico'), format='ICO', sizes=sizes)
icon.save(os.path.join(BUILD, 'icon.ico'), format='ICO', sizes=sizes)

# installer sidebar 164x314
SW, SH = 164, 314
side = Image.new('RGB', (SW, SH), (12, 6, 7))
sd = ImageDraw.Draw(side)
for y in range(SH):
    t = y / SH
    sd.line([(0, y), (SW, y)], fill=(int(25 - 15 * t), int(7 - 3 * t), int(9 - 3 * t)))
# soft red circle
for r in range(70, 0, -1):
    a = int(35 * (1 - r / 70))
    sd.ellipse([82 - r, 88 - r, 82 + r, 88 + r], outline=(239, 68, 68))
ic = icon.resize((108, 108), Image.LANCZOS)
side.paste(ic, ((SW - 108) // 2, 34), ic)
f = font(FONT_BOLD, 19)
for i, line in enumerate(['MAJESTIC', 'HELPER']):
    bb = sd.textbbox((0, 0), line, font=f)
    sd.text(((SW - (bb[2] - bb[0])) / 2, 162 + i * 24), line, font=f, fill=(255, 240, 239))
f2 = font(FONT_REG, 11)
for i, line in enumerate(['Правила проекта', 'Законы серверов', 'Majestic RP']):
    bb = sd.textbbox((0, 0), line, font=f2)
    sd.text(((SW - (bb[2] - bb[0])) / 2, 225 + i * 18), line, font=f2, fill=(200, 150, 150))
sd.rectangle([30, 287, SW - 30, 289], fill=(239, 68, 68))
side.save(os.path.join(BUILD, 'installerSidebar.bmp'), format='BMP')
side.save(os.path.join(BUILD, 'uninstallerSidebar.bmp'), format='BMP')

# installer header 150x57
HW, HH = 150, 57
head = Image.new('RGB', (HW, HH), (12, 6, 7))
hd = ImageDraw.Draw(head)
hd.rectangle([0, HH - 3, HW, HH], fill=(239, 68, 68))
hic = icon.resize((42, 42), Image.LANCZOS)
head.paste(hic, (8, 6), hic)
f3 = font(FONT_BOLD, 12)
hd.text((56, 12), 'MAJESTIC', font=f3, fill=(255, 240, 239))
hd.text((56, 27), 'HELPER', font=f3, fill=(239, 68, 68))
head.save(os.path.join(BUILD, 'installerHeader.bmp'), format='BMP')

# copy docs icon later
print('icons done')
