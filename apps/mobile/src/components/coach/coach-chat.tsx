'use no memo';

import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { COACH_EDGE, COACH_ICON, useCoachIconBottom, useKeyboardInset } from '@/components/coach/coach-layout';
import { CoachNudgeText } from '@/components/coach/coach-nudge';
import { ThinkingDots } from '@/components/coach/thinking-dots';
import { ProposalCard } from '@/components/coach/proposal-card';
import { TrainingRadar } from '@/components/coach/training-radar';
import { RichText } from '@/components/coach/rich-text';
import { FadingScroll } from '@/components/fading-scroll';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useKeepKeyboard } from '@/hooks/use-keep-keyboard';
import { useTheme } from '@/hooks/use-theme';
import { useTypedText } from '@/hooks/use-typed-text';
import { useCoach, type CoachMessage } from '@/lib/coach';
import { useCoachSuggestions } from '@/lib/coach-suggestions';
import { GLASS } from '@/components/glass';
import { tidyPartial } from '@/lib/rich-text';
import { COACH_IMAGE_MAX_BYTES, COACH_PDF_MAX_BYTES } from '@trainer/shared';
import { chatPhoto, fileToBase64, photoSupported, pickFile, type ChatPhoto } from '@/lib/photo';
import { speak, speechSupported, stopSpeech, useSpeech } from '@/lib/speech';
import { useDictation } from '@/lib/use-dictation';
import { tr, useT } from '@/i18n';

/**
 * Con qué suavidad se desliza hasta el final (ms): en cada fotograma se recorre una parte de lo que falta, así un renglón
 * nuevo no hace saltar toda la pantalla.
 */
const GLIDE_MS = 130;
/** A menos de esto (px) del final se considera que se está abajo del todo y el chat sigue bajando solo. */
const AT_END_PX = 24;
/** Con subir más que esto (px) desde el final, el chat deja de bajar solo. */
const LEFT_END_PX = 8;
/** Tras cualquier movimiento hacia arriba el chat espera esto (ms) antes de volver a bajar solo. */
const UP_PAUSE_MS = 250;
/** Un toque más largo que esto (ms) cuenta como «mantener pulsado»: al soltar, el dictado se para. */
const HOLD_MS = 450;
/** Ancho máximo de la columna del chat a pantalla completa (en pantallas anchas queda centrada). */
const CHAT_MAX_WIDTH = 720;
/** Alto mínimo y máximo (unas 6 líneas) del cuadro de texto. */
const INPUT_MIN_HEIGHT = 36;
const INPUT_MAX_HEIGHT = 140;
/** Alto de la cabecera (lo que se deja libre arriba) y tamaño del botón de cerrar. */
const HEADER_HEIGHT = 48;
const CLOSE_SIZE = 40;
/** Ancho máximo del saludo pequeño. */
const GREETING_MAX_WIDTH = 300;
/** Marca (solo web) para reconocer que un toque cae dentro del bocadillo o del icono y no cuenta como «fuera». */
export const COACH_MARK = { dataSet: { coach: '1' } } as object;
/** Un toque fuera cierra el bocadillo si el dedo se mueve menos de esto (px) y dura menos de esto (ms). */
const OUTSIDE_TAP_SLOP = 10;
const OUTSIDE_TAP_MS = 600;
/** Hueco entre el saludo pequeño y el icono (en la misma línea). */
const COACH_GREETING_GAP = 12;
/** Tamaño de la colita del saludo que apunta al icono. */
const TAIL = 14;

