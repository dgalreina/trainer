// La pantalla de arranque de la web: un horizonte de ondas (como el icono), la É en el centro, que se desliza a la
// izquierda mientras salen las letras de «ÉLITE TRAINER». Va escrita en el propio HTML (`inject-pwa-head.mjs`), así que
// se ve antes de que cargue la app, y se anima solo con CSS (`transform` y `opacity`): no se traba mientras el móvil
// ejecuta el JavaScript. La app avisa de que ya está lista con `window.__splashDone()` (ver `src/lib/splash.ts`).

const W = 390; // ancho y alto de referencia del dibujo; se estira a la pantalla
const H = 844;
const HZ = H / 2;
const MARGIN = 220; // lo que sobresale cada onda por los lados, para poder desplazarse
const DRIFT_S = 8; // más de lo que puede durar la pantalla

const COLD = ["#CAEEE3", "#A6E2DB", "#8FD9D6", "#7ACDD9", "#63BACF"];
const WARM = ["#FFD9B1", "#FFBEA4", "#FFA597", "#FF918B", "#F77884"];
// (distancia al horizonte de 0 a 1, amplitud, ciclos): grandes y pequeñas alternadas.
const SPEC = [[0.03, 3, 2.2], [0.08, 13, 0.8], [0.17, 5, 1.9], [0.29, 28, 0.65], [0.43, 9, 1.6], [0.6, 38, 0.55], [0.8, 14, 1.3]];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function tone(list, p) {
  const x = p * (list.length - 1);
  const i = Math.min(list.length - 2, Math.floor(x));
  const a = hex(list[i]);
  const b = hex(list[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * (x - i)))})`;
}

// Azar con semilla fija: las ondas salen siempre iguales.
let seed = 57;
const rnd = (a, b) => {
  seed = (seed * 16807) % 2147483647;
  return a + ((b - a) * seed) / 2147483647;
};

/** Cada onda suma dos curvas de distinta longitud, para que ninguna se parezca a la de al lado. */
function layers(dir, colors) {
  return SPEC.map(([d, amp, cyc], i) => {
    const parts = [
      [amp, cyc * rnd(0.85, 1.15)],
      [amp * rnd(0.3, 0.5), cyc * rnd(1.55, 2.0)],
    ].map(([a, c]) => [a, c, rnd(0, 6.28), (rnd(0, 1) < 0.5 ? -1 : 1) * rnd(0.25, 0.6)]);
    return { y: HZ + dir * d * HZ, color: tone(colors, i / (SPEC.length - 1)), parts };
  });
}

function wave(layer, edge) {
  let d = `M${-MARGIN},${edge}`;
  for (let x = -MARGIN; x <= W + MARGIN; x += 6) {
    let y = layer.y;
    for (const [a, c, phase] of layer.parts) y += a * Math.sin((x / W) * Math.PI * 2 * c + phase);
    d += ` L${x},${y.toFixed(1)}`;
  }
  return `${d} L${W + MARGIN},${edge}Z`;
}

function wavesHtml() {
  const sky = layers(-1, COLD);
  const ground = layers(1, WARM);
  // El horizonte es otra onda más, bien marcada: con una junta recta se veía una raya en medio.
  ground[0] = { ...ground[0], y: HZ + 4, parts: [[11, 1.7, 1.1, 0.4], [2, 3.1, 4, -0.3]] };
  const width = W + 2 * MARGIN;
  const layer = (l, edge) => {
    const [, c, , speed] = l.parts[0];
    const move = ((((speed * W) / (Math.PI * 2 * c)) * DRIFT_S) / width) * 100;
    const clamped = Math.max(-(MARGIN / width) * 100, Math.min((MARGIN / width) * 100, move));
    return (
      `<div class="sw" style="--m:${clamped.toFixed(2)}%"><svg viewBox="${-MARGIN} 0 ${width} ${H}" preserveAspectRatio="none">` +
      `<path d="${wave(l, edge)}" fill="${l.color}"/></svg></div>`
    );
  };
  return sky.map((l) => layer(l, -10)).join("") + ground.map((l) => layer(l, H + 10)).join("");
}

// Letras de un solo trazo redondeado, de 100 de alto, como la É del logo: [ancho, trazo].
const LETTERS = {
  É: [56, "M56 0H0V100H56M0 50H44M17 -30L43 -44"],
  L: [42, "M0 0V100H42"],
  I: [0, "M0 0V100"],
  T: [52, "M0 0H52M26 0V100"],
  E: [48, "M48 0H0V100H48M0 50H39"],
  R: [48, "M0 100V0H26C55 0 55 52 26 52H0M23 52L48 100"],
  A: [58, "M0 100L29 0L58 100M11 68H47"],
  N: [50, "M0 100V0L50 100V0"],
};
const GAP = 32;
const SPACE = 68;
const STROKE = 19;
const PAD = 14;
// El despliegue: cuándo empieza, cuánto dura y con qué curva (la de un coseno, que arriba se deshace para saber
// cuándo le toca a cada letra).
const OPEN_DELAY = 0.45;
const OPEN_S = 0.8;
const EASE = "cubic-bezier(.37,0,.63,1)";

function textHtml() {
  let x = 0;
  const placed = [];
  for (const ch of "ÉLITE TRAINER") {
    if (ch === " ") {
      x += SPACE - GAP;
      continue;
    }
    placed.push({ ch, x });
    x += LETTERS[ch][0] + GAP;
  }
  const total = x - GAP;
  const pct = (v) => `${((v / total) * 100).toFixed(3)}%`;
  // La É sale en el centro y la palabra entera se va deslizando hacia la izquierda, sin parar, mientras las letras
  // aparecen una a una por la derecha: lo ya visible queda siempre centrado. Nada se mueve hacia la derecha.
  const first = LETTERS["É"][0];
  const letters = placed.map(({ ch, x: at }, i) => {
    const [w, d] = LETTERS[ch];
    const box = w + 2 * PAD;
    // Cada letra aparece cuando la palabra ya se ha apartado lo que ella ocupa (se deshace la curva del movimiento).
    const progress = (at + w - first) / (total - first);
    const appear = OPEN_DELAY + (Math.acos(1 - 2 * progress) / Math.PI) * OPEN_S - 0.04;
    return (
      `<div class="sl" style="${i === 0 ? "animation:none;" : `animation-delay:${appear.toFixed(3)}s;`}left:${pct(at - PAD)};width:${pct(box)}">` +
      `<svg viewBox="${-PAD} -60 ${box} 180"><path d="${d}"/></svg></div>`
    );
  });
  // Al empezar, la É (sola) en el centro: la palabra entera está desplazada a la derecha.
  const from = (((total - first) / 2 / total) * 100 - 50).toFixed(3);
  return `<div id="splash-text" style="--from:${from}%;aspect-ratio:${total}/100">${letters.join("")}</div>`;
}

const CSS = `
#splash{position:fixed;inset:0;z-index:2147483647;overflow:hidden;background:${COLD[0]};transition:opacity .35s ease}
#splash.out{opacity:0;pointer-events:none}
.sw{position:absolute;top:0;bottom:0;left:${(-(MARGIN / W) * 100).toFixed(2)}%;width:${(((W + 2 * MARGIN) / W) * 100).toFixed(2)}%;animation:splash-drift ${DRIFT_S}s linear both}
.sw svg{display:block;width:100%;height:100%}
@keyframes splash-drift{to{transform:translateX(var(--m))}}
#splash-text{position:absolute;left:50%;top:47%;width:min(77vw,380px);transform:translate(-50%,-50%);animation:splash-slide ${OPEN_S}s ${OPEN_DELAY}s ${EASE} both}
.sl{position:absolute;top:-60%;height:180%;animation:splash-in .1s linear both}
.sl svg{display:block;width:100%;height:100%;overflow:visible;fill:none;stroke:#fff;stroke-width:${STROKE};stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 4px 6px rgba(47,111,104,.32))}
@keyframes splash-in{from{opacity:0}}
@keyframes splash-slide{from{transform:translate(var(--from),-50%)}}
@media (prefers-reduced-motion:reduce){.sw,.sl,#splash-text{animation:none!important}}
`.replace(/\n/g, "");

// En el iPhone con la app instalada, el dibujo ocupa la pantalla física entera (empieza por detrás de la barra de la
// hora), así el horizonte queda justo en medio. Las medidas salen de la pantalla y no de la ventana: al abrirse, iOS
// tarda un instante en dar la altura definitiva y las ondas (que se estiran a esa altura) pegaban un salto. La altura
// de la barra tampoco se puede medir en ese momento: se deduce del modelo.
// Se quita cuando la app avisa (nunca antes de que se haya leído el nombre) o, si algo falla, a los 6 s. En las páginas
// legales, que se abren desde fuera, no sale.
const SCRIPT = `(function(){var s=document.getElementById('splash');if(!s)return;
if(/\\/(normas|privacidad)\\/?$/.test(location.pathname)){s.remove();return}
if(navigator.standalone&&!matchMedia('(orientation: landscape)').matches){var h=screen.height,bar=h<812?20:[852,874,932,956].indexOf(h)<0?47:59;s.style.bottom='auto';s.style.top=-bar+'px';s.style.height=h+'px'}
var metas=[].slice.call(document.querySelectorAll('meta[name="theme-color"]')),colors=metas.map(function(m){return m.content});
metas.forEach(function(m){m.content='#63BACF'});
var start=Date.now(),min=matchMedia('(prefers-reduced-motion: reduce)').matches?500:1700,gone=false;
function out(){if(gone)return;gone=true;s.classList.add('out');metas.forEach(function(m,i){m.content=colors[i]});setTimeout(function(){s.remove()},400)}
window.__splashDone=function(){window.__splashDone=function(){};setTimeout(out,Math.max(0,min-(Date.now()-start)))};
setTimeout(out,6000)})();`.replace(/\n/g, "");

/** Lo que va justo al abrir `<body>`. */
export function splashHtml() {
  seed = 57;
  return `<style>${CSS}</style><div id="splash" aria-hidden="true">${wavesHtml()}${textHtml()}</div><script>${SCRIPT}</script>`;
}
