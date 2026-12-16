"""Draw original winter postcard illustrations; uses only the Python standard library."""
import math
import pathlib
import random
import struct
import zlib

W, H = 240, 300
OUT = pathlib.Path(__file__).resolve().parents[1] / 'miniprogram' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)

def color(value):
    return tuple(bytes.fromhex(value.lstrip('#')))

def make_art(index, scale=1, output_dir=OUT, filename=None):
    rng = random.Random(25 + index)
    tops = ['#537c77', '#c7a496', '#204c48', '#648c84']
    bottoms = ['#bac9ba', '#ebd3b3', '#75968a', '#cad2bc']
    top, bottom = color(tops[index]), color(bottoms[index])
    width, height = W * scale, H * scale
    pixels = [bytearray(width * 3) for _ in range(height)]
    def point(x, y, rgb):
        if 0 <= x < width and 0 <= y < height:
            pixels[y][x * 3:x * 3 + 3] = bytes(rgb)
    for y in range(height):
        for x in range(width):
            grain = rng.randint(-5, 5)
            point(x, y, tuple(max(0, min(255, round(top[c] + (bottom[c] - top[c]) * y / height) + grain)) for c in range(3)))
    def rectangle(x0, y0, x1, y1, fill):
        x0, y0, x1, y1 = [value * scale for value in (x0, y0, x1, y1)]
        rgb = color(fill)
        for y in range(max(0, int(y0)), min(height, int(y1))):
            for x in range(max(0, int(x0)), min(width, int(x1))): point(x, y, rgb)
    def ellipse(cx, cy, rx, ry, fill):
        cx, cy, rx, ry = [value * scale for value in (cx, cy, rx, ry)]
        rgb = color(fill)
        for y in range(max(0, int(cy - ry)), min(height, int(cy + ry + 1))):
            half_width = rx * math.sqrt(max(0, 1 - ((y - cy) / ry) ** 2))
            for x in range(max(0, int(cx - half_width)), min(width, int(cx + half_width + 1))): point(x, y, rgb)
    def polygon(points, fill):
        points = [(x * scale, y * scale) for x, y in points]
        rgb = color(fill)
        for y in range(max(0, int(min(p[1] for p in points))), min(height, int(max(p[1] for p in points)) + 1)):
            intersections = []
            for a, b in zip(points, points[1:] + points[:1]):
                if (a[1] <= y < b[1]) or (b[1] <= y < a[1]):
                    intersections.append(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
            intersections.sort()
            for left, right in zip(intersections[::2], intersections[1::2]):
                for x in range(max(0, int(left)), min(width, int(right) + 1)): point(x, y, rgb)
    def tree(x, y, size, shade='#365e4d'):
        rectangle(x - size * .035, y - size * .1, x + size * .035, y + size * .07, '#776e54')
        for layer in range(3):
            yy = y - size * .7 + layer * size * .23
            half = size * (.17 + layer * .08)
            polygon([(x, yy - size * .28), (x - half, yy + size * .25), (x + half, yy + size * .25)], shade)
    if index == 0:
        ellipse(181, 53, 21, 21, '#e9ddad')
        polygon([(0, 191), (71, 163), (170, 194), (240, 175), (240, 300), (0, 300)], '#e5e5d4')
        tree(35, 220, 127); tree(211, 221, 105, '#436b57')
        rectangle(80, 175, 167, 229, '#a56c51')
        polygon([(68, 177), (124, 132), (179, 177)], '#573f35')
        polygon([(67, 172), (123, 129), (179, 172), (169, 174), (123, 139), (77, 177)], '#f1ead5')
        rectangle(96, 188, 118, 208, '#f4cc76'); rectangle(133, 189, 151, 229, '#604a37')
        rectangle(106, 188, 109, 208, '#8e6844'); rectangle(96, 197, 118, 200, '#8e6844')
        ellipse(112, 243, 65, 7, '#d0d6c3')
    elif index == 1:
        ellipse(175, 77, 29, 29, '#eee1c3')
        polygon([(0, 198), (78, 68), (172, 207)], '#849790')
        polygon([(51, 113), (78, 68), (109, 114), (84, 101), (72, 112), (64, 104)], '#e8e6d3')
        polygon([(101, 199), (169, 113), (240, 201)], '#657f76')
        polygon([(148, 140), (169, 113), (190, 139), (170, 132), (162, 143)], '#dddccb')
        rectangle(0, 205, 240, 300, '#98b0a0')
        for y in range(219, 290, 10): rectangle(rng.randrange(20, 80), y, rng.randrange(155, 235), y + 1, '#c7d0b9')
        tree(22, 243, 93, '#315748'); tree(218, 256, 74, '#3b5e4c')
    elif index == 2:
        rectangle(15, 16, 225, 209, '#c5af83'); rectangle(22, 23, 218, 202, '#315e59')
        for _ in range(85): ellipse(rng.randrange(25, 215), rng.randrange(26, 200), 1, 1, '#c5d2ba')
        rectangle(116, 23, 124, 202, '#b5a27d'); rectangle(22, 115, 218, 122, '#b5a27d')
        rectangle(0, 216, 240, 300, '#a88b65')
        ellipse(121, 257, 69, 20, '#d5c59e'); ellipse(162, 237, 22, 18, '#f0e3bf'); ellipse(162, 237, 12, 10, '#a88b65')
        rectangle(75, 224, 151, 252, '#eee0ba'); ellipse(113, 251, 38, 13, '#eee0ba')
        ellipse(113, 224, 38, 12, '#f6e8bf'); ellipse(113, 224, 30, 8, '#75513b')
        ellipse(113, 222, 8, 4, '#c6a57b')
    else:
        polygon([(0, 191), (80, 167), (160, 179), (240, 155), (240, 300), (0, 300)], '#e1e1c9')
        polygon([(110, 185), (137, 185), (193, 300), (36, 300)], '#c1caba')
        for x, y, size in [(22, 211, 126), (214, 205, 141), (71, 172, 70), (171, 167, 65)]: tree(x, y, size)
        ellipse(124, 211, 7, 8, '#4f4538'); polygon([(117, 217), (131, 217), (137, 244), (111, 244)], '#a46049')
        rectangle(116, 243, 121, 258, '#4c5040'); rectangle(127, 243, 132, 258, '#4c5040')
        rectangle(117, 215, 134, 220, '#d5ae6d')
    if index != 2:
        for _ in range(95):
            x, y = rng.randrange(W), rng.randrange(H)
            ellipse(x, y, rng.choice([1, 1, 2]), 1, '#ecebd5')
    def chunk(name, data): return struct.pack('>I', len(data)) + name + data + struct.pack('>I', zlib.crc32(name + data) & 0xffffffff)
    raw = b''.join(b'\0' + bytes(row) for row in pixels)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    output_dir = pathlib.Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    path = output_dir / (filename or ('memory-' + str(index + 1) + '.png'))
    path.write_bytes(png)
    print(path.name, len(png))

if __name__ == '__main__':
    for number in range(4): make_art(number)