/** La flecha de enviar: trazo grueso y redondeado, grande como la de Claude. */
function ArrowUpIcon({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** El cuadrado de «parar» mientras el entrenador responde. */
/** La cámara: adjuntar una foto (la comida, por ejemplo). */
function CameraIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M4 8.5A2.5 2.5 0 016.5 6h1.2l1.3-2h6l1.3 2h1.2A2.5 2.5 0 0120 8.5v8A2.5 2.5 0 0117.5 19h-11A2.5 2.5 0 014 16.5v-8z" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={12} cy={12.5} r={3.2} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

/** El micrófono del dictado. */
function MicIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Rect x={9} y={3} width={6} height={11} rx={3} stroke={color} strokeWidth={2} />
      <Path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function StopIcon({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Rect x={6.5} y={6.5} width={11} height={11} rx={2.5} fill={color} />
    </Svg>
  );
}

/** El «play» bajo cada respuesta: la lee en voz alta; mientras suena, la para. */
function SpeakButton({ id, text, onSpeak }: { id: string; text: string; onSpeak?: () => void }) {
  const t = useT();
  const theme = useTheme();
  const speech = useSpeech();
  const active = speech.id === id;
  return (
    <View style={styles.speakRow}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? t.coachChat.stopReading : t.coachChat.listenToTheReply}
      onPress={() => {
        if (active) return stopSpeech();
        onSpeak?.();
        speak(id, text);
      }}
      hitSlop={12}
      style={styles.speak}>
      {/* Discreto, solo el icono (como en Claude): un triángulo para escuchar y un cuadrado para parar. */}
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        {active ? (
          <Rect x={6} y={6} width={12} height={12} rx={2.5} stroke={theme.aiText} strokeWidth={2} />
        ) : (
          <Path d="M7 5l12 7-12 7z" stroke={theme.textSecondary} strokeWidth={2} strokeLinejoin="round" />
        )}
      </Svg>
    </Pressable>
      {/* Mientras llega el audio, los puntitos; y el aviso de que se ha acabado la voz del mes. */}
      {active && speech.loading ? <ThinkingDots /> : null}
      {speech.notice?.id === id ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.speakNotice}>
          {speech.notice.text}
        </ThemedText>
      ) : null}
    </View>
  );
}

function Bubble({
  message,
  onRequestChanges,
  onSpeak,
}: {
  message: Pick<CoachMessage, 'role' | 'text' | 'streaming' | 'activity' | 'error' | 'imageUrl' | 'pdf'> & {
    id?: string;
    proposal?: CoachMessage['proposal'];
    chart?: CoachMessage['chart'];
  };
  onRequestChanges?: () => void;
  /** Antes de empezar a leer en voz alta. */
  onSpeak?: () => void;
}) {
  const theme = useTheme();
  const mine = message.role === 'user';
  // La respuesta del entrenador se va escribiendo; los avisos y lo del usuario salen de golpe.
  // (El saludo es el único sin `id`: sale entero, aunque cambie al cargar el nombre.)
  const { shown, typing } = useTypedText(message.text, mine || message.error || !message.id, message.streaming);
  const unfinished = Boolean(message.streaming) || typing;
  const body = unfinished ? tidyPartial(shown) : shown;
  // Qué está consultando, cuando ya no queda texto por escribir.
  const activity = message.streaming && !typing ? message.activity : undefined;
  return (
    <>
    <View style={[styles.row, mine ? styles.rowMine : styles.rowCoach]}>
      {/* Lo tuyo va en bocadillo; lo del entrenador, como texto a todo el ancho. */}
      <View style={mine ? [styles.bubble, { backgroundColor: theme.skySoft, borderBottomRightRadius: Spacing.one }] : styles.answer}>
        {mine ? (
          <>
            {message.imageUrl ? <Image source={{ uri: message.imageUrl }} resizeMode="cover" style={styles.photo} /> : null}
            {message.pdf ? <ThemedText type="smallBold">📄 {message.pdf}</ThemedText> : null}
            {message.text && message.text !== '📷 Foto' && message.text !== '📄 PDF' ? <ThemedText>{message.text}</ThemedText> : null}
          </>
        ) : (
          <>
            {/* Las respuestas del entrenador llevan Markdown (negritas, listas): se pintan con formato. */}
            {body ? <RichText text={body} themeColor={message.error ? 'textSecondary' : undefined} /> : null}
            {activity ? (
              <View style={[styles.waiting, body ? styles.activityBelow : null]}>
                <ThemedText type="small" style={{ color: theme.aiText }}>
                  {activity.replace(/…$/, '')}
                </ThemedText>
                <ThinkingDots />
              </View>
            ) : !body && unfinished ? (
              <View style={styles.waiting}>
                <View style={styles.waitingDots}>
                  <ThinkingDots />
                </View>
              </View>
            ) : null}
            {speechSupported && message.id && message.text && !message.error && !unfinished ? (
              <SpeakButton id={message.id} text={message.text} onSpeak={onSpeak} />
            ) : null}
          </>
        )}
      </View>
    </View>
    {!mine && message.chart && !unfinished ? (
      <View style={[styles.row, styles.rowCoach]}>
        <View style={styles.chartHolder}>
          <TrainingRadar chart={message.chart} />
        </View>
      </View>
    ) : null}
    {/* Si el entrenador propone un entrenamiento, debajo de su mensaje va la tarjeta para guardarlo o pedir cambios. */}
    {!mine && message.proposal && message.id && !unfinished ? (
      <View style={[styles.row, styles.rowCoach]}>
        <ProposalCard
          messageId={message.id}
          proposal={message.proposal}
          onRequestChanges={onRequestChanges ?? (() => {})}
        />
      </View>
    ) : null}
    </>
  );
}

