# Élite Trainer

App personal para registrar la evolución en el gimnasio, con un **entrenador de IA** que conoce tu historial y te guía: crea entrenamientos y dietas, analiza cada sesión, apunta lo que le cuentas y te escribe antes de entrenar.

Primero PWA para uso propio (probada en iPhone y Android); después, app nativa de iOS.
**Web:** https://dgalreina.github.io/trainer/

> Proyecto en desarrollo activo, hecho en solitario. El código y los comentarios están en español.

## Qué hace

- **Entrenos:** entrenamientos con rutinas por día (series, repeticiones, peso, superseries, rest-pause, descansos), plantillas, registro de cada sesión con temporizador de descanso, comparación con la última vez y dibujos animados de cada ejercicio.
- **Dieta y calendario:** catálogo de alimentos con macros, dietas por comidas con hora, registro de lo comido y del peso y de los pasos, y un calendario por horas con gráficas de gasto, ingesta y balance de energía.
- **Entrenador de IA (Claude):** chat con herramientas de solo lectura sobre los datos del usuario; crea entrenamientos y dietas como propuestas que se guardan solo si se aceptan; analiza cada entreno; apunta comidas, peso y pasos hablando; lee en voz alta; y escribe por su cuenta unas horas antes de entrenar.
- **Social:** amigos, chat con fotos, compartir entrenamientos y dietas (sin pesos), rankings opcionales y personas cercanas (ubicación aproximada, opt-in).
- **Administración:** panel con el gasto de IA por usuario y modelo, moderación de fotos de perfil y reportes.

## Cómo está hecho

Monorepo con npm workspaces:

| Carpeta | Qué es |
|---|---|
| `apps/mobile` | Expo + React Native + TypeScript + Expo Router. Se publica como PWA estática y es la base de la futura app iOS. |
| `apps/api` | Backend NestJS (TypeScript, ESM) con MongoDB (Mongoose). Corre en un contenedor. |
| `apps/infra` | Infraestructura con AWS CDK: ECS Fargate, API Gateway HTTP, Cognito, S3 cifrado, secretos en SSM. Región UE. |
| `packages/shared` | Tipos y validaciones (Zod) compartidos: **el contrato de la API** y la lógica pura que usan ambos lados (calorías, energía, búsqueda…). |

Decisiones principales:

- **Los datos viven en el backend** (MongoDB Atlas), nunca solo en el dispositivo.
- **La clave de Anthropic solo en el servidor.** Cada llamada de IA guarda `userId` y tokens; el uso mensual tiene tope por plan.
- **Los números los calcula el código, no la IA:** calorías y macros (Mifflin-St Jeor, topes de seguridad), gasto energético, progresión. La IA explica y propone; lo que genera sale como datos validados con los esquemas compartidos y nunca se guarda sin que el usuario lo acepte.
- **Modelos según el uso:** Sonnet para el chat y los diseños mientras queda margen del mes; Haiku para el análisis de entrenos, los mensajes diarios y cuando se acerca el tope.
- **Privacidad:** login con Amazon Cognito (sin guardar contraseñas), datos de salud solo visibles para su dueño, fotos en un bucket privado cifrado, ubicación redondeada y por tramos.
- **Un servidor siempre encendido** (ECS Fargate) en lugar de funciones sin servidor: una versión anterior con Lambda se descartó por el límite de ejecuciones simultáneas y los arranques en frío (queda en la etiqueta `version-lambda`).

La documentación detallada de decisiones y de cada función está en [`CLAUDE.md`](CLAUDE.md).

## Arranque en local

Requisitos: Node 22+, una base de datos MongoDB y un user pool de Cognito.

```bash
npm install                     # instala todo y compila packages/shared
cp apps/api/.env.example apps/api/.env   # y rellena las variables
npm run api                     # API en http://localhost:3001 (GET /health)
npm run mobile                  # app en modo web
npm run seed --workspace apps/api   # catálogo de ejercicios, alimentos y plantillas
npm run typecheck               # comprueba los tipos de todo el repo
```

## Despliegue

- **Web:** cada push a `main` publica la PWA en GitHub Pages (`.github/workflows/pages.yml`).
- **API e infraestructura:** `npx cdk deploy` dentro de `apps/infra` (necesita Docker abierto: construye y sube la imagen de `apps/api/Dockerfile`).

## Estado

Pruebas con un grupo reducido de usuarios. Pendiente antes de abrir al público: copias de seguridad de la base de datos, política de privacidad y normas de uso, y requisitos de la App Store. Faltan además tests automáticos, que son la siguiente tarea.
