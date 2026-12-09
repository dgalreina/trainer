# Pendiente para dar la app por acabada

Lista viva (2026-12-09). Marcar con `[x]` lo que se vaya haciendo. Los detalles y decisiones están en `CLAUDE.md`.

## 1. Imprescindible antes de abrir al público

### Datos y seguridad
- [ ] Mongo de pago con copias de seguridad y acceso cerrado (PrivateLink)
- [ ] Entorno de producción separado: su Mongo, Cognito, bucket y secretos
- [ ] Cerrar o verificar el registro (verificación de correo, límites por IP y usuario, alertas de gasto)
- [ ] Escalado automático de Fargate y subir el tope de 50 peticiones/s
- [ ] Índices en Mongo por usuario y rango de fechas
- [ ] Topes de IA por usuario

### Legal y Apple
- [ ] Normas de uso y política de privacidad, con correo de contacto público
  - [ ] Textos y voz que pasan por Anthropic y Google
  - [ ] Fotos de comida y adjuntos que pasan por Anthropic
  - [ ] Fotos de chat 30 días, sin cifrado de extremo a extremo
  - [ ] Ubicación
  - [ ] Avisos con texto que pasan por Apple y Google
- [ ] Borrar la cuenta desde la app (y todos los datos: sociales, fotos de estudio, ubicación, reportes, mensajes)
- [ ] Edad mínima y clasificación de edad
- [ ] Declarar datos de salud, fotos e IA
- [ ] Suspender o bloquear cuentas desde Admin
- [ ] Procedimiento para reportes graves
- [ ] Cuenta de demostración para el revisor de Apple

### Límites de abuso
- [ ] Búsquedas y solicitudes de amistad
- [ ] Copias guardadas de entrenos y dietas compartidos
- [ ] Paginar las listas del administrador

## 2. Pasar a app iOS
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
- [ ] Pasos y energía activa desde Salud (HealthKit)
- [ ] Enviar a revisión

## 3. Producto a medias

### Amigos
- [ ] Enviar un entrenamiento a un solo amigo desde el chat
- [ ] Agrupar y buscar en Compartido cuando haya volumen
- [ ] Más rankings (pasos, etc.)

### Estudio (fotos del cuerpo)
- [x] Fase 2b: el entrenador compara las fotos (hecho, falta desplegar)
- [x] Cambiar el texto del consentimiento y volver a pedirlo (un solo texto, versión 2)
- [ ] Detección automática del encuadre
- [ ] Borrar fotos y consentimientos al borrar la cuenta

### Entrenador
- [ ] Memoria de notas
- [ ] Prompt caching
- [ ] Ajustar tramos de uso y precio con datos reales
- [ ] Estudio Haiku frente a Sonnet

### Dieta
- [ ] Plantillas de dietas (la «Carga/Descarga» como dos dietas)
- [ ] Mostrar la dieta actual en «Hoy»
- [ ] Editar una comida ya registrada
- [ ] Pasos en la gráfica por tramos

### Entrenos
- [ ] Dibujos de los 8 ejercicios con gomas
- [ ] Vídeos y fichas del resto de ejercicios (conversación «Trainer Vídeos»)

## 4. Interfaz y diseño
- [ ] Reordenar colores: menos rojo-rosa, más amarillo (probar en barras y botones; «Comparación» ya es amarillo)
- [x] Juntar «Mi peso» y «Progreso» (hecho: Yo > Métricas)
- [ ] Revisar en el iPhone real: teclado del chat, zonas seguras, barra de estado, difuminado de arriba
- [ ] Decidir si «mantener pulsado» sustituye al resto de ventanas de confirmación
- [ ] Barra de pestañas con icono y nombre: ver si convence o pasar a la C
- [ ] Modo oscuro: decidir si se reactiva
- [ ] Icono del entrenador a la izquierda como opción
- [ ] Pasada por todas las pantallas: espacios, textos y estados vacíos

## 5. Negocio y operación
- [ ] Precio de la suscripción (objetivo: 2 € o menos)
- [ ] Presupuesto por usuario y alertas de coste
- [ ] Activar la cuenta completa de Google Cloud antes de que acabe la prueba (90 días desde diciembre de 2026)
- [ ] Base de datos de producción: Flex o M10 según haga falta
- [ ] Empezar con pocos usuarios (TestFlight, invitaciones)
- [ ] Vídeos de promoción para Instagram cuando esté en la App Store
