from PIL import Image, ImageDraw
S = 384
img = Image.new('RGBA', (S, S), (0,0,0,0))
d = ImageDraw.Draw(img)
d.rounded_rectangle((0,0,S,S), radius=84, fill=(13,22,32,255))
# subtle top glow
glow = Image.new('RGBA', (S,S), (0,0,0,0))
gd = ImageDraw.Draw(glow)
for i in range(120):
    a = int(26 * (1 - i/120))
    gd.ellipse((S/2 - 190 + i, -190 + i, S/2 + 190 - i, 190 - i), fill=(45,212,191,a))
img.alpha_composite(glow)
d = ImageDraw.Draw(img)
# back card (teal)
back = Image.new('RGBA', (S,S), (0,0,0,0))
bd = ImageDraw.Draw(back)
bd.rounded_rectangle((150, 74, 286, 278), radius=22, fill=(45,212,191,255))
back = back.rotate(-9, resample=Image.BICUBIC, center=(218,176))
img.alpha_composite(back)
# front card
d = ImageDraw.Draw(img)
d.rounded_rectangle((106, 106, 250, 312), radius=22, fill=(238,244,250,255))
d.rounded_rectangle((106, 106, 250, 312), radius=22, outline=(255,255,255,255), width=2)
# up arrow on front card
d.polygon([(178, 148), (222, 196), (196, 196), (196, 262), (160, 262), (160, 196), (134, 196)], fill=(14,116,144,255))
# small dots
d.ellipse((128, 128, 144, 144), fill=(45,212,191,255))
img.save('/root/workspace/album-cleaner/icon.png')
for name, sz in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    im = img.resize((sz, sz), Image.LANCZOS)
    im.save(f'/root/workspace/album-cleaner/android/app/src/main/res/mipmap-{name}/ic_launcher.png')
print('icon ok')
