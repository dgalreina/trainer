"""Genera el logo de Élite Trainer: un horizonte de ondas (verde azulado arriba, salmón abajo), sin letra.

    python apps/mobile/scripts/generate-logo.py

Escribe los SVG en apps/mobile/assets/branding y los PNG (renderizados con Chrome) donde los
necesita la PWA y la app. Se puede repetir: sobrescribe todo.
"""
import math
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # apps/mobile
BRANDING = os.path.join(ROOT, "assets", "branding")
TMP = tempfile.gettempdir()
# Chrome solo se usa para convertir el SVG a PNG. Se puede fijar con la variable CHROME.
CHROME = os.environ.get("CHROME") or next(
    (
        p
        for p in (
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            "/usr/bin/google-chrome",
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        )
        if os.path.exists(p)
    ),
    None,
)
if CHROME is None:
    raise SystemExit("No encuentro Chrome: indica su ruta en la variable CHROME")
os.makedirs(BRANDING, exist_ok=True)

# El horizonte, a media altura. Cada lado tiene cinco ondas planas de una sola familia de color, pequeñas y claras
# junto al horizonte y más grandes e intensas hacia los bordes (perspectiva). Pocos colores a propósito: con azul
# fuerte, amarillo y rosa a la vez parecía una bandera.
HORIZON = 512

# (y_base, amplitud, ciclos, fase, color), del horizonte hacia fuera.
SKY = [
    (496, 7, 3.1, 2.2, "#CAEEE3"),
    (456, 16, 2.2, 5.1, "#A6E2DB"),
    (380, 31, 1.55, 2.6, "#8FD9D6"),
    (276, 50, 1.1, 0.3, "#7ACDD9"),
    (150, 66, 0.8, 4.0, "#63BACF"),
]
GROUND = [
    (528, 7, 3.4, 0.4, "#FFD9B1"),
    (566, 17, 2.3, 2.9, "#FFBEA4"),
    (642, 33, 1.6, 0.9, "#FFA597"),
    (746, 52, 1.15, 3.9, "#FF918B"),
    (874, 68, 0.85, 1.2, "#F77884"),
]


def wave_path(base, amp, cycles, phase, edge, left=-8, right=1032):
    """Área entre una curva suave y `edge` (por encima del icono en el cielo, por debajo en el suelo)."""
    pts = []
    for x in range(left, right + 1, 4):
        t = x / 1024 * math.tau * cycles + phase
        pts.append(f"{x},{base + amp * (math.sin(t) + 0.12 * math.sin(t * 1.7 + 1)):.1f}")
    return f"M{left},{edge} L" + " L".join(pts) + f" L{right},{edge} Z"


def logo_svg(mark_scale=1.0, waves=True, mark=False, shadow=True, width=1024, height=1024, rounded=0):
    """mark_scale < 1 deja más margen alrededor de la É. `width`/`height` mayores que 1024:1024 enseñan más paisaje
    a los lados (la imagen del enlace); `rounded` redondea las esquinas (pantalla de arranque)."""
    view_w = round(1024 * width / height)
    x0 = (1024 - view_w) // 2
    background = ""
    if waves:
        background = f'''<rect x="{x0}" width="{view_w}" height="{HORIZON}" fill="{SKY[0][4]}"/>
  <rect x="{x0}" y="{HORIZON}" width="{view_w}" height="{1024 - HORIZON}" fill="{GROUND[0][4]}"/>
''' + "\n".join(
            f'  <path d="{wave_path(base, amp, cycles, phase, edge, x0 - 8, x0 + view_w + 8)}" fill="{color}"/>'
            for layers, edge in ((SKY, -20), (GROUND, 1044))
            for base, amp, cycles, phase, color in layers
        )
    letter = ""
    if mark:
        flt = ' filter="url(#shadow)"' if shadow else ""
        letter = f'''<g transform="translate(512 492) scale({mark_scale}) translate(-512 -512)"{flt}
     fill="none" stroke="#FFFFFF" stroke-width="82" stroke-linecap="round" stroke-linejoin="round">
    <!-- E: un solo trazo redondeado, con la barra del medio más corta -->
    <path d="M652 372 H388 V722 H652"/>
    <path d="M388 547 H596"/>
    <!-- Acento de la É -->
    <path d="M472 262 L586 214" stroke-width="68"/>
  </g>'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} 0 {view_w} 1024" width="{width}" height="{height}">
  <defs>
    <!-- Región fija (no relativa al trazo): si no, la sombra se recorta y deja un borde visible. -->
    <filter id="shadow" filterUnits="userSpaceOnUse" x="100" y="0" width="850" height="950">
      <feDropShadow dx="0" dy="16" stdDeviation="20" flood-color="#2F6F68" flood-opacity="0.32"/>
    </filter>
    <clipPath id="corners"><rect x="{x0}" width="{view_w}" height="1024" rx="{rounded}"/></clipPath>
  </defs>
  <g clip-path="url(#corners)">
  {background}
  {letter}
  </g>
</svg>
'''


def write(path, text):
    with open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(text)


write(os.path.join(BRANDING, "logo.svg"), logo_svg(1.0))
write(os.path.join(BRANDING, "logo-maskable.svg"), logo_svg(0.78))


def render(svg, width, height, out_path):
    """Renderiza el SVG a PNG con Chrome (con fondo transparente donde no se pinta nada)."""
    html = (
        "<!doctype html><meta charset=utf-8>"
        "<style>html,body{margin:0;padding:0;background:transparent}svg{display:block;width:%dpx;height:%dpx}</style>%s"
        % (width, height, svg)
    )
    page = os.path.join(TMP, f"logo-{width}x{height}.html")
    write(page, html)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    subprocess.run(
        [
            CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000",
            "--force-device-scale-factor=1", f"--window-size={width},{height}",
            f"--screenshot={out_path}", "file:///" + page.replace("\\", "/"),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    print(f"{width:>5} x {height:<5} -> {os.path.relpath(out_path, ROOT)}")


PUBLIC = os.path.join(ROOT, "public")
IMAGES = os.path.join(ROOT, "assets", "images")

full = logo_svg(1.0)
# Web (PWA), favicon e icono de la app (el que verá la App Store).
render(full, 1024, 1024, os.path.join(IMAGES, "icon.png"))
render(full, 512, 512, os.path.join(PUBLIC, "icon-512.png"))
render(full, 192, 192, os.path.join(PUBLIC, "icon-192.png"))
render(full, 180, 180, os.path.join(PUBLIC, "apple-touch-icon.png"))
render(full, 48, 48, os.path.join(IMAGES, "favicon.png"))
render(logo_svg(0.78), 512, 512, os.path.join(PUBLIC, "icon-maskable-512.png"))
# La imagen que sale al mandar el enlace de la web.
render(logo_svg(1.0, width=1200, height=630), 1200, 630, os.path.join(PUBLIC, "og-image.png"))
# Pantalla de arranque nativa e icono adaptable de Android (fondo, É y É para el tema monocromo).
render(logo_svg(1.0, rounded=230), 1024, 1024, os.path.join(IMAGES, "splash-icon.png"))
render(logo_svg(), 1024, 1024, os.path.join(IMAGES, "android-icon-background.png"))
render(logo_svg(0.72, waves=False, mark=True), 1024, 1024, os.path.join(IMAGES, "android-icon-foreground.png"))
render(logo_svg(0.72, waves=False, mark=True, shadow=False), 1024, 1024, os.path.join(IMAGES, "android-icon-monochrome.png"))
print("listo")