/**
 * El chat del entrenador. Cuando habla él primero sale un saludo pequeño junto al icono (abajo a la derecha, con su
 * colita); tocarlo —o pulsar el icono— abre el chat a pantalla completa, como el de Claude: arriba la orbe en el centro
 * y una ✕ para cerrar, en medio la conversación (los mensajes del entrenador a la izquierda y los tuyos a la derecha) y
 * abajo el cuadro de texto, que crece con lo que escribes, con su botón de enviar. En pantallas anchas la columna se
 * centra. Todo lo de la IA es azulado y verdoso, no salmón. Escape o la ✕ lo cierran; con el teclado, sube con él.
 */
export function CoachChat() {
  const t = useT();
  const { open, setOpen, expanded, setExpanded, messages, greeting, nudge, busy, excited, thinking, send, stop } = useCoach();
  // Alto del bocadillo: si es más alto que el icono, la colita se queda abajo, a su altura.
  const [bubbleHeight, setBubbleHeight] = useState(0);
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const iconBottom = useCoachIconBottom();
  const keyboard = useKeyboardInset(open && expanded);
  // El cuadro de texto flota sobre la conversación: se mide para dejarle sitio al final.
  const [dockHeight, setDockHeight] = useState(100);
  const dockBottom = keyboard > 0 ? Spacing.two : insets.bottom;
  const [draft, setDraft] = useState('');
  const { suggestions, markUsed, fromCoach } = useCoachSuggestions(messages, busy);
  // La foto adjunta (de la comida, por ejemplo) que irá con el próximo mensaje.
  const [photo, setPhoto] = useState<ChatPhoto | null>(null);
  const [pdf, setPdf] = useState<{ name: string; data: string } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // Alto del texto escrito: el cuadro crece con él hasta INPUT_MAX_HEIGHT y luego hace scroll por dentro.
  const [inputHeight, setInputHeight] = useState(INPUT_MIN_HEIGHT);
  // Al vaciar el cuadro (al enviar), vuelve al tamaño original: en iOS el alto del contenido no siempre se avisa al borrar.
  useEffect(() => {
    if (draft === '') setInputHeight(INPUT_MIN_HEIGHT);
  }, [draft]);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const keepKeyboard = useKeepKeyboard();
  // Dictado: lo que había escrito al pulsar el micrófono se conserva y lo dictado se añade detrás.
  const dictationBase = useRef('');
  const pressedAt = useRef(0);
  const stoppedOnPress = useRef(false);
  const dictation = useDictation((text) => {
    const base = dictationBase.current;
    setDraft(base && text ? `${base} ${text}` : base || text);
  });
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  // El chat baja solo según se escribe, salvo que el usuario haya subido a leer algo.
  const atEnd = useRef(true);
  const lastScrollY = useRef(0);
  // Dónde estaba antes de empezar a subir, y cuándo subió por última vez: así también cuenta una subida muy lenta, píxel
  // a píxel (sin la pausa, cada línea nueva la devolvería abajo antes de llegar a soltarse).
  const lowestY = useRef(0);
  const wentUpAt = useRef(0);
  const touching = useRef(false);
  function trackScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const left = contentSize.height - layoutMeasurement.height - contentOffset.y;
    const y = contentOffset.y;
    // Subir con el final por debajo (si se encoge el contenido, la posición baja sola pero se sigue estando al final).
    const goingUp = y < lastScrollY.current && left > 1;
    if (goingUp) wentUpAt.current = Date.now();
    if (atEnd.current) {
      // Solo subir lo suelta: el desplazamiento automático siempre va hacia abajo.
      if (!goingUp) lowestY.current = y;
      else if (lowestY.current - y > LEFT_END_PX && left > LEFT_END_PX) atEnd.current = false;
    } else if (y > lastScrollY.current && left < AT_END_PX) {
      // Se vuelve a enganchar al bajar hasta el final.
      atEnd.current = true;
      lowestY.current = y;
    }
    lastScrollY.current = y;
  }
  const glideFrame = useRef<number | null>(null);
  function stopGlide() {
    if (glideFrame.current !== null) cancelAnimationFrame(glideFrame.current);
    glideFrame.current = null;
  }
  useEffect(() => stopGlide, []);

  /** Si el chat puede moverse solo: abajo del todo, sin el dedo puesto y sin acabar de subir. */
  const canFollow = () => atEnd.current && !touching.current && Date.now() - wentUpAt.current > UP_PAUSE_MS;

  // Web: se desliza hasta el final fotograma a fotograma. (En nativo se usa el desplazamiento del sistema.)
  function glideToEnd() {
    if (Platform.OS !== 'web') {
      scroller.current?.scrollToEnd({ animated: true });
      return;
    }
    if (glideFrame.current !== null) return;
    let last = performance.now();
    // Dónde la dejó el fotograma anterior.
    let leftAt: number | null = null;
    const step = (now: number) => {
      glideFrame.current = null;
      const node = (scroller.current as unknown as { getScrollableNode?: () => HTMLElement } | null)?.getScrollableNode?.();
      if (!node || !canFollow()) return;
      const left = node.scrollHeight - node.clientHeight - node.scrollTop;
      if (left < 1) return;
      // Si está más arriba de donde se dejó, la está subiendo el usuario: este deslizamiento le taparía el gesto, porque
      // los avisos de scroll solo verían la suma de los dos movimientos.
      if (leftAt !== null && node.scrollTop < leftAt - 0.5) {
        wentUpAt.current = Date.now();
        return;
      }
      const part = 1 - Math.exp(-Math.min(64, Math.max(0, now - last)) / GLIDE_MS);
      last = now;
      // Al menos 1 px: iOS redondea la posición y con menos no avanzaría.
      node.scrollTop += Math.max(1, Math.round(left * part));
      leftAt = node.scrollTop;
      glideFrame.current = requestAnimationFrame(step);
    };
    glideFrame.current = requestAnimationFrame(step);
  }

  function followEnd() {
    atEnd.current = true;
    lowestY.current = 0;
    wentUpAt.current = 0;
  }

  // La conversación ya está colocada en el último mensaje (hasta entonces se mantiene invisible, sin recorrido visible).
  const [positioned, setPositioned] = useState(false);
  useEffect(() => {
    if (open && expanded) return;
    stopGlide();
    setPositioned(false);
    atEnd.current = true;
    touching.current = false;
    lastScrollY.current = 0;
    lowestY.current = 0;
    wentUpAt.current = 0;
  }, [open, expanded]);

  // Aparece desde el icono: crece y se aclara (y se queda montado mientras se va, para poder animar la salida).
  const [mounted, setMounted] = useState(open);
  const appear = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    if (open) setMounted(true);
    Animated.timing(appear, {
      toValue: open ? 1 : 0,
      duration: open ? 200 : 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !open) setMounted(false);
    });
  }, [open, appear]);

  // Escape lo cierra (web).
  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  // Web: tocar fuera lo cierra, pero sin una capa que tape la pantalla: así se puede seguir haciendo scroll (también
  // el horizontal entre pestañas) con el bocadillo abierto. Cuenta como toque si el dedo apenas se mueve y es breve;
  // un gesto de scroll acaba en `pointercancel` y no cierra nada. El icono y el bocadillo llevan `data-coach`.
  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return;
    let start: { x: number; y: number; at: number; inside: boolean } | null = null;
    const insideCoach = (target: EventTarget | null) => Boolean((target as Element | null)?.closest?.('[data-coach]'));
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY, at: Date.now(), inside: insideCoach(e.target) };
    };
    const up = (e: PointerEvent) => {
      const began = start;
      start = null;
      if (!began || began.inside) return;
      const tap = Math.hypot(e.clientX - began.x, e.clientY - began.y) < OUTSIDE_TAP_SLOP && Date.now() - began.at < OUTSIDE_TAP_MS;
      if (tap) setOpen(false);
    };
    const cancel = () => {
      start = null;
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', cancel, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', cancel, true);
    };
  }, [open, setOpen]);

  // Con el chat cerrado no sigue hablando.
  const visible = open && expanded;
  useEffect(() => {
    if (!visible) stopSpeech();
  }, [visible]);
  useEffect(() => stopSpeech, []);

  // El chat sigue montado al cerrarse: el micrófono se apaga aquí.
  const stopDictation = dictation.stop;
  useEffect(() => {
    if (!open) stopDictation();
  }, [open, stopDictation]);

  if (!mounted) return null;

  // «Pedir cambios» de una propuesta: el cuadro de texto queda listo para decir qué cambiar.
  function requestChanges() {
    setDraft((prev) => prev || t.coachChat.change);
    inputRef.current?.focus();
  }

  function submit() {
    if ((!draft.trim() && !photo && !pdf) || busy) return;
    dictation.stop();
    stopSpeech();
    followEnd();
    send(draft, photo ? { image: photo.image, url: photo.url } : pdf ? { pdf: pdf.data, name: pdf.name } : undefined);
    setDraft('');
    setPhoto(null);
    setPdf(null);
  }

  async function attachPhoto() {
    setPhotoError(null);
    try {
      const file = await pickFile('image/*,application/pdf');
      if (!file) return;
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        if (file.size > COACH_PDF_MAX_BYTES) {
          setPhotoError(t.coachChat.thePdfIsLarger);
          return;
        }
        setPhoto(null);
        setPdf({ name: file.name, data: await fileToBase64(file) });
      } else {
        // Más resolución que en el chat de amigos: la letra de una hoja de entreno tiene que poder leerse.
        setPdf(null);
        setPhoto(await chatPhoto(file, { maxSide: 2000, maxBytes: COACH_IMAGE_MAX_BYTES }));
      }
    } catch {
      setPhotoError(t.coachChat.couldnTPrepareThe);
    }
  }

  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  // El saludo pequeño crece desde el icono: la esquina de abajo a la derecha es el origen.
  const appearStyle = { opacity: appear, transform: [{ scale }], transformOrigin: 'right bottom' } as object;

  return (
    <>
      {/* En nativo, un fondo táctil sin color: tocar fuera cierra el bocadillo. (En la web se detecta sin tapar la pantalla.) */}
      {Platform.OS !== 'web' && !expanded ? (
        <Pressable accessibilityLabel={t.coachChat.closeTheChat} style={styles.backdrop} onPress={() => setOpen(false)} />
      ) : null}

      {!expanded ? (
        // El saludo pequeño: en la misma línea que el icono, a su izquierda, con la colita hacia él. Lo vistoso es el
        // icono y el bocadillo; tocar el bocadillo abre el chat entero (sin flecha).
        <Animated.View
          pointerEvents="box-none"
          {...COACH_MARK}
          style={[
            styles.greetingRow,
            { bottom: iconBottom, right: COACH_EDGE + COACH_ICON + COACH_GREETING_GAP },
            appearStyle,
            { transformOrigin: 'right center' } as object,
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={nudge ? t.coachChat.openTheChat(nudge.text) : t.coachChat.openTheChat2}
            onPress={() => setExpanded(true)}
            onLayout={(e) => setBubbleHeight(e.nativeEvent.layout.height)}
            style={[
              styles.card,
              styles.greeting,
              { maxWidth: width - COACH_EDGE * 2 - COACH_ICON - COACH_GREETING_GAP, backgroundColor: theme.background, borderColor: theme.skySoft },
            ]}>
            {nudge ? (
              <CoachNudgeText key={nudge.text} nudge={nudge} textStyle={styles.nudgeText} />
            ) : (
              <ThemedText numberOfLines={2} style={styles.greetingText}>
                {greeting}
              </ThemedText>
            )}
            {/* La colita, a la derecha y a media altura, apuntando al icono. */}
            <View
              pointerEvents="none"
              style={[
                styles.sideTail,
                bubbleHeight > COACH_ICON && styles.sideTailLow,
                { backgroundColor: theme.background, borderColor: theme.skySoft },
              ]}
            />
          </Pressable>
        </Animated.View>
      ) : (
        // Pantalla completa. Con el teclado abierto se queda encima de él.
        <Animated.View
          {...COACH_MARK}
          style={[
            styles.full,
            {
              backgroundColor: theme.background,
              bottom: keyboard,
              opacity: appear,
            },
          ]}>
          <View style={styles.column}>
            {/* La cabecera flota sobre la conversación: los mensajes se ven hasta el borde de arriba de la pantalla. */}
            <View pointerEvents="box-none" style={[styles.header, { top: insets.top }]}>
              {/* Solo la ✕, sobre un círculo para que se vea aunque pase texto por debajo. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.coachChat.closeTheChat}
                onPress={() => setOpen(false)}
                hitSlop={8}
                style={[styles.close, { backgroundColor: theme.skySoft }]}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path d="M6 6l12 12M18 6L6 18" stroke={theme.aiText} strokeWidth={2.4} strokeLinecap="round" />
                </Svg>
              </Pressable>
            </View>

            {/* Sin difuminado ni corte arriba. Al abrir, la conversación sale ya en el último mensaje (sin recorrerla); después, los nuevos bajan con animación. */}
            <FadingScroll
              mask
              fadeBottom={false}
              underlay={dockHeight + dockBottom}
              fadeTop={insets.top + 28}
              scrollRef={scroller}
              containerStyle={[styles.messagesBox, { opacity: positioned ? 1 : 0 }]}
              style={styles.messages}
              contentContainerStyle={[styles.messagesContent, { paddingTop: insets.top + HEADER_HEIGHT + Spacing.three * 2, paddingBottom: dockHeight + dockBottom + Spacing.three }]}
              keyboardShouldPersistTaps="handled"
              onScroll={trackScroll}
              onTouchStart={() => {
                touching.current = true;
              }}
              onTouchEnd={() => {
                touching.current = false;
              }}
              onTouchCancel={() => {
                touching.current = false;
              }}
              onContentSizeChange={() => {
                // Al abrir sale ya en el último mensaje; después, se desliza (con el dedo puesto no se mueve nada).
                if (!positioned) {
                  scroller.current?.scrollToEnd({ animated: false });
                  requestAnimationFrame(() => setPositioned(true));
                } else if (canFollow()) glideToEnd();
              }}>
              {/* Si la conversación la abre él (su presentación), el saludo fijo sobraría: saludaría dos veces. */}
              {messages[0]?.role === 'coach' ? null : <Bubble message={{ role: 'coach', text: greeting }} />}
              {messages.map((m) => (
                <Bubble key={m.id} message={m} onRequestChanges={requestChanges} onSpeak={dictation.stop} />
              ))}
              {/* Sugerencia de conversación: va al final de la conversación y se desplaza con ella. Con algo escrito o adjunto, sobra. */}
              {suggestions.length > 0 && !draft && !photo && !pdf ? (
              <View style={styles.suggestions}>
                {suggestions.map((text) => (
                  <Pressable
                    key={text}
                    accessibilityRole="button"
                    onPress={() => {
                      if (!fromCoach) markUsed(text);
                      // «Hoy peso…» necesita el número: se deja escrito para completarlo.
                      if (!fromCoach && text.endsWith('…')) {
                        setDraft(`${text.slice(0, -1)} `);
                        inputRef.current?.focus();
                        return;
                      }
                      followEnd();
                      send(text);
                    }}
                    style={[styles.suggestion, { borderColor: theme.sky, backgroundColor: theme.background }]}>
                    <ThemedText type="small" style={{ color: theme.aiText }}>
                      {text}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
              ) : null}
            </FadingScroll>

            {/* El cuadro de texto flota abajo sobre la conversación, que pasa por detrás: crece con lo que escribes y lleva dentro el botón de enviar. */}
            <View pointerEvents="box-none" style={[styles.dock, { bottom: dockBottom }]} onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}>
            {dictation.error ? (
              <ThemedText type="small" style={[styles.floatingText, { color: theme.textSecondary, backgroundColor: theme.background }]}>
                {dictation.error}
              </ThemedText>
            ) : null}
            {photoError ? (
              <ThemedText type="small" style={[styles.floatingText, { color: theme.textSecondary, backgroundColor: theme.background }]}>
                {photoError}
              </ThemedText>
            ) : null}
            <View style={[styles.inputBox, GLASS, { backgroundColor: theme.chatGlassAi, borderColor: theme.chatGlassAiEdge }]}>
              {pdf ? (
                <View style={[styles.pdfChip, { backgroundColor: theme.background }]}>
                  <ThemedText type="smallBold" numberOfLines={1} style={styles.pdfName}>
                    📄 {pdf.name}
                  </ThemedText>
                  <Pressable accessibilityRole="button" accessibilityLabel={t.coachChat.removeThePdf} onPress={() => setPdf(null)}>
                    <ThemedText type="smallBold">✕</ThemedText>
                  </Pressable>
                </View>
              ) : null}
              {photo ? (
                <View style={styles.attached}>
                  <Image source={{ uri: photo.url }} resizeMode="cover" style={styles.attachedImage} />
                  <Pressable accessibilityRole="button" accessibilityLabel={t.coachChat.removeThePhoto} onPress={() => setPhoto(null)} style={[styles.attachedRemove, { backgroundColor: theme.background }]}>
                    <ThemedText type="smallBold">✕</ThemedText>
                  </Pressable>
                </View>
              ) : null}
              <View style={styles.inputRow}>
              {photoSupported ? (
                <Pressable
                  accessibilityRole="button"
                  ref={keepKeyboard}
                  accessibilityLabel={t.coachChat.attachAPhotoOr}
                  onPress={() => void attachPhoto()}
                  style={[styles.send, { backgroundColor: theme.background }]}>
                  <CameraIcon color={theme.aiText} />
                </Pressable>
              ) : null}
              <TextInput
                ref={inputRef}
                accessibilityLabel={t.coachChat.writeToYourCoach}
                value={draft}
                onChangeText={setDraft}
                placeholder={t.coachChat.typeYourQuestion}
                placeholderTextColor={theme.textSecondary}
                autoComplete="off"
                multiline
                onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
                style={[
                  styles.input,
                  { color: theme.text, height: Math.min(INPUT_MAX_HEIGHT, Math.max(INPUT_MIN_HEIGHT, inputHeight)) },
                  { outlineStyle: 'none' } as object,
                ]}
              />
              {dictation.supported ? (
                <Pressable
                  accessibilityRole="button"
                  ref={keepKeyboard}
                  accessibilityLabel={t.coachChat.holdToDictate}
                  // Dos formas de usarlo: un toque empieza y otro toque para; o mantener pulsado graba mientras dure
                  // y al soltar se para. El texto queda en el cuadro para revisarlo y enviarlo.
                  onPressIn={() => {
                    pressedAt.current = Date.now();
                    stoppedOnPress.current = dictation.listening;
                    if (dictation.listening) {
                      dictation.stop();
                    } else {
                      // Que el micrófono no oiga la lectura.
                      stopSpeech();
                      dictationBase.current = draft.trim();
                      dictation.start();
                    }
                  }}
                  onPressOut={() => {
                    // Si el toque era para parar, ya está parado. Si se mantuvo pulsado un rato, al soltar se para.
                    if (stoppedOnPress.current) return;
                    if (Date.now() - pressedAt.current >= HOLD_MS) dictation.stop();
                  }}
                  style={[
                    styles.send,
                    { backgroundColor: dictation.listening ? theme.teal : theme.background },
                  ]}>
                  <MicIcon color={dictation.listening ? theme.onPrimary : theme.aiText} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                ref={keepKeyboard}
                accessibilityLabel={busy ? tr().coachChat.stop : tr().coachChat.send}
                disabled={!busy && !draft.trim() && !photo && !pdf}
                onPress={busy ? stop : submit}
                style={[styles.send, { backgroundColor: theme.teal, opacity: !busy && !draft.trim() && !photo && !pdf ? 0.4 : 1 }]}>
                {busy ? <StopIcon color={theme.onPrimary} /> : <ArrowUpIcon color={theme.onPrimary} />}
              </Pressable>
              </View>
            </View>
            </View>
          </View>
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 48 },
  full: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 49 },
  // La columna del chat: ocupa todo el ancho y, en pantallas anchas, se centra.
  column: { flex: 1, width: '100%', maxWidth: CHAT_MAX_WIDTH, alignSelf: 'center' },
  header: { position: 'absolute', left: 0, right: 0, zIndex: 2, height: HEADER_HEIGHT + Spacing.three, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: Spacing.three },
  close: { width: CLOSE_SIZE, height: CLOSE_SIZE, borderRadius: CLOSE_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  // Los puntos solos, en el hueco de la respuesta; con aviso, a su lado.
  waiting: { flexDirection: 'row', alignItems: 'center', minHeight: 22 },
  waitingDots: { marginLeft: -8 },
  card: {
    position: 'absolute',
    zIndex: 49,
    borderRadius: Radius.card,
    borderWidth: 1,
    ...({ boxShadow: '0 8px 28px rgba(0, 0, 0, 0.18)' } as object),
  },
  // Fila de la altura del icono, para que el saludo quede centrado con él.
  // (Un bocadillo de varias líneas la hace crecer hacia arriba.)
  greetingRow: { position: 'absolute', zIndex: 49, minHeight: COACH_ICON, justifyContent: 'center', alignItems: 'flex-end' },
  greeting: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
  },
  greetingText: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  // El comentario del entrenador tras un entreno: texto más grande que el saludo, con sitio para varias líneas.
  nudgeText: { flexShrink: 1, fontSize: 16, lineHeight: 23 },
  sideTail: {
    position: 'absolute',
    right: -TAIL / 2,
    top: '50%',
    marginTop: -TAIL / 2,
    width: TAIL,
    height: TAIL,
    borderTopWidth: 1,
    borderRightWidth: 1,
    transform: [{ rotate: '45deg' }],
  },
  sideTailLow: { top: 'auto', marginTop: 0, bottom: COACH_ICON / 2 - TAIL / 2 },
  // El contenedor se ajusta al contenido y solo encoge si no cabe (el bocadillo tiene un alto máximo).
  // Un margen arriba: la conversación no toca el borde de la pantalla (la parte de arriba de lo que se desplaza se corta ahí).
  // Un hueco debajo para que el texto no quede pegado al cuadro de escritura al hacer scroll.
  messagesBox: { flex: 1, marginTop: Spacing.three },
  dock: { position: 'absolute', left: 0, right: 0 },
  floatingText: { alignSelf: 'center', textAlign: 'center', borderRadius: Radius.pill, paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, marginBottom: Spacing.one },
  messages: { flex: 1 },
  // El hueco de abajo deja sitio para que un renglón nuevo se vea entero mientras la conversación se desliza hacia él.
  messagesContent: { padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row' },
  // Sin bocadillo en las respuestas, el aire es lo que separa un turno del siguiente.
  rowMine: { justifyContent: 'flex-end', marginVertical: Spacing.two },
  chartHolder: { flex: 1 },
  rowCoach: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '88%', borderRadius: Radius.card, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  answer: { flex: 1, paddingHorizontal: Spacing.one },
  activityBelow: { marginTop: Spacing.two },
  speakRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  speak: { alignSelf: 'center' },
  speakNotice: { flexShrink: 1 },
  // Las que no caben en una línea bajan a la siguiente: nunca se salen de la pantalla.
  // Mismo margen que el cuadro de texto y los mensajes.
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, justifyContent: 'flex-end' },
  suggestion: { borderWidth: 1, borderRadius: Radius.pill, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  // El cuadro del chat: la foto adjunta (si la hay) arriba, dentro, y debajo la fila de cámara, texto, micrófono y enviar.
  inputBox: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.four,
    padding: Spacing.two,
    borderRadius: 26,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  input: { flex: 1, paddingVertical: 0, paddingLeft: Spacing.one, fontSize: 16, lineHeight: 22 },
  photo: { width: 200, height: 200, borderRadius: Radius.card - 6, marginBottom: Spacing.one },
  pdfChip: { alignSelf: 'flex-start', maxWidth: '90%', flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: Spacing.two, marginLeft: Spacing.one, paddingVertical: Spacing.one + 2, paddingHorizontal: Spacing.three, borderRadius: 14 },
  pdfName: { flexShrink: 1 },
  attached: { alignSelf: 'flex-start', marginBottom: Spacing.two, marginLeft: Spacing.one },
  attachedImage: { width: 72, height: 72, borderRadius: 14 },
  attachedRemove: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
