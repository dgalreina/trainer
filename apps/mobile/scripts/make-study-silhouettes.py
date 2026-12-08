"""Genera las siluetas punteadas del encuadre de «Estudio» a partir de los dibujos de ejemplo (`assets/study/*.webp`).

De cada dibujo se toma la figura (lo no transparente), se ensancha un poco (la silueta es holgada: es una referencia, no
una talla), se saca su contorno y se escribe como trazado SVG en `src/lib/study-silhouettes.ts`, en un marco de 72×160 (la proporción `STUDY_FRAME_RATIO`).
Volver a pasarlo si cambian los dibujos. Necesita ffmpeg.
"""

import math
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "study"
OUTPUT = ROOT / "src" / "lib" / "study-silhouettes.ts"
WIDTH, HEIGHT = 360, 540
PAD = 30
# Cuánto se ensancha la figura (px del dibujo): más a los lados que arriba y abajo.
GROW_X, GROW_Y = 11, 6
# Dónde quedan la cabeza y los pies dentro del marco de 72×160, y el ancho máximo (los codos, casi en los bordes).
TOP, BOTTOM, MAX_WIDTH = 7.0, 154.0, 70.0
# Huecos (entre brazo y cuerpo, entre piernas) más pequeños que esto no se dibujan (px²).
MIN_HOLE = 500


def alpha(path: pathlib.Path) -> bytes:
    return subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-vf", f"scale={WIDTH}:{HEIGHT}", "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
        check=True,
        capture_output=True,
        stdin=subprocess.DEVNULL,
    ).stdout[3::4]


def grown(mask: bytes) -> list[bytearray]:
    w, h = WIDTH + 2 * PAD, HEIGHT + 2 * PAD
    grid = [bytearray(w) for _ in range(h)]
    spans = [(dy, int(GROW_X * math.sqrt(max(0.0, 1 - (dy / GROW_Y) ** 2)))) for dy in range(-GROW_Y, GROW_Y + 1)]
    for y in range(HEIGHT):
        row = mask[y * WIDTH : (y + 1) * WIDTH]
        for x in range(WIDTH):
            if row[x] > 128:
                for dy, dx in spans:
                    grid[y + PAD + dy][x + PAD - dx : x + PAD + dx + 1] = b"\x01" * (2 * dx + 1)
    return grid


def contours(grid: list[bytearray]) -> list[list[tuple[float, float]]]:
    """Marching squares: los bordes de lo relleno, como polígonos cerrados."""
    table = {
        1: [("l", "t")], 2: [("t", "r")], 3: [("l", "r")], 4: [("r", "b")], 5: [("l", "t"), ("r", "b")],
        6: [("t", "b")], 7: [("l", "b")], 8: [("b", "l")], 9: [("b", "t")], 10: [("t", "r"), ("b", "l")],
        11: [("b", "r")], 12: [("r", "l")], 13: [("r", "t")], 14: [("t", "l")],
    }
    step: dict[tuple[float, float], tuple[float, float]] = {}
    for y in range(len(grid) - 1):
        for x in range(len(grid[0]) - 1):
            case = grid[y][x] | grid[y][x + 1] << 1 | grid[y + 1][x + 1] << 2 | grid[y + 1][x] << 3
            if case in table:
                mid = {"t": (x + 0.5, y), "r": (x + 1, y + 0.5), "b": (x + 0.5, y + 1), "l": (x, y + 0.5)}
                for start, end in table[case]:
                    step[mid[start]] = mid[end]
    loops = []
    while step:
        start, point = step.popitem()
        loop = [start]
        while point != start and point in step:
            loop.append(point)
            point = step.pop(point)
        loops.append(loop)
    return loops


def area(loop) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(loop, loop[1:] + loop[:1]))) / 2


def smoothed(loop, window: int = 6):
    n = len(loop)
    return [
        (
            sum(loop[(i + k) % n][0] for k in range(-window, window + 1)) / (2 * window + 1),
            sum(loop[(i + k) % n][1] for k in range(-window, window + 1)) / (2 * window + 1),
        )
        for i in range(n)
    ]


def simplified(points, tolerance: float):
    """Douglas-Peucker: quita los puntos que casi no cambian la forma."""
    if len(points) < 3:
        return points
    (ax, ay), (bx, by) = points[0], points[-1]
    length = math.hypot(bx - ax, by - ay)
    far, index = 0.0, 0
    for i, (px, py) in enumerate(points[1:-1], 1):
        d = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length if length else math.hypot(px - ax, py - ay)
        if d > far:
            far, index = d, i
    if far <= tolerance:
        return [points[0], points[-1]]
    return simplified(points[: index + 1], tolerance)[:-1] + simplified(points[index:], tolerance)


def curve(points) -> str:
    """Curvas suaves que pasan por los puntos (Catmull-Rom pasado a Bézier)."""
    n = len(points)
    fmt = lambda p: f"{p[0]:.1f} {p[1]:.1f}"
    out = [f"M{fmt(points[0])}"]
    for i in range(n):
        p0, p1, p2, p3 = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append(f"C{fmt(c1)} {fmt(c2)} {fmt(p2)}")
    return "".join(out) + "Z"


def silhouette(path: pathlib.Path) -> str:
    loops = sorted(contours(grown(alpha(path))), key=area, reverse=True)
    outer = loops[0]
    xs, ys = [p[0] for p in outer], [p[1] for p in outer]
    scale = min((BOTTOM - TOP) / (max(ys) - min(ys)), MAX_WIDTH / (max(xs) - min(xs)))
    center = (min(xs) + max(xs)) / 2
    place = lambda p: (36 + (p[0] - center) * scale, TOP + (p[1] - min(ys)) * scale)
    paths = []
    for loop in [outer] + [hole for hole in loops[1:] if area(hole) >= MIN_HOLE]:
        points = smoothed(loop)
        half = len(points) // 2
        points = simplified(points[: half + 1], 2.0)[:-1] + simplified(points[half:] + points[:1], 2.0)[:-1]
        paths.append(curve([place(p) for p in points]))
    return "".join(paths)


def main() -> None:
    lines = [
        "// Generado por `scripts/make-study-silhouettes.py` a partir de los dibujos de `assets/study`. No editar a mano.",
        "",
        "/** Trazado SVG de cada silueta, en un marco de 72×160. */",
        "export const STUDY_SILHOUETTES: Record<string, string> = {",
    ]
    for image in sorted(IMAGES.glob("*.webp")):
        lines.append(f"  {image.stem}: '{silhouette(image)}',")
        print(image.stem)
    lines.append("};")
    OUTPUT.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
