# Inventario: lo que hoy es solo web (2026-12-16)

Resultado de recorrer `apps/mobile/src` buscando APIs del navegador, antes de empezar la app nativa (iOS y después Android).
Es una lectura del código: no se ha ejecutado la app en un móvil, así que puede haber más sorpresas al probarla.
Tamaños relativos al trabajo de Claude: **S** horas, **M** medio día o un día, **L** varios días con pruebas en el iPhone.

## A favor

- Unos 109 usos de APIs solo web en 29 archivos y 55 comprobaciones `Platform.OS === 'web'`.
- Casi todo lo grande está aislado en `lib/` con un «no soportado» en nativo: la app no se rompería, solo perdería esas funciones.
- Los datos viven en el backend y el login va por `fetch` con SecureStore: vale en nativo.
- Los assets pesan 10 MB (58 archivos de vídeo y poster entre ellos): no es un problema de tamaño.

## Imprescindible para un primer TestFlight

| Cosa | Dónde | Qué hay que hacer | Tamaño |
|---|---|---|---|
| Configuración nativa | `app.json` | No hay `eas.json`, ni identificador de la app, ni textos de permisos. Crearlos. | S |
| Borrador del entreno | `lib/storage.ts`, `lib/workout-draft.ts` | SecureStore solo admite ~2 KB y el borrador pasa de eso: pasarlo a ficheros con `expo-file-system`. Sin esto se pierde el entreno. | S–M |
| Gestos del calendario y del entreno | `day-timeline.tsx`, `long-press-view.tsx`, `hold-button.tsx`, `coach-chat.tsx` | Usan eventos táctiles del navegador (`touches[0]`, `addEventListener('touchmove')`). En nativo son distintos: arrastre del calendario, scroll automático y «mantener pulsado» hay que reescribirlos. Lo más arriesgado. | L |
| Ventanas | `sheet.tsx` y 8 archivos más con `Modal` | Resolver el problema ya apuntado de los dos `Modal` hermanos en iOS. | M |
| Teclado | `hooks/use-visual-viewport.ts`, `use-keep-keyboard.ts` | Cambiar `visualViewport` por la API de teclado de RN. | S–M |
| Fechas y horas | `date-field`, `time-field`, `date-tap` | Usan `<input type=date>`: pasarlos a un selector nativo. | S–M |
| Vídeos de ejercicios | `exercise-video.tsx` | Usa `<video>`: pasarlo a `expo-video`. | S–M |
| Difuminados y efectos | `fading-scroll.tsx`, `sheet`, menús | Máscaras CSS, `backdropFilter`, `filter`: en nativo, degradados y `expo-blur`. | M |
| Pestañas | `app-tabs.web.tsx`, `tabs-pager.tsx` | La web tiene su paginador con la marca que se desliza: decidir si nativo usa el mismo o las pestañas nativas. | M |
| App en segundo plano | `hooks/use-app-awake.ts` | Cambiar `visibilitychange` por `AppState`. | S |

## Funciones que en nativo quedarían ocultas hasta portarlas

| Función | Qué usar | Tamaño |
|---|---|---|
| Fotos y PDFs (perfil, chat de amigos, entrenador, Estudio) | `expo-image-picker`, `expo-document-picker`, `expo-image-manipulator` (reducir y quitar EXIF) | M |
| Encuadre de fotos (`photo-cropper`, `study-frame`) | Reescribir con gestos de RN (hoy, eventos de puntero del navegador) | M–L |
| Avisos | `expo-notifications` con APNs/FCM; hay que cambiar también el servidor (hoy Web Push, `apps/api/src/push`) | M–L |
| Voz del entrenador y dictado | `expo-speech`, `expo-audio` y una librería de reconocimiento de voz | M |
| Pitido de descanso (`beep.ts`) | `expo-audio` | S |
| Ubicación | `expo-location` | S |
| Vibración | `expo-haptics` | S |
| Copiar | `expo-clipboard` | S |

## Disimulos de la web que en nativo sobran

- Chat de amigos: la cabecera en chips se esconde mientras el teclado sube o baja (`useHiddenWhileMoving` en `screens/friend-chat.tsx`), porque Safari desplaza la página y avisa tarde. Queda un poco raro (aceptado así mientras sea PWA): en nativo, quitarlo y dejar los chips fijos. El mismo apaño resolvería la ✕ del chat del entrenador.

## Más adelante

Pasos de Salud (HealthKit en iOS, Health Connect en Android), RevenueCat, entorno de producción separado y lo legal (ver «Camino a la App Store» en `CLAUDE.md`).

## Orden previsto

1. Build de desarrollo en el iPhone con la configuración nativa y el borrador del entreno, para ver qué se rompe de verdad.
2. Gestos, ventanas, teclado, fechas, vídeo y efectos: con eso ya hay una app usable para TestFlight, sin fotos, avisos ni voz.
3. Fotos, avisos y voz.

Estimación (sin medir): lo imprescindible, de 3 a 5 días de trabajo con pruebas en el iPhone; la paridad con la web, de 1 a 2 semanas. Lo que más puede alargarlo son los gestos del calendario.

## Android

El mismo código sirve para iOS y Android (Expo). Cambia: cuenta de Google Play (25 $, y para cuentas personales nuevas una prueba cerrada con unos 12 probadores durante 14 días; comprobar la cifra al llegar), avisos por FCM, productos de compra en Google Play con RevenueCat, Health Connect en vez de HealthKit y el formulario de datos de Google. Mejor hacer iOS primero.

## Iconos y pantalla de arranque

El icono de iOS, los adaptables de Android y la imagen de arranque (`splash-icon.png`) ya salen del logo (`scripts/generate-logo.py`), sin probar en un build nativo. Falta la animación de arranque: la de la web (ondas y «ÉLITE TRAINER») va escrita en el HTML (`scripts/splash.mjs`) y en nativo hay que rehacerla; hoy `components/animated-icon.tsx` sigue siendo la de la plantilla de Expo (logo de Expo sobre azul).
