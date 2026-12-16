// Inserta en cada HTML exportado las etiquetas que hacen la web instalable como PWA.
// Safari, sin ellas, la abre con sus barras aunque se añada a la pantalla de inicio.
//
// No se hace con un +html.tsx ni con <Head> en el layout: en esta versión de Expo un
// +html personalizado deja el HTML sin scripts ni estilos, y <Head> solo escribe
// etiquetas dentro de una pantalla, no en el layout raíz.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { splashHtml } from "./splash.mjs";

const app = JSON.parse(readFileSync("app.json", "utf8"));
const base = app.expo.experiments?.baseUrl ?? "";

// La vista previa al mandar el enlace (WhatsApp, iMessage…). La imagen tiene que ir con la dirección completa.
const site = "https://dgalreina.github.io" + base;
const description = "Tu entrenador personal: entrenos, dieta y progreso.";

const tags = [
  `<title>Élite Trainer</title>`,
  `<meta name="description" content="${description}"/>`,
  `<meta property="og:type" content="website"/>`,
  `<meta property="og:site_name" content="Élite Trainer"/>`,
  `<meta property="og:title" content="Élite Trainer"/>`,
  `<meta property="og:description" content="${description}"/>`,
  `<meta property="og:url" content="${site}/"/>`,
  `<meta property="og:image" content="${site}/og-image.png"/>`,
  `<meta property="og:image:width" content="1200"/>`,
  `<meta property="og:image:height" content="630"/>`,
  `<meta name="twitter:card" content="summary_large_image"/>`,
  `<link rel="manifest" href="${base}/manifest.webmanifest"/>`,
  `<link rel="apple-touch-icon" href="${base}/apple-touch-icon.png"/>`,
  `<meta name="apple-mobile-web-app-capable" content="yes"/>`,
  `<meta name="mobile-web-app-capable" content="yes"/>`,
  `<meta name="apple-mobile-web-app-title" content="Élite"/>`,
  // "default": iOS adapta el texto de la barra de estado al modo claro u oscuro.
  `<meta name="apple-mobile-web-app-status-bar-style" content="default"/>`,
  `<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)"/>`,
  `<meta name="theme-color" content="#150F12" media="(prefers-color-scheme: dark)"/>`,
].join("");

function* htmlFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* htmlFiles(path);
    else if (name.endsWith(".html")) yield path;
  }
}

const splash = splashHtml();

let count = 0;
for (const file of htmlFiles("dist")) {
  const html = readFileSync(file, "utf8");
  if (html.includes('rel="manifest"')) continue;
  if (!html.includes("</head>")) throw new Error(`${file} no tiene </head>`);
  if (!html.includes("<body>")) throw new Error(`${file} no tiene <body>`);
  writeFileSync(file, html.replace("</head>", () => `${tags}</head>`).replace("<body>", () => `<body>${splash}`));
  count++;
}
console.log(`PWA: etiquetas añadidas a ${count} HTML`);
