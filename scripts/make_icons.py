"""Generate PWA icons for 食刻: an original bean kid munching a rice ball.

Forest green tile + yellow bean character + coral accents, matching the inline
SVG brand mark used in the app (viewBox 0 0 64 64).
"""
from __future__ import annotations

import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "icons")
os.makedirs(OUT, exist_ok=True)

FOREST = (23, 61, 47)
FOREST_DEEP = (14, 40, 31)
GLOW = (31, 73, 54)
YELLOW = (255, 217, 61)
YELLOW_DARK = (242, 183, 5)
PEACH = (242, 155, 110)
CORAL = (242, 107, 58)
CREAM = (255, 253, 248)


def gradient_bg(size: int) -> Image.Image:
    grad = Image.new("RGB", (1, size))
    for y in range(size):
        t = y / max(1, size - 1)
        grad.putpixel((0, y), tuple(int(FOREST[i] + (FOREST_DEEP[i] - FOREST[i]) * t) for i in range(3)))
    return grad.resize((size, size))


def make_icon(size: int, maskable: bool = False, rounded: bool = True, background: bool = True, glyph_scale: float | None = None) -> Image.Image:
    s = size * 4
    u = s / 64.0  # viewBox unit
    scale = glyph_scale if glyph_scale is not None else (0.8 if maskable else 1.0)

    def P(x: float, y: float) -> tuple[float, float]:
        """Map viewBox coordinates into the canvas, scaling around the centre for maskable icons."""
        return ((32 + (x - 32) * scale) * u, (32 + (y - 32) * scale) * u)

    def box(x0: float, y0: float, x1: float, y1: float) -> list[float]:
        a = P(x0, y0)
        b = P(x1, y1)
        return [a[0], a[1], b[0], b[1]]

    canvas = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    mask = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mask)
    if background:
        if rounded and not maskable:
            md.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.235), fill=255)
        else:
            md.rectangle([0, 0, s, s], fill=255)
        canvas.paste(gradient_bg(s), (0, 0), mask)
    d = ImageDraw.Draw(canvas)

    def circle(cx: float, cy: float, r: float, fill) -> None:
        x, y = P(cx, cy)
        rr = r * u * scale
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=fill)

    def ellipse(cx: float, cy: float, rx: float, ry: float, fill) -> None:
        x, y = P(cx, cy)
        d.ellipse([x - rx * u * scale, y - ry * u * scale, x + rx * u * scale, y + ry * u * scale], fill=fill)

    # soft glow behind the bean
    if background:
        gx, gy = P(32, 32)
        gr = 21 * u * scale
        d.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=GLOW)

    # feet
    ellipse(26.2, 48.6, 4.3, 2.7, YELLOW_DARK)
    ellipse(37.8, 48.6, 4.3, 2.7, YELLOW_DARK)

    # bean body: tall ellipse + rounded mid section
    ellipse(32, 29.5, 13, 18.5, YELLOW)
    d.rounded_rectangle(box(19, 20, 45, 43), radius=int(6 * u * scale), fill=YELLOW)

    # arm (behind the onigiri)
    a0, a1 = P(43.2, 38.4), P(44.8, 43.6)
    arm_w = max(2, int(3 * u * scale))
    d.line([a0, a1], fill=YELLOW_DARK, width=arm_w)
    for pt in (a0, a1):
        rr = arm_w / 2
        d.ellipse([pt[0] - rr, pt[1] - rr, pt[0] + rr, pt[1] + rr], fill=YELLOW_DARK)

    # onigiri (rice ball) with rounded corners
    tri = [P(46.8, 38.2), P(52.2, 47.4), P(41.4, 47.4)]
    d.polygon(tri, fill=CREAM)
    d.line(tri + [tri[0]], fill=CREAM, width=int(4.2 * u * scale), joint="curve")
    d.rounded_rectangle(box(44.4, 44.6, 49.2, 48.8), radius=int(1.1 * u * scale), fill=FOREST)

    # eyes + highlights
    circle(27.2, 27.6, 2.3, FOREST)
    circle(36.8, 27.6, 2.3, FOREST)
    circle(26.5, 26.9, 0.75, CREAM)
    circle(36.1, 26.9, 0.75, CREAM)

    # cheeks
    circle(22.3, 33, 2.1, PEACH)
    circle(41.7, 33, 2.1, PEACH)

    # open mouth + tongue
    ellipse(32, 38.2, 4.5, 5.3, FOREST)
    ellipse(32, 42.1, 3.0, 1.9, CORAL)

    # sparkle
    star = [P(52.5, 10.5), P(53.4, 12.8), P(55.7, 13.7), P(53.4, 14.6), P(52.5, 16.9), P(51.6, 14.6), P(49.3, 13.7), P(51.6, 12.8)]
    d.polygon(star, fill=YELLOW)

    return canvas.resize((size, size), Image.LANCZOS)


def main() -> None:
    targets = [
        ("icon-192.png", 192, False, True),
        ("icon-512.png", 512, False, True),
        ("maskable-512.png", 512, True, False),
        ("apple-touch-icon.png", 180, False, False),
        ("favicon-32.png", 32, False, True),
    ]
    for name, size, maskable, rounded in targets:
        img = make_icon(size, maskable=maskable, rounded=rounded)
        path = os.path.join(OUT, name)
        img.save(path, "PNG", optimize=True)
        print(f"wrote {path} ({size}x{size}, {os.path.getsize(path)} bytes)")

    # Capacitor app icon + splash sources
    assets_dir = os.path.join(ROOT, "assets")
    os.makedirs(assets_dir, exist_ok=True)
    full = make_icon(1024, rounded=False)
    full.save(os.path.join(assets_dir, "icon-only.png"), "PNG", optimize=True)
    fg = make_icon(1024, background=False, glyph_scale=0.62)
    fg.save(os.path.join(assets_dir, "icon-foreground.png"), "PNG", optimize=True)
    bg = gradient_bg(1024)
    bg.save(os.path.join(assets_dir, "icon-background.png"), "PNG", optimize=True)
    splash = Image.new("RGB", (2732, 2732), FOREST)
    logo = make_icon(760, rounded=True)
    splash.paste(logo, ((2732 - 760) // 2, (2732 - 760) // 2), logo)
    splash.save(os.path.join(assets_dir, "splash.png"), "PNG", optimize=True)
    splash.save(os.path.join(assets_dir, "splash-dark.png"), "PNG", optimize=True)
    print("wrote assets/icon-only.png, icon-foreground.png, icon-background.png, splash.png")


if __name__ == "__main__":
    main()
