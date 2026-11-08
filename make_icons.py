# -*- coding: utf-8 -*-
"""מצייר את האייקונים של האפליקציה (כבשה על רקע חום). הרצה חד-פעמית: python make_icons.py"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'app', 'icons')
BG, WOOL, FACE = (122, 59, 30), (245, 235, 215), (34, 32, 27)


def sheep(size, pad):
    """כבשה בגודל size, עם שוליים pad (חלק מהגודל) לאייקון maskable."""
    s = 4 * size                      # מציירים גדול ומקטינים, לקצוות חלקים
    im = Image.new('RGB', (s, s), BG)
    d = ImageDraw.Draw(im)
    u = s * (1 - 2 * pad) / 100       # יחידה: 100 יחידות = האזור הבטוח
    o = s * pad

    def P(x, y): return (o + x * u, o + y * u)

    def circle(cx, cy, r, fill): d.ellipse([*P(cx - r, cy - r), *P(cx + r, cy + r)], fill=fill)

    for x, y in [(40, 58), (60, 58)]:                          # רגליים
        d.rounded_rectangle([*P(x - 4, y), *P(x + 4, y + 26)], radius=3 * u, fill=FACE)
    for cx, cy, r in [(30, 50, 15), (45, 40, 17), (62, 42, 16), (72, 54, 14), (52, 60, 17), (34, 62, 13), (50, 50, 20)]:
        circle(cx, cy, r, WOOL)                                # צמר
    d.ellipse([*P(14, 36), *P(34, 62)], fill=FACE)             # ראש
    d.ellipse([*P(6, 38), *P(18, 46)], fill=FACE)              # אוזן
    circle(27, 46, 2.4, WOOL)                                  # עין
    return im.resize((size, size), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)
    sheep(192, .08).save(os.path.join(OUT, 'icon-192.png'))
    sheep(512, .08).save(os.path.join(OUT, 'icon-512.png'))
    sheep(512, .18).save(os.path.join(OUT, 'icon-maskable-512.png'))
    sheep(180, .08).save(os.path.join(OUT, 'apple-touch-icon.png'))
    print('נוצרו אייקונים ב-' + OUT)


if __name__ == '__main__':
    main()
