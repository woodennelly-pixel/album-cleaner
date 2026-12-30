from PIL import Image, ImageDraw, ImageFilter
import math

S = 384
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
# warm cream rounded square with vertical gradient
grad = Image.new('RGBA', (S, S), (0, 0, 0, 0))
gd = ImageDraw.Draw(grad)
top = (251, 247, 242)
bot = (233, 218, 203)
for y in range(S):
    t = y / (S - 1)
    col = tuple(int(top[c] + (bot[c] - top[c]) * t) for c in range(3)) + (255,)
    gd.line([(0, y), (S, y)], fill=col)
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, S, S), radius=92, fill=255)
img.paste(grad, (0, 0), mask)
d = ImageDraw.Draw(img)
# soft warm shadow under cards
sh = Image.new('RGBA', (S, S), (0, 0, 0, 0))
sd = ImageDraw.Draw(sh)
sd.rounded_rectangle((84, 100, 320, 300), radius=22, fill=(120, 96, 78, 90))
sh = sh.filter(ImageFilter.GaussianBlur(14))
img.alpha_composite(sh)

def card(size, radius, fill, border=None, bw=0):
    w, h = size
    im = Image.new('RGBA', (w + 4, h + 4), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.rounded_rectangle((2, 2, w + 2, h + 2), radius=radius, fill=fill)
    if border:
        dr.rounded_rectangle((2, 2, w + 2, h + 2), radius=radius, outline=border, width=bw)
    return im

# back postcard (dusty teal) tilted
back = card((176, 130), 18, (86, 124, 141, 255))
bdr = ImageDraw.Draw(back)
bdr.rounded_rectangle((18, 18, 160, 114), radius=8, fill=(142, 156, 163, 255))
# simple horizon lines on back card
bdr.rectangle((18, 78, 160, 114), fill=(108, 138, 152, 255))
back = back.rotate(9, resample=Image.BICUBIC, expand=True)
img.alpha_composite(back, (150, 48))

# front postcard (cream mat + scene)
front = card((234, 184), 20, (255, 251, 247, 255), border=(228, 216, 202, 255), bw=2)
fd = ImageDraw.Draw(front)
# inner scene
scene = Image.new('RGBA', (206, 128), (244, 231, 217, 255))
sc = ImageDraw.Draw(scene)
sc.rectangle((0, 88, 206, 128), fill=(140, 167, 177, 255))
sc.rectangle((0, 100, 206, 128), fill=(86, 124, 141, 255))
sc.ellipse((122, 16, 168, 62), fill=(232, 90, 79, 255))
# waves
sc.polygon([(0, 92), (60, 86), (120, 94), (180, 88), (206, 92), (206, 106), (0, 106)], fill=(86, 124, 141, 255))
sc.polygon([(0, 108), (70, 102), (136, 110), (206, 104), (206, 128), (0, 128)], fill=(58, 90, 104, 255))
# sailboat
sc.polygon([(74, 44), (74, 96), (36, 96)], fill=(255, 251, 247, 255))
sc.polygon([(80, 52), (80, 96), (112, 96)], fill=(248, 243, 238, 255))
sc.polygon([(28, 96), (118, 96), (104, 110), (42, 110)], fill=(232, 90, 79, 255))
sc.line([(77, 40), (77, 98)], fill=(46, 46, 46, 255), width=3)
scene_mask = Image.new('L', (206, 128), 0)
ImageDraw.Draw(scene_mask).rounded_rectangle((0, 0, 206, 128), radius=6, fill=255)
front.paste(scene, (16, 16), scene_mask)
front = front.rotate(-5, resample=Image.BICUBIC, expand=True)
img.alpha_composite(front, (76, 126))

# small stamp dot top-left of front card
d.ellipse((102, 156, 122, 176), fill=(214, 196, 178, 255))
# tiny sparkle
d.ellipse((300, 72, 312, 84), fill=(232, 90, 79, 255))
d.ellipse((66, 84, 76, 94), fill=(180, 165, 150, 255))

img.save('/root/workspace/album-cleaner/icon.png')
for name, sz in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    im = img.resize((sz, sz), Image.LANCZOS)
    im.save(f'/root/workspace/album-cleaner/android/app/src/main/res/mipmap-{name}/ic_launcher.png')
img.resize((192,192), Image.LANCZOS).save('/root/workspace/album-cleaner/android/app/src/main/assets/www/app-icon.png')
print('icon ok')