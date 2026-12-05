"""24x24 pixel sprites for Jellyfish Zap, drawn from simple shapes.

Each animal is built from ellipses, polygons and thick lines, then every
filled area gets a dark 1-pixel outline and simple shading (a darker shade
along the bottom edge, a lighter highlight along the top edge).
"""
import json, math, sys
from PIL import Image, ImageColor

N = 24

PAL = {
    "k": "#1a1c2c", "w": "#f4f4f4", "W": "#c9d6e3",
    "g": "#c7d0d8", "G": "#7d8ea3", "Q": "#4a586b",
    # sponge
    "y": "#ffcd75", "Y": "#e09a3a", "o": "#9c5a22", "1": "#fff1b8",
    # worm
    "p": "#ff9db4", "P": "#cf5d84", "2": "#ffd0dc",
    # snail
    "b": "#c98552", "B": "#7a4426", "n": "#f2d7a7", "N": "#c9a676",
    # octopus
    "m": "#d9506e", "M": "#8c2a4a", "3": "#f59ab0",
    # crab
    "r": "#ef4a3a", "R": "#a3221e", "4": "#ff9a7a",
    # shrimp
    "s": "#ff9e4f", "S": "#cc5a24", "5": "#ffd0a0",
    # butterflyfish
    "f": "#ffd23f", "F": "#d9a21b", "6": "#fff3a8",
    # sea star
    "t": "#f77f3c", "T": "#b24a1c", "7": "#ffb37a",
    # owl
    "u": "#a87347", "U": "#6b4226", "8": "#e0c09a",
    # crocodile
    "v": "#4fa84a", "V": "#2b6b35", "x": "#b9e07a",
    # moon jelly
    "j": "#f7b3dd", "J": "#d887bd", "z": "#a8459a", "9": "#fde3f3",
    # whale shark
    "d": "#4278b8", "D": "#244a7a", "0": "#6f9fd6",
    # clownfish
    "O": "#ff7a1a", "!": "#c9500a", "@": "#ffb27a",
    # pufferfish
    "a": "#e8c170", "A": "#b08a3a", "#": "#fff0c4",
    # anglerfish
    "E": "#3d4466", "e": "#262b45", "l": "#fff27a", "L": "#ffd23f", "$": "#6a7399",
    # sea turtle
    "h": "#6aa84f", "H": "#3d6e2c", "i": "#9ccf7a", "c": "#d9c27a", "C": "#a89048",
    # seahorse
    "Z": "#f2b632", "%": "#c27d12", "&": "#ffe08a",
    # nudibranch
    "I": "#8a4fd8", "*": "#5c2fa0", "+": "#c9a0ff", "=": "#ff8a1a",
    # dolphin (unused) and moray eel
    "q": "#8ea9c4", "-": "#5f7d9c", "~": "#d6e3ee",
    "?": "#7fa83a", ";": "#4a6b1e", ":": "#c2df78",
    # California sea lion
    "[": "#9b6b45", "]": "#5e3d24", "{": "#c99a6e", "}": "#d9b48a",
    # tortoise shell
    "|": "#b8873f", ",": "#6e4a1c", "/": "#e0b56a",
    # shared accents
    "X": "#ef3e36",
}

# base colour -> (shade, highlight)
SHADES = {
    "y": ("Y", "1"), "p": ("P", "2"), "b": ("B", None), "n": ("N", None), "m": ("M", "3"),
    "r": ("R", "4"), "s": ("S", "5"), "f": ("F", "6"), "t": ("T", "7"), "u": ("U", None),
    "v": ("V", None), "j": ("J", "9"), "d": ("D", "0"), "O": ("!", "@"), "a": ("A", "#"),
    "E": ("e", "$"), "h": ("H", "i"), "c": ("C", None), "Z": ("%", "&"), "I": ("*", "+"),
    "q": ("-", "~"), "?": (";", ":"), "[": ("]", "{"), "|": (",", "/"), "g": ("G", "w"), "w": ("W", None),
}


class Canvas:
    def __init__(self):
        self.p = [["."] * N for _ in range(N)]
        self.locked = set()          # pixels that shading must not change

    def set(self, x, y, ch, lock=False):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < N and 0 <= y < N:
            self.p[y][x] = ch
            if lock:
                self.locked.add((x, y))

    def get(self, x, y):
        return self.p[y][x] if 0 <= x < N and 0 <= y < N else "."

    def ellipse(self, cx, cy, rx, ry, ch):
        for y in range(N):
            for x in range(N):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    self.set(x, y, ch)

    def rect(self, x0, y0, x1, y1, ch):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, ch)

    def poly(self, pts, ch):
        for y in range(N):
            for x in range(N):
                if _inside(x + 0.0, y + 0.0, pts):
                    self.set(x, y, ch)

    def line(self, x0, y0, x1, y1, ch, w=1, lock=False):
        steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(steps + 1):
            t = i / steps
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            if w <= 1:
                self.set(x, y, ch, lock)
            else:
                r = w / 2
                for yy in range(int(y - r) - 1, int(y + r) + 2):
                    for xx in range(int(x - r) - 1, int(x + r) + 2):
                        if (xx - x) ** 2 + (yy - y) ** 2 <= r * r:
                            self.set(xx, yy, ch, lock)

    def path(self, pts, ch, w=1):
        for (a, b) in zip(pts, pts[1:]):
            self.line(a[0], a[1], b[0], b[1], ch, w)

    def blob(self, pts_r, ch):
        """Circles along a path: [(x, y, r), ...] with interpolation."""
        for (x0, y0, r0), (x1, y1, r1) in zip(pts_r, pts_r[1:]):
            steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 3) + 1
            for i in range(steps + 1):
                t = i / steps
                self.ellipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t, r0 + (r1 - r0) * t, ch)

    def shade(self):
        """Darker along bottom edges, lighter along top edges."""
        out = [row[:] for row in self.p]
        for y in range(N):
            for x in range(N):
                c = self.p[y][x]
                if c not in SHADES or (x, y) in self.locked:
                    continue
                dark, light = SHADES[c]
                if self.get(x, y + 1) == "." or self.get(x + 1, y + 1) == ".":
                    out[y][x] = dark
                elif light and self.get(x, y - 1) == "." and self.get(x - 1, y) != ".":
                    out[y][x] = light
        self.p = out

    def outline(self):
        out = [row[:] for row in self.p]
        for y in range(N):
            for x in range(N):
                if self.p[y][x] != ".":
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if self.get(x + dx, y + dy) not in (".", "k"):
                        out[y][x] = "k"
                        break
        self.p = out

    def rows(self):
        return ["".join(r) for r in self.p]


def _inside(x, y, pts):
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, yi = pts[i]; xj, yj = pts[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi:
            inside = not inside
        j = i
    return inside


def eye(c, x, y, big=False):
    if big:
        c.rect(x, y, x + 1, y + 1, "w"); c.set(x + 1, y + 1, "k"); c.set(x, y + 1, "k")
    else:
        c.set(x, y, "k", lock=True)


SP = {}


def sponge():
    c = Canvas()
    c.ellipse(12, 21, 10, 2, "g")                                         # rock
    tubes = [(3, 8, 7), (10, 15, 2), (17, 21, 10)]                        # (left, right, top)
    for (x0, x1, top) in tubes:
        c.poly([(x0, top), (x1, top), (x1 + 0.6, 20), (x0 - 0.6, 20)], "y")
    c.shade()
    for (x0, x1, top) in tubes:
        cx = (x0 + x1) / 2
        c.ellipse(cx, top + 0.8, (x1 - x0) / 2 - 0.6, 0.9, "o")           # dark opening
        c.set(x0, top, "1", lock=True); c.set(x1, top, "1", lock=True)
        for k, yy in enumerate(range(top + 4, 19, 3)):                    # pores
            c.set(int(cx) + (k % 2) * 2 - 1, yy, "o", lock=True)
    c.outline(); return c

def worm():
    c = Canvas()
    pts = [(3, 17, 2.2), (6, 20, 2.4), (10, 19, 2.6), (12, 15, 2.6), (12, 11, 2.6), (14, 7, 2.6), (18, 5, 2.4), (21, 7, 2.2)]
    c.blob(pts, "p")
    c.blob([(11.5, 13.5, 2.9), (12.5, 10, 2.9)], "P")           # clitellum
    c.shade()
    for (x0, y0, x1, y1) in [(5, 18, 6, 17), (8, 20, 8, 18), (10, 17, 11, 19), (14, 12, 15, 10), (15, 6, 16, 8), (18, 4, 18, 6), (2, 15, 4, 16)]:
        c.line(x0, y0, x1, y1, "P", lock=True)
    c.outline(); return c


def snail():
    c = Canvas()
    c.blob([(3, 19, 1.6), (12, 19, 2.2), (19, 17, 2.4)], "n")    # foot
    c.blob([(19, 17, 2.4), (20, 12, 1.8)], "n")                  # head/neck
    c.line(19, 11, 18, 4, "n", 1.2); c.line(21, 11, 22, 5, "n", 1.2)   # eye stalks
    c.ellipse(10, 11, 7, 7, "b")                                 # shell
    c.shade()
    spiral = [(10, 11), (11, 11), (11, 10), (10, 9), (9, 10), (8, 11), (9, 13), (11, 13), (13, 12), (13, 9), (11, 7), (8, 7), (6, 9), (5, 12), (6, 15), (9, 16)]
    for (a, b) in zip(spiral, spiral[1:]):
        c.line(a[0], a[1], b[0], b[1], "B", lock=True)
    c.set(18, 3, "k", lock=True); c.set(22, 4, "k", lock=True)
    c.outline(); return c


def octopus():
    c = Canvas()
    for (x0, x1, x2, y2) in [(6, 3, 2, 19), (9, 7, 7, 22), (14, 16, 17, 22), (17, 20, 22, 19)]:
        c.path([(x0, 13), (x1, 17), (x2, y2)], "m", 2.4)
    c.path([(11, 14), (10, 19), (12, 22)], "m", 2.2)
    c.ellipse(12, 8, 7.5, 7, "m")
    c.shade()
    c.rect(8, 8, 10, 10, "w"); c.rect(14, 8, 16, 10, "w")
    c.rect(9, 9, 10, 10, "k"); c.rect(15, 9, 16, 10, "k")
    for (x, y) in [(12, 3), (9, 5), (15, 5), (6, 7)]:
        c.set(x, y, "3", lock=True)
    c.set(11, 12, "M", lock=True); c.set(12, 12, "M", lock=True)
    c.outline(); return c


def crab():
    c = Canvas()
    for side in (-1, 1):
        for i in range(3):                                               # legs
            x0, y0 = 12 + side * 6, 14 + i * 1.5
            c.path([(x0, y0), (12 + side * 10, y0 + 1), (12 + side * 11, y0 + 4)], "r", 1)
        c.line(12 + side * 5, 12, 12 + side * 8, 8, "r", 1.8)           # arm
        c.ellipse(12 + side * 8.5, 5.5, 2.8, 2.6, "r")                   # claw
    c.ellipse(12, 14, 8, 4.4, "r")
    c.line(10, 10, 9, 7, "r", 1); c.line(14, 10, 15, 7, "r", 1)        # eye stalks
    c.shade()
    for x in (3, 20):                                                   # open pincers
        c.rect(x, 2, x + 1, 4, ".")
        for yy in range(2, 5):
            c.locked.discard((x, yy)); c.locked.discard((x + 1, yy))
    c.rect(8, 6, 9, 7, "w"); c.set(9, 7, "k", lock=True)
    c.rect(15, 6, 16, 7, "w"); c.set(15, 7, "k", lock=True)
    c.line(10, 16, 14, 16, "R", lock=True)
    c.set(8, 12, "4", lock=True); c.set(12, 11, "4", lock=True); c.set(16, 12, "4", lock=True)
    c.outline(); return c

def butterflyfish():
    c = Canvas()
    c.poly([(2, 8), (6, 12), (2, 16)], "f")                              # tail
    c.poly([(6, 6), (10, 2), (15, 4), (12, 7)], "f")                     # dorsal fin
    c.poly([(6, 18), (10, 22), (15, 20), (12, 17)], "f")                 # anal fin
    c.ellipse(12, 12, 7, 7, "f")                                         # disc body
    c.rect(18, 11, 21, 13, "f")                                          # snout
    c.shade()
    for y in range(N):                                                   # black band through the eye
        for x in (15, 16):
            if c.get(x, y) not in (".", "k"):
                c.set(x, y, "k", lock=True)
    c.rect(15, 10, 16, 11, "w"); c.set(16, 11, "k", lock=True)
    for x in (8, 11):                                                    # faint vertical stripes
        for y in range(N):
            if c.get(x, y) == "f":
                c.set(x, y, "F", lock=True)
    c.set(21, 12, "k", lock=True)
    c.outline(); return c

def seastar():
    c = Canvas()
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = 11 if i % 2 == 0 else 4.6
        pts.append((11.5 + r * math.cos(ang), 12.5 + r * math.sin(ang)))
    c.poly(pts, "t")
    c.shade()
    for (x, y) in [(11, 5), (12, 8), (11, 12), (13, 12), (15, 10), (18, 9), (8, 10), (5, 9), (9, 15), (7, 18), (14, 15), (16, 18)]:
        c.set(x, y, "T", lock=True)
    c.set(12, 11, "7", lock=True)
    c.outline(); return c


def owl():
    c = Canvas()
    c.ellipse(12, 14, 8, 8.5, "u")
    c.poly([(4, 3), (8, 7), (5, 9)], "u"); c.poly([(20, 3), (16, 7), (19, 9)], "u")   # ear tufts
    c.shade()
    c.ellipse(8.5, 10, 3.4, 3.2, "8"); c.ellipse(15.5, 10, 3.4, 3.2, "8")            # facial disc
    c.ellipse(8.5, 10, 2.1, 2.1, "f"); c.ellipse(15.5, 10, 2.1, 2.1, "f")
    c.rect(8, 9, 9, 10, "k"); c.rect(15, 9, 16, 10, "k"); c.set(8, 9, "w"); c.set(15, 9, "w")
    c.poly([(11, 12), (13, 12), (12, 15)], "Y")                                        # beak
    c.ellipse(12, 18, 4.5, 3.5, "8")                                                   # chest
    for (x, y) in [(10, 17), (13, 17), (11, 19), (14, 19), (12, 21)]:
        c.set(x, y, "U")
    c.line(5, 14, 6, 19, "U"); c.line(19, 14, 18, 19, "U")                             # wing edges
    c.rect(9, 22, 10, 22, "Y"); c.rect(14, 22, 15, 22, "Y")
    for k in list(c.locked): pass
    c.outline(); return c


def crocodile():
    c = Canvas()
    c.poly([(0, 13), (6, 10), (16, 10), (16, 16), (6, 16)], "v")       # tail + body
    c.poly([(15, 11), (23, 12), (23, 15), (15, 16)], "v")              # snout
    c.ellipse(16, 10, 2.2, 2, "v")                                     # eye bump
    c.rect(5, 16, 7, 18, "v"); c.rect(12, 16, 14, 18, "v")             # legs
    c.shade()
    c.line(4, 15, 15, 15, "x", lock=True); c.line(16, 15, 22, 15, "x", lock=True)   # belly/jaw
    for x in range(2, 15, 2):
        c.set(x, 10 + (1 if x < 6 else 0), "V", lock=True)              # scutes
        c.set(x, 9 + (1 if x < 6 else 0), "v")
    c.set(16, 9, "f", lock=True); c.set(17, 9, "k", lock=True)
    for x in range(17, 23, 2):
        c.set(x, 14, "w", lock=True)                                   # teeth
    c.set(22, 12, "k", lock=True)                                      # nostril
    c.outline(); return c


def seagull():
    c = Canvas()
    c.poly([(1, 12), (6, 11), (6, 15)], "w")                           # tail
    c.ellipse(11, 14, 7, 4.5, "w")
    c.ellipse(17, 8, 3.6, 3.4, "w")                                    # head
    c.line(15, 10, 14, 12, "w", 3)
    c.ellipse(10, 12.5, 6.5, 3, "g")                                   # wing
    c.poly([(2, 11), (6, 10), (6, 13)], "Q")                           # wing tip
    c.poly([(20, 8), (23, 9), (20, 10)], "f")                          # beak
    c.line(9, 18, 9, 21, "O"); c.line(13, 18, 13, 21, "O")             # legs
    c.shade()
    c.set(22, 9, "X", lock=True)
    c.set(18, 7, "k", lock=True)
    c.rect(4, 11, 5, 12, "k")
    c.outline(); return c


def moonjelly():
    c = Canvas()
    for i, x in enumerate([5, 9, 15, 19]):
        wav = [(x, 12), (x + (1 if i % 2 else -1), 15), (x, 18), (x + (1 if i % 2 else -1), 21)]
        c.path(wav, "j", 1)
    c.path([(11, 12), (10, 16), (12, 19), (11, 22)], "J", 1.6)           # oral arms
    c.path([(13, 12), (14, 16), (12, 19), (13, 22)], "J", 1.6)
    c.poly([(1.5, 12), (3, 6), (7, 2.5), (12, 1.5), (17, 2.5), (21, 6), (22.5, 12)], "j")
    c.shade()
    for cx in (7, 11, 13, 17):                                         # four gonad rings
        c.ellipse(cx, 7.5, 1.6, 1.8, "z"); c.set(cx, 7.5, "j", lock=True)
    for x in range(2, 23, 3):
        c.set(x, 12, "J", lock=True)
    c.outline(); return c


def whaleshark():
    c = Canvas()
    c.poly([(2, 11), (0, 0.5), (3.5, 1), (7, 9.5)], "d")                 # upper tail lobe (bigger)
    c.poly([(2, 12), (0.5, 19), (4, 18), (7, 13)], "d")                  # lower tail lobe
    c.rect(4, 10, 7, 13, "d")                                            # tail stalk
    c.poly([(9, 7), (12, 3), (14, 7)], "d")                              # dorsal fin
    c.poly([(5, 10), (16, 6), (22, 8), (23, 13), (21, 16), (12, 17), (5, 13)], "d")
    c.poly([(12, 15), (15, 15), (11, 20)], "d")                          # pectoral fin
    c.shade()
    c.poly([(6, 13), (21, 14), (21, 16), (12, 17), (6, 14)], "g")        # pale belly
    for (x, y) in [(8, 9), (11, 8), (14, 8), (17, 8), (20, 9), (9, 11), (12, 10), (15, 10), (18, 11),
                   (7, 11), (10, 12), (13, 12), (16, 12), (19, 13), (21, 11), (2, 3), (4, 7), (3, 16)]:
        c.set(x, y, "w", lock=True)
    c.line(19, 14, 23, 14, "k", lock=True)                              # wide mouth
    c.set(20, 10, "k", lock=True)
    c.outline(); return c

def clownfish():
    c = Canvas()
    c.poly([(2, 8), (6, 12), (2, 16)], "O")                              # tail
    c.ellipse(9, 6.5, 4, 2, "O")                                         # dorsal fin
    c.ellipse(12.5, 12, 8.5, 6, "O")
    c.ellipse(11, 18, 2.5, 1.6, "O")                                     # pelvic fin
    c.shade()
    for x, top, bot in [(17, 7, 17), (11, 6, 18), (5, 9, 15)]:
        c.line(x, top, x, bot, "w", 2.2, lock=True)
        c.line(x - 1.5, top, x - 1.5, bot, "k", 1, lock=True); c.line(x + 1.5, top, x + 1.5, bot, "k", 1, lock=True)
    for (x, y) in [(2, 8), (2, 16)]:
        c.set(x, y, "k", lock=True)
    c.rect(19, 10, 20, 11, "w"); c.set(20, 11, "k", lock=True)
    c.set(21, 13, "!", lock=True)
    c.outline(); return c


def pufferfish():
    c = Canvas()
    c.poly([(1, 9), (5, 12), (1, 15)], "a")                              # tail
    c.ellipse(12.5, 12, 8.5, 8.5, "a")
    c.shade()
    c.ellipse(13, 16.5, 6, 3.5, "#")                                     # pale belly
    for ang in range(0, 360, 30):
        r = math.radians(ang)
        c.line(12.5 + 8.6 * math.cos(r), 12 + 8.6 * math.sin(r), 12.5 + 10.4 * math.cos(r), 12 + 10.4 * math.sin(r), "A", 1, lock=True)
    for (x, y) in [(9, 7), (12, 6), (15, 7), (8, 10), (11, 9), (14, 10)]:
        c.set(x, y, "A", lock=True)
    c.rect(16, 9, 18, 11, "w"); c.rect(17, 10, 18, 11, "k")
    c.line(19, 14, 21, 14, "U", lock=True)                               # mouth
    c.ellipse(10, 14, 2, 1.4, "A")                                       # fin
    c.outline(); return c


def anglerfish():
    c = Canvas()
    c.poly([(1, 10), (5, 14), (1, 18)], "E")                             # tail
    c.ellipse(12, 14.5, 9, 7, "E")
    c.path([(12, 8), (11, 4), (14, 2), (17, 4)], "e", 1)                  # illicium
    c.shade()
    c.ellipse(18, 4.5, 1.8, 1.8, "l"); c.set(18, 4, "w", lock=True)      # glowing lure
    c.poly([(13, 13), (22, 11), (22, 19), (13, 17)], "k")                # gaping mouth
    for x in range(14, 22, 2):
        c.set(x, 13 - (x - 14) // 4, "w", lock=True); c.set(x + 1, 17 + (x - 14) // 4, "w", lock=True)
    c.rect(15, 9, 16, 10, "l"); c.set(16, 10, "k", lock=True)
    c.ellipse(8, 17, 2, 1.4, "$")
    c.outline(); return c


def seaturtle():
    """Tortoise seen from the side, facing right (keeps the old 'seaturtle' slot's place)."""
    c = Canvas()
    c.blob([(16, 14, 1.8), (19, 12.5, 1.9)], "c")                         # neck
    c.ellipse(21, 12, 2.4, 2.1, "c")                                      # head
    c.poly([(3, 15), (1, 17), (4, 16.5)], "c")                            # tail
    c.ellipse(11, 16, 8, 10, "|")                                         # tall domed shell...
    c.rect(0, 16, N - 1, N - 1, ".")                                      # ...cut flat at the bottom
    c.rect(5, 16, 7, 19, "c"); c.rect(14, 16, 16, 19, "c")               # stumpy legs
    c.shade()
    c.line(3, 15, 19, 15, ",", lock=True)                                 # shell rim
    for (a, b) in [((8, 7), (8, 15)), ((14, 7), (14, 15)), ((4, 11), (18, 11)), ((8, 7), (14, 7))]:
        c.line(a[0], a[1], b[0], b[1], ",", lock=True)                    # plates
    for (x, y) in [(11, 8), (10, 9), (6, 9), (16, 9), (11, 13), (6, 13), (16, 13)]:
        c.set(x, y, "/", lock=True)                                       # plate highlights
    for x in (5, 7, 14, 16):
        c.set(x, 19, "C", lock=True)                                      # toes
    c.set(22, 11, "k", lock=True)                                         # eye
    c.set(23, 13, "C", lock=True)                                         # mouth
    c.outline(); return c

def seahorse():
    c = Canvas()
    body = [(12, 5, 3.0), (13, 9, 2.8), (12.5, 13, 3.0), (11.5, 16, 2.4)]
    c.blob(body, "Z")
    tail = [(11.5, 16, 2.2), (11, 19, 1.6), (12, 21.5, 1.3), (14.5, 22.2, 1.1),   # down, then curling forward
            (16.5, 21, 1.0), (16.5, 19, 0.9), (15, 18.2, 0.8)]
    c.blob(tail, "Z")
    c.line(14, 5, 18.5, 6.5, "Z", 2.0)                                   # snout
    c.poly([(9, 2), (11, 0.5), (12, 3)], "Z")                             # crown
    c.poly([(9, 11), (5.5, 12), (9, 15)], "&")                            # dorsal fin
    c.shade()
    for y in range(7, 17, 2):
        c.line(11.5, y, 14, y, "%", lock=True)                           # body ridges
    for (x, y) in [(11, 19), (12, 21), (14, 22), (16, 20)]:
        c.set(x, y, "%", lock=True)                                      # tail ridges
    c.rect(12, 4, 13, 5, "w"); c.set(13, 5, "k", lock=True)
    c.outline(); return c

def nudibranch():
    """Leaf sheep (Costasiella), a sap-sucking sacoglossan sea slug, side view facing right."""
    c = Canvas()
    c.ellipse(11, 19, 9.5, 2.3, "x")                                      # pale translucent foot
    leaves = [(5.5, 11, 1.7), (8.5, 10, 1.8), (11.5, 10, 1.8), (14.5, 11, 1.7),   # back row
              (4, 15, 1.9), (7, 14, 2.0), (10, 13.5, 2.1), (13, 14, 2.0), (16, 15, 1.8)]  # front row
    for (cx, cy, r) in leaves:                                            # each ceras: filled leaf with a dark rim
        c.ellipse(cx, cy, r, r * 1.25, "v")
        for y in range(N):
            for x in range(N):
                d = ((x - cx) / r) ** 2 + ((y - cy) / (r * 1.25)) ** 2
                if 0.7 < d <= 1.0:
                    c.set(x, y, "V", lock=True)
    c.ellipse(19.5, 16, 3, 2.7, "w")                                      # pale "sheep" face
    c.line(18, 13.5, 17, 9, "Q", 1); c.line(21, 13.5, 22, 9, "Q", 1)     # thin rhinophores
    c.shade()
    for (cx, cy, r) in leaves:
        c.set(int(round(cx)), int(round(cy - r * 1.25 + 1)), "f", lock=True)   # yellow-white leaf tips
        c.set(int(round(cx)), int(round(cy)), "0", lock=True)                   # blue speckle
    c.set(17, 9, "w", lock=True); c.set(22, 9, "w", lock=True)            # white rhinophore tips
    c.set(19, 16, "k", lock=True); c.set(21, 16, "k", lock=True)          # two black eyes
    c.set(20, 18, "W", lock=True)                                         # little mouth
    c.outline(); return c

def moray():
    c = Canvas()
    body = [(2, 21, 1.0), (5, 20, 1.8), (9, 19, 2.4), (12, 16, 2.6), (11, 12, 2.6), (12, 8, 2.8), (15, 6, 3.0)]
    c.blob(body, "?")
    c.ellipse(17.5, 6.5, 4, 3.2, "?")                                    # head
    c.poly([(19, 7), (23, 5.5), (23, 10), (19, 9)], "?")                 # jaws
    c.line(3, 19, 9, 17, "?", 1)                                         # dorsal fin ridge
    c.shade()
    c.poly([(19, 7.5), (23, 7), (23, 9), (19, 8.5)], "k")                 # open mouth
    for (x, y) in [(20, 7), (22, 7), (21, 9), (23, 9)]:
        c.set(x, y, "w", lock=True)                                      # teeth
    c.rect(17, 4, 18, 5, "f"); c.set(18, 5, "k", lock=True)              # eye
    for (x, y) in [(13, 5), (15, 8), (11, 10), (13, 13), (10, 15), (12, 18), (8, 19), (6, 21), (16, 4)]:
        c.set(x, y, ";", lock=True)                                      # mottled spots
    c.outline(); return c


def seabunny():
    """Sea bunny (Jorunna parva) seen from the side, facing right."""
    c = Canvas()
    c.ellipse(12, 16, 10.5, 4.4, "w")                                     # long, low body
    for k in range(9):                                                    # fuzzy bumps along the top
        c.ellipse(3.5 + k * 2.1, 12 + abs(k - 4) * 0.3, 1.0, 1.0, "w")
    c.line(16, 12, 15.5, 6, "w", 1.8)                                     # rhinophore behind
    c.line(20, 12, 20.5, 6, "w", 1.8)                                     # rhinophore in front
    for (x1, y1) in [(3, 8), (6, 6), (9, 6), (12, 8)]:                    # gill plume: separate branches
        c.line(7.5, 12, x1, y1, "w", 1)
    c.shade()
    for y in range(N):                                                    # black tips on the rhinophores
        for x in range(14, 23):
            if y <= 7 and c.get(x, y) in ("w", "W"):
                c.set(x, y, "k", lock=True)
    for (x, y) in [(3, 8), (6, 6), (9, 6), (12, 8), (4, 8), (6, 7), (9, 7), (11, 8)]:
        c.set(x, y, "G", lock=True)                                       # dark-tipped gill branches
    for (x, y) in [(5, 15), (9, 14), (13, 15), (17, 15), (7, 18), (11, 18), (15, 18), (19, 16), (21, 14)]:
        c.set(x, y, "y", lock=True)                                       # pale yellow speckles
    for (x, y) in [(8, 16), (12, 17), (16, 17), (4, 17), (20, 18)]:
        c.set(x, y, "G", lock=True)                                       # tiny dark specks
    c.outline(); return c

def seapig():
    """Sea pig (Scotoplanes), a deep-sea sea cucumber, side view facing right."""
    c = Canvas()
    for x in (5, 8, 11, 14, 17):
        c.line(x, 15, x - 0.5, 19.5, "j", 1.8)                            # tube-foot legs
    c.line(17, 9, 18, 3.5, "j", 1.6); c.line(19.5, 10, 21.5, 5, "j", 1.6)  # papillae ("antennae")
    c.ellipse(12, 12.5, 10, 5, "j")                                       # plump body
    c.ellipse(20.5, 13, 2.4, 2.6, "j")                                    # rounded front
    c.shade()
    for (x, y) in [(6, 10), (10, 9), (14, 10), (8, 13), (12, 12), (16, 13)]:
        c.set(x, y, "9", lock=True)                                       # translucent shine
    c.set(21, 12, "z", lock=True); c.set(22, 14, "z", lock=True)          # mouth tentacle hints
    c.outline(); return c


def fruitbat():
    """Fruit bat (flying fox), wings spread, front view."""
    c = Canvas()
    c.poly([(11, 9), (1, 4), (0, 12), (3, 11), (4, 16), (7, 13), (9, 17), (11, 15)], "]")   # left wing (dark)
    c.poly([(13, 9), (23, 4), (24, 12), (21, 11), (20, 16), (17, 13), (15, 17), (13, 15)], "]")  # right wing
    c.ellipse(12, 13, 3, 5, "u")                                          # body
    c.ellipse(12, 6.5, 2.8, 2.6, "u")                                     # head
    c.poly([(9.5, 5), (9.5, 1.5), (11.5, 4.5)], "u"); c.poly([(14.5, 5), (14.5, 1.5), (12.5, 4.5)], "u")  # ears
    c.shade()
    for (a, b) in [((10, 9), (1, 5)), ((10, 10), (3, 11)), ((10, 11), (7, 13)),
                   ((14, 9), (23, 5)), ((14, 10), (21, 11)), ((14, 11), (17, 13))]:
        c.line(a[0], a[1], b[0], b[1], "{", lock=True)                    # wing bones (lighter)
    c.set(11, 6, "k", lock=True); c.set(13, 6, "k", lock=True)            # eyes
    c.set(12, 8, "U", lock=True)                                          # snout
    c.set(11, 18, "U", lock=True); c.set(13, 18, "U", lock=True)          # feet
    c.outline(); return c


def kangaroo():
    """Kangaroo standing, side view facing right."""
    c = Canvas()
    c.blob([(10, 18, 1.4), (5, 20, 1.2), (1, 21, 0.9)], "b")              # long tail
    c.ellipse(11, 15.5, 4, 4.5, "b")                                      # haunch
    c.blob([(11.5, 13, 3.2), (14, 8.5, 2.2)], "b")                        # body and chest
    c.ellipse(16, 5.5, 2.6, 2.1, "b")                                     # head
    c.ellipse(18.6, 6.4, 1.8, 1.2, "b")                                   # muzzle
    c.poly([(14, 4), (13.5, 0.5), (15.5, 3.5)], "b")                      # ears
    c.poly([(15.5, 4), (16, 0.5), (17, 3.8)], "b")
    c.line(15, 10, 17, 12.5, "b", 1.1)                                    # small arm
    c.poly([(9, 18), (14, 21.5), (18, 21.5), (18, 22.5), (9, 22.5)], "b") # big hind foot
    c.shade()
    c.blob([(13, 10, 1.2), (12.5, 15, 1.4)], "n")                         # pale belly
    c.set(16, 5, "k", lock=True); c.set(20, 6, "k", lock=True)            # eye, nose
    c.set(14, 2, "B", lock=True); c.set(16, 2, "B", lock=True)            # inner ears
    c.outline(); return c


def penguin():
    """Penguin standing, three-quarter side view facing right."""
    c = Canvas()
    c.ellipse(11.5, 14, 6.5, 8, "E")                                      # body
    c.ellipse(13, 5.5, 3.6, 3.4, "E")                                     # head
    c.poly([(6, 11), (3, 18), (6.5, 17)], "E")                            # flipper
    c.poly([(16, 5), (20.5, 6.2), (16, 7)], "O")                          # beak
    c.shade()
    c.ellipse(13.5, 15, 4, 6.4, "w")                                      # white belly
    c.ellipse(15, 8.5, 1.8, 1.6, "f")                                     # yellow neck patch
    c.set(14, 4, "w", lock=True); c.set(15, 4, "k", lock=True)            # eye
    for (x0, x1) in [(8, 11), (13, 16)]:
        c.rect(x0, 21, x1, 22, "O")                                       # orange feet
    c.outline(); return c


def ladybird():
    """Ladybird beetle seen from above."""
    c = Canvas()
    for (x0, y0, x1, y1) in [(7, 9, 3, 7), (6, 13, 2, 13), (7, 17, 3, 20), (17, 9, 21, 7), (18, 13, 22, 13), (17, 17, 21, 20)]:
        c.line(x0, y0, x1, y1, "k", 1, lock=True)                         # legs
    c.line(10, 4, 8, 1, "k", lock=True); c.line(14, 4, 16, 1, "k", lock=True)   # antennae
    c.ellipse(12, 5.5, 3.6, 2.6, "Q")                                     # head
    c.ellipse(12, 14, 8, 8.5, "r")                                        # red wing cases
    c.shade()
    c.line(12, 7, 12, 22, "k", lock=True)                                 # split between wing cases
    c.rect(9, 6, 15, 7, "Q")                                              # pronotum
    c.set(10, 5, "w", lock=True); c.set(14, 5, "w", lock=True)            # white head spots
    for (x, y) in [(8, 10), (15, 10), (6, 15), (17, 15), (9, 18), (14, 18)]:
        c.rect(x, y, x + 1, y + 1, "k")                                   # round 2x2 black spots
    c.set(8, 9, "4", lock=True); c.set(15, 9, "4", lock=True)             # shine
    c.outline(); return c


def seal():
    """Harbor seal resting on its belly, side view facing right."""
    c = Canvas()
    c.poly([(4, 15), (0, 12.5), (0.5, 19.5), (4, 18)], "q")               # rear flippers
    c.ellipse(11, 16, 8.5, 4.2, "q")                                      # plump body
    c.ellipse(18.5, 12.5, 4, 3.6, "q")                                    # round head, slightly raised
    c.ellipse(21.8, 13.8, 1.8, 1.3, "q")                                  # short snout
    c.shade()
    c.poly([(13, 18), (17, 21.5), (14.5, 21.5), (11.5, 19)], "-")         # front flipper
    c.line(5, 19, 16, 19.5, "~", lock=True)                               # pale belly
    for (x, y) in [(6, 14), (9, 13), (12, 14), (8, 16), (14, 13), (11, 17), (16, 15), (5, 16)]:
        c.set(x, y, "-", lock=True)                                       # spots
    c.rect(19, 11, 20, 12, "k"); c.set(19, 11, "w", lock=True)            # big dark eye
    c.locked.update({(20, 11), (19, 12), (20, 12)})
    c.set(23, 13, "k", lock=True)                                         # nose
    c.set(21, 15, "-", lock=True); c.set(22, 15, "-", lock=True)          # whisker dots
    c.outline(); return c


def luna():
    """Luna moth seen from above: pale green wings, long hindwing tails, eyespots."""
    c = Canvas()
    for side in (-1, 1):
        m = lambda x: 12 + side * (12 - x)                                # mirror helper
        c.poly([(m(11.5), 7.5), (m(1.5), 3), (m(1), 6.5), (m(3), 11), (m(11.5), 12)], "x")          # forewing
        c.poly([(m(11.5), 11.5), (m(4), 11.5), (m(3), 15), (m(5), 18.5), (m(6.5), 23.5),
                (m(8), 20.5), (m(10.5), 17)], "x")                        # hindwing with long tail
    c.shade()
    for y in range(N):                                                    # soft shading along the wing edges
        for x in range(N):
            if c.get(x, y) == "x" and (c.get(x, y + 1) == "." or c.get(x + (1 if x > 12 else -1), y) == "."):
                c.set(x, y, "v", lock=True)
    for side in (-1, 1):
        m = lambda x: 12 + side * (12 - x)
        c.line(m(11), 7.5, m(1.5), 3.2, "M", lock=True)                   # maroon leading edge
        for (ex, ey, r) in [(6.5, 8, 1.3), (6.5, 15, 1.5)]:              # eyespots
            for y in range(N):
                for x in range(N):
                    d = ((x - m(ex)) / r) ** 2 + ((y - ey) / r) ** 2
                    if d <= 1:
                        c.set(x, y, "f" if d > 0.35 else "B", lock=True)
    c.ellipse(12, 12.5, 1.0, 6, "w")                                      # fuzzy white body
    c.ellipse(12, 6, 1.5, 1.3, "w")                                       # head
    for (x, y) in [(11, 9), (13, 11), (11, 14), (13, 16)]:
        c.set(x, y, "g", lock=True)                                       # fuzz texture
    c.line(11.5, 5, 8.5, 0.5, "Y", 1.4, lock=True); c.line(12.5, 5, 15.5, 0.5, "Y", 1.4, lock=True)   # feathery antennae
    c.outline(); return c


BUILDERS = [("sponge", sponge), ("worm", worm), ("snail", snail), ("octopus", octopus), ("crab", crab),
            ("lunamoth", luna), ("fish", butterflyfish), ("seastar", seastar), ("owl", owl),
            ("seabunny", seabunny), ("seagull", seagull), ("jellyfish", moonjelly),
            ("whaleshark", whaleshark), ("clownfish", clownfish), ("pufferfish", pufferfish),
            ("anglerfish", anglerfish), ("seaturtle", seaturtle), ("seahorse", seahorse),
            ("leafslug", nudibranch), ("seal", seal),
            ("seapig", seapig), ("fruitbat", fruitbat), ("kangaroo", kangaroo), ("penguin", penguin), ("ladybird", ladybird)]

NAMES = {"sponge": "sponge", "worm": "worm", "snail": "snail", "octopus": "octopus",
         "crab": "crab", "lunamoth": "luna moth", "fish": "butterflyfish", "seastar": "sea star",
         "owl": "owl", "seabunny": "sea bunny", "seagull": "seagull", "jellyfish": "moon jelly",
         "whaleshark": "whale shark", "clownfish": "clownfish", "pufferfish": "pufferfish",
         "anglerfish": "anglerfish", "seaturtle": "tortoise", "seahorse": "seahorse",
         "leafslug": "leaf sheep slug", "seal": "seal",
         "seapig": "sea pig", "fruitbat": "fruit bat", "kangaroo": "kangaroo", "penguin": "penguin", "ladybird": "ladybird beetle"}


def render(grid, scale):
    h, w = len(grid), len(grid[0])
    img = Image.new("RGBA", (w * scale, h * scale), (35, 48, 102, 255))
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch != ".":
                img.paste(ImageColor.getrgb(PAL.get(ch, "#ff00ff")), (x * scale, y * scale, (x + 1) * scale, (y + 1) * scale))
    return img


def build():
    return {k: f().rows() for k, f in BUILDERS}


def sheet(sprites, path, scale=5, cols=10):
    cell = N * scale + 14
    keys = list(sprites)
    img = Image.new("RGBA", (cols * cell, ((len(keys) + cols - 1) // cols) * cell), (35, 48, 102, 255))
    for i, k in enumerate(keys):
        img.paste(render(sprites[k], scale), ((i % cols) * cell + 7, (i // cols) * cell + 7))
    img.save(path)


if __name__ == "__main__":
    sprites = build()
    bad = [(k, ch) for k, g in sprites.items() for r in g for ch in r if ch != "." and ch not in PAL]
    assert not bad, bad
    sheet(sprites, "sprites_preview.png")
    if len(sys.argv) > 1:
        # Hearts and the big jellyfish keep their own colour letters so they
        # never clash with the animals' palette.
        old = json.loads(open(sys.argv[1]).read().split("=", 1)[1].rstrip().rstrip(";"))
        remap = lambda grid: ["".join({"h": "<", "H": ">", "e": "^"}.get(ch, ch) for ch in row) for row in grid]
        pal = dict(PAL)
        pal.update({"<": "#ef3e36", ">": "#ffb0a8", "^": "#333c57", "(": "#6fc3ff"})
        heart = old["heart"] if any("<" in r for r in old["heart"]) else remap(old["heart"])
        heart_empty = old["heartEmpty"] if any("^" in r for r in old["heartEmpty"]) else remap(old["heartEmpty"])
        out = {"palette": pal, "organisms": sprites, "heart": heart, "heartEmpty": heart_empty,
               "jellyBell": old["jellyBell"], "names": NAMES, "size": N}
        js = ("// Pixel-art sprites for Jellyfish Zap. Each sprite is a grid of\n"
              "// characters; every character is one pixel coloured from PALETTE\n"
              "// ('.' is transparent). Organisms are 24x24, drawn by sprites24.py.\n"
              "window.JZ_SPRITES = " + json.dumps(out, indent=1) + ";\n")
        open(sys.argv[1], "w").write(js)
    print("ok", len(sprites))
