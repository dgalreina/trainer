# Pendiente para dar la app por acabada

Lista viva (2026-12-09, revisada el 2026-12-18). Marcar con `[x]` lo que se vaya haciendo. Los detalles y decisiones están en `CLAUDE.md`.

## 1. Imprescindible antes de abrir al público

### Datos y seguridad
- [ ] Mongo de pago con copias de seguridad y acceso cerrado (PrivateLink)
- [ ] Entorno de producción separado: su Mongo, Cognito, bucket y secretos
- [ ] Cerrar o verificar el registro (verificación de correo, límites por IP y usuario, alertas de gasto)
- [x] Las cuentas nuevas entran con el plan «gratis»
- [ ] Escalado automático de Fargate y subir el tope de 50 peticiones/s
- [x] Índices en Mongo por usuario y rango de fechas (comprobado en la base real el 2026-12-10)
- [x] Topes de IA por usuario (tokens al mes según el plan y caracteres de voz)

### Legal y Apple
- [ ] Normas de uso y política de privacidad, con correo de contacto público (hay borrador publicado; falta que lo revise un abogado)
  - [x] Textos y voz que pasan por Anthropic y Google
  - [x] Fotos de comida y adjuntos que pasan por Anthropic
  - [x] Fotos de chat 30 días, sin cifrado de extremo a extremo
  - [x] Ubicación
  - [x] Avisos que pasan por Apple y Google
- [x] Borrar la cuenta desde la app (y todos los datos: sociales, fotos de estudio, ubicación, mensajes), con 30 días de gracia
  - [x] Comprobar el primer borrado real (cuenta de prueba: ya no existe, comprobado el 2026-12-18)
  - [ ] Borrar una cuenta desde Admin
- [x] Edad mínima (16 años al aceptar las normas; 18 para el Estudio)
- [ ] Clasificación de edad en la App Store
- [ ] Declarar datos de salud, fotos e IA
- [x] Suspender o bloquear cuentas desde Admin (también desde las denuncias)
  - [ ] Correo de contacto en la pantalla de cuenta suspendida
- [ ] Procedimiento para reportes graves
- [ ] Cuenta de demostración para el revisor de Apple

### Límites de abuso
- [x] Búsquedas y solicitudes de amistad (40 búsquedas por minuto; 20 solicitudes por hora y 30 sin contestar)
- [x] Copias guardadas de entrenos y dietas compartidos (no se puede copiar con 50 propios)
- [ ] Paginar las listas del administrador

## 2. Pasar a app iOS
Inventario de lo que es solo web en `docs/inventario-nativo.md`.

- [ ] Cuenta de Apple Developer (99 $/año)
- [ ] Build en el iPhone y TestFlight (EAS)
- [ ] Portar lo que hoy es solo web
  - [ ] Borrador del entreno a ficheros
  - [ ] Avisos a APNs
  - [ ] Voz del entrenador
  - [ ] Cámara, fotos y PDFs
  - [ ] Ubicación y vibración
  - [ ] Efectos CSS (difuminados, `Sheet`, `backdropFilter`)
  - [ ] Vídeo con `expo-video`
  - [ ] Dos `Modal` seguidos en iOS
- [ ] Suscripciones con RevenueCat y plan en el servidor
- [ ] Datos de Salud (HealthKit) para afinar el gasto (apuntado el 2026-12-12; Health Connect en Android). Por orden: (1) pasos; (2) energía activa del día, que sustituiría a la estimación por pasos y a la actividad media calibrada; (3) entrenos y sus kcal medidas (con Apple Watch, en vez del cálculo de «MET 5»). Sin reloj la energía activa la estima el iPhone (menos fiable); con reloj usa el pulso, pero tampoco es exacta (se pasa un 10-30 %). Además se pueden leer peso, altura, edad y sexo para no pedirlos a mano, y la frecuencia cardiaca del entreno. La digestión y el movimiento sin pasos siguen siendo cálculo propio y la calibración con el peso seguiría, corrigiendo poco. Cada dato se pide con su permiso y hay que contarlo en la política de privacidad. En web no se puede leer Salud: siguen los pasos a mano
- [ ] Varios idiomas (inglés y quizá francés): el del móvil y cambiable en Ajustes; ver «Idiomas» en CLAUDE.md. Antes de publicar fuera de España
- [ ] Enviar a revisión

