// La pantalla de arranque de la web: un horizonte de ondas (como el icono), y «HORYZON» en mayúsculas, que sale del
// horizonte hacia arriba, todo a la vez. Va escrita en el propio HTML (`inject-pwa-head.mjs`), así que
// se ve antes de que cargue la app, y se anima solo con CSS (`transform` y `opacity`): no se traba mientras el móvil
// ejecuta el JavaScript. La app avisa de que ya está lista con `window.__splashDone()` (ver `src/lib/splash.ts`).

const W = 390; // ancho y alto de referencia del dibujo; se estira a la pantalla
const H = 844;
const HZ = H / 2;
const MARGIN = 340; // lo que sobresale cada onda por los lados, para poder desplazarse
const SPEED = 1.6; // lo deprisa que se desplazan las ondas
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
  // El horizonte es una línea recta y quieta, como en el icono (la onda de arriba deja ver el fondo claro hasta ella).
  ground[0] = { ...ground[0], y: HZ, parts: [[0, 1, 0, 0]] };
  const width = W + 2 * MARGIN;
  const layer = (l, edge) => {
    const [, c, , speed] = l.parts[0];
    const move = ((((SPEED * speed * W) / (Math.PI * 2 * c)) * DRIFT_S) / width) * 100;
    const clamped = Math.max(-(MARGIN / width) * 100, Math.min((MARGIN / width) * 100, move));
    return (
      `<div class="sw" style="--m:${clamped.toFixed(2)}%"><svg viewBox="${-MARGIN} 0 ${width} ${H}" preserveAspectRatio="none">` +
      `<path d="${wave(l, edge)}" fill="${l.color}"/></svg></div>`
    );
  };
  return sky.map((l) => layer(l, -10)).join("") + ground.map((l) => layer(l, H + 10)).join("");
}

// «HORYZON» en mayúsculas algo separadas, con la letra del sistema (la misma que dentro de la app). La palabra entera
// sale del horizonte hacia arriba: cuándo empieza y cuánto tarda.
const RISE_DELAY = 0.35;
const RISE_S = 0.8;

// La caja acaba justo en el horizonte y recorta lo que quede por debajo.
const TEXT = '<div id="splash-text"><div>HORYZON</div></div>';

const CSS = `
#splash{position:fixed;inset:0;z-index:2147483647;overflow:hidden;background:${COLD[0]};transition:opacity .35s ease}
#splash.out{opacity:0;pointer-events:none}
.sw{position:absolute;top:0;bottom:0;left:${(-(MARGIN / W) * 100).toFixed(2)}%;width:${(((W + 2 * MARGIN) / W) * 100).toFixed(2)}%;animation:splash-drift ${DRIFT_S}s linear both}
.sw svg{display:block;width:100%;height:100%}
@keyframes splash-drift{to{transform:translateX(var(--m))}}
#splash-text{position:absolute;left:0;right:0;bottom:50%;padding-bottom:6px;overflow:hidden}
#splash-text div{font:600 min(11.8vw,48px)/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:.09em;padding-left:.09em;text-align:center;color:#fff;animation:splash-rise ${RISE_S}s ${RISE_DELAY}s cubic-bezier(.33,1,.68,1) both}
@keyframes splash-rise{from{transform:translateY(calc(100% + 12px))}}
@media (prefers-reduced-motion:reduce){.sw,#splash-text div{animation:none!important}}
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
  return `<style>${CSS}</style><div id="splash" aria-hidden="true">${wavesHtml()}${TEXT}</div><script>${SCRIPT}</script>`;
}
