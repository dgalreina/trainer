"""Quita el fondo casi blanco a las ilustraciones de ejercicios (`assets/exercises/*.webp`) y lo deja transparente.

Hace falta porque en el iPhone no funcionó mezclar el fondo con el color de la tarjeta desde el navegador. Se quita por
color: de 244 sobre 255 en adelante (en el canal más oscuro) es transparente, hasta 234 es opaco y en medio, gradual. Así
desaparecen también los huecos encerrados (entre las barras de una máquina). Lo muy blanco del dibujo (unas zapatillas)
queda medio transparente, que sobre una tarjeta casi blanca se ve igual.

Pasarlo a cada ilustración nueva antes de guardarla. Las que ya son transparentes se saltan. Necesita ffmpeg.
"""

import pathlib
import subprocess
import sys

FOLDER = pathlib.Path(__file__).resolve().parent.parent / "assets" / "exercises"
CLEAR_FROM = 244
SOLID_UNTIL = 234
QUALITY = 82


def run(*args: str) -> str:
    return subprocess.run(args, check=True, capture_output=True, text=True, stdin=subprocess.DEVNULL).stdout


def has_alpha(path: pathlib.Path) -> bool:
    pix = run("ffprobe", "-v", "error", "-show_entries", "stream=pix_fmt", "-of", "csv=p=0", str(path)).strip()
    return pix.startswith("yuva") or "rgba" in pix or "argb" in pix


def make_transparent(path: pathlib.Path) -> None:
    alpha = f"255*clip(({CLEAR_FROM}-min(r(X,Y),min(g(X,Y),b(X,Y))))/{CLEAR_FROM - SOLID_UNTIL},0,1)"
    out = path.with_name(path.stem + ".tmp.webp")
    run(
        "ffmpeg", "-v", "error", "-y", "-i", str(path),
        "-vf", f"format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='{alpha}',format=yuva420p",
        "-c:v", "libwebp", "-quality", str(QUALITY), str(out),
    )
    out.replace(path)


def main() -> None:
    files = [pathlib.Path(a).resolve() for a in sys.argv[1:]] or sorted(FOLDER.glob("*.webp"))
    done = 0
    for path in files:
        if has_alpha(path):
            continue
        make_transparent(path)
        done += 1
    print(f"{done} ilustraciones sin fondo; {len(files) - done} ya lo estaban")


if __name__ == "__main__":
    main()