## 3. Producto a medias

### Amigos
- [ ] Enviar un entrenamiento a un solo amigo desde el chat
- [ ] Agrupar y buscar en Compartido cuando haya volumen
- [ ] Más rankings (pasos, etc.)

### Estudio (fotos del cuerpo)
- [x] Fase 2b: el entrenador compara las fotos
- [x] Cambiar el texto del consentimiento y volver a pedirlo (un solo texto, versión 2)
- [ ] Detección automática del encuadre
- [x] Borrar fotos y consentimientos al borrar la cuenta

### Entrenador
- [x] Plan hasta una fecha, con fases, controles y avisos
- [x] Fotos de comida y entrenamientos en foto o PDF
- [x] Sugerencias de conversación según el momento
- [ ] Memoria de notas
- [ ] Prompt caching (marcado en el código; falta comprobar si llega a activarse)
- [ ] Ajustar tramos de uso y precio con datos reales
- [ ] Estudio Haiku frente a Sonnet

### Dieta
- [ ] Plantillas de dietas (la «Carga/Descarga» como dos dietas)
- [ ] Mostrar la dieta actual en «Hoy»
- [ ] Editar una comida ya registrada
- [ ] Pasos en la gráfica por tramos
- [ ] Calibración con el peso sin jerga (apuntado el 2026-12-11; enseñar cómo queda antes de subirlo): automática y sin aviso al encenderse; una sola línea en Métricas > Peso («Pésate 2-3 veces por semana y la app afinará tu gasto»); «calibración», «fiabilidad» y «semanas» detrás de «Ver detalles»; «actividad» pasa a «movimiento diario» en el desglose del día; texto amable si faltan pesadas; el entrenador puede recordar el pesaje de vez en cuando, con poca frecuencia
- [ ] Fecha de inicio en «Mi peso» (dejar fuera la etapa de enfermedad de noviembre); aplazado por el usuario, retomar tras ~3 semanas de pesadas nuevas

### Entrenos
- [ ] Dibujos de los 8 ejercicios con gomas
- [ ] Vídeos y fichas del resto de ejercicios (32 vídeos de 160 ejercicios; conversación «Trainer Vídeos»)

## 4. Interfaz y diseño
- [x] Nombre «Horyzon», icono y pantalla de arranque nuevos
- [ ] Comprobar que «Horyzon» no está registrado como marca
- [ ] Reordenar colores: menos rojo-rosa, más amarillo (probar en barras y botones; «Comparación» ya es amarillo)
- [x] Juntar «Mi peso» y «Progreso» (hecho: Yo > Métricas)
- [ ] Revisar en el iPhone real: teclado del chat, zonas seguras, barra de estado, difuminado de arriba
- [ ] Decidir si «mantener pulsado» sustituye al resto de ventanas de confirmación
- [ ] Barra de pestañas con icono y nombre: ver si convence o pasar a la C
- [ ] Modo oscuro: decidir si se reactiva
- [ ] Icono del entrenador a la izquierda como opción
- [ ] Pasada por todas las pantallas: espacios, textos y estados vacíos

## 5. Negocio y operación
- [x] Tests de planes y cuotas, borrado de cuentas, privacidad entre amigos, entrada de la API y fotos, ejecutados solos en cada push
- [ ] Más tests: el entrenador (herramientas y propuestas), comidas y calorías en la API, y la app móvil
- [ ] Precio de la suscripción (objetivo: 2 € o menos)
- [ ] Presupuesto por usuario y alertas de coste
- [ ] Activar la cuenta completa de Google Cloud antes de que acabe la prueba (90 días desde diciembre de 2026)
- [ ] Base de datos de producción: Flex o M10 según haga falta
- [ ] Empezar con pocos usuarios (TestFlight, invitaciones)
- [ ] Vídeos de promoción para Instagram cuando esté en la App Store
