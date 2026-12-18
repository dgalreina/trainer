import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { buzz } from '@/lib/haptics';
import { useT } from '@/i18n';

/**
 * Cuánto hay que mantener pulsado (ms), según lo que se juegue:
 * - crítico (borrar todo lo importante): `HOLD_CRITICAL_MS`, con el globo de aviso (`warning`);
 * - normal (por defecto, p. ej. Finalizar): `HOLD_MS`;
 * - ligero (aceptar, pedir un análisis a la IA): `HOLD_LIGHT_MS`.
 */
const HOLD_MS = 2000;
export const HOLD_LIGHT_MS = 1100;
export const HOLD_CRITICAL_MS = 5000;
/** Cuánto tarda la barra en volver si se suelta antes (ms). */
const RELEASE_MS = 180;
/** Si el dedo se mueve más que esto (px), era un gesto para desplazar la pantalla: se cancela. */
const MOVE_CANCEL_PX = 12;
/** Cuánto se queda a la vista el aviso de «Mantén pulsado» (ms). */
const HINT_MS = 1800;

/**
 * Un botón que hay que mantener pulsado: una barra lo va rellenando y, al llenarse, hace la acción (sin esperar a que se
 * suelte). Sustituye a las ventanas de «¿Seguro?»: evita los toques sin querer sin interrumpir. Si se suelta antes, la
 * barra vuelve y el botón dice que hay que mantenerlo pulsado.
 */
export function HoldButton({
  title,
  caption,
  hint,
  warning,
  duration = HOLD_MS,
  onConfirm,
  loading,
  tone = 'primary',
  compact,
  disabled,
}: {
  title: string;
  /** Una segunda línea más pequeña bajo el título («Mantén pulsado»). */
  caption?: string;
  /**
   * Para lo irreversible: mientras se mantiene pulsado sale este aviso encima (el dedo taparía lo de dentro) y el botón
   * dice «Suelta para cancelar».
   */
  warning?: string;
  /** Cuánto hay que mantener pulsado (ms): más para lo que no tiene vuelta atrás. */
  duration?: number;
  /** Lo que dice el botón al soltar antes de tiempo: «Mantén pulsado para finalizar». */
  hint: string;
  onConfirm: () => void;
  loading?: boolean;
  /**
   * `danger`: para borrar o bloquear; suave (fondo rosado y barra roja translúcida), no un rojo fuerte. `ai`: lo que pide
   * algo a la IA; azulado que se rellena de verde azulado (los colores de la IA).
   */
  tone?: 'primary' | 'danger' | 'quiet' | 'ai';
  /** Más bajo y que se reparte el ancho con otros, para ponerlo junto a otro botón. */
  compact?: boolean;
  /** Apagado: no reacciona (por ejemplo, «Nueva semana» sin nada que quitar). */
  disabled?: boolean;
}) {
  const t = useT();
  const theme = useTheme();
  const danger = tone === 'danger';
  const quiet = tone === 'quiet';
  const ai = tone === 'ai';
  const labelColor = danger ? theme.danger : quiet ? theme.text : ai ? theme.aiText : theme.onPrimary;
  const progress = useRef(new Animated.Value(0)).current;
  const [showHint, setShowHint] = useState(false);
  const [pressing, setPressing] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Hay una pulsación en marcha (ni completada ni cancelada).
  const holding = useRef(false);
  const start = useRef({ x: 0, y: 0 });

  useEffect(
    () => () => {
      holding.current = false;
      progress.stopAnimation();
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [progress],
  );

  function clearHint() {
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = null;
    setShowHint(false);
  }

  function empty() {
    Animated.timing(progress, { toValue: 0, duration: RELEASE_MS, useNativeDriver: false }).start();
  }

  function begin(e: GestureResponderEvent) {
    if (loading || disabled) return;
    clearHint();
    holding.current = true;
    setPressing(true);
    start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: false }).start(
      ({ finished }) => {
        if (!finished || !holding.current) return;
        holding.current = false;
        setPressing(false);
        // Solo vibra en Android: Safari no lo permite (en la app nativa irá con expo-haptics).
        buzz(30);
        progress.setValue(0);
        onConfirm();
      },
    );
  }

  function release() {
    if (!holding.current) return;
    holding.current = false;
    setPressing(false);
    empty();
    // Con la segunda línea («Mantén pulsado») ya está dicho: el botón no cambia de texto.
    if (caption) return;
    setShowHint(true);
    hintTimer.current = setTimeout(() => setShowHint(false), HINT_MS);
  }

  function move(e: GestureResponderEvent) {
    if (!holding.current) return;
    // En la web este aviso trae el evento del navegador, sin normalizar: la posición está en `touches`.
    const touch = (e.nativeEvent as unknown as { touches?: { pageX: number; pageY: number }[] }).touches?.[0];
    const { pageX, pageY } = touch ?? e.nativeEvent;
    if (Math.hypot(pageX - start.current.x, pageY - start.current.y) > MOVE_CANCEL_PX) cancel();
  }

  // Cancelada sin querer pulsar (se estaba desplazando la pantalla): sin aviso.
  function cancel() {
    if (!holding.current) return;
    holding.current = false;
    setPressing(false);
    empty();
  }

  const button = (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t.holdButton.hold}
      disabled={loading || disabled}
      onPressIn={begin}
      onPressOut={release}
      onTouchMove={move}
      onTouchCancel={cancel}
      // Sin esto, mantener pulsado abre el menú del navegador (Android) y corta la pulsación.
      {...({ onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } as object)}
      style={[
        styles.button,
        // En Android el navegador se queda el gesto (desplazar la página o la pulsación larga) y lo corta con un
        // «touchcancel» a mitad de camino: con esto el botón se queda con el dedo hasta soltarlo.
        noGesture,
        compact && styles.compact,
        Boolean(caption) && styles.captioned,
        danger
          ? { backgroundColor: theme.dangerSoft, borderWidth: 0 }
          : quiet
            ? { backgroundColor: theme.backgroundSelected, borderWidth: 0 }
            : ai
              ? { backgroundColor: theme.skySoft, borderColor: theme.sky }
              : { backgroundColor: theme.primarySoft, borderColor: theme.primary },
        disabled && { opacity: 0.45 },
      ]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          {
            backgroundColor: danger ? theme.danger : ai ? theme.teal : theme.primary,
            opacity: danger ? 0.3 : quiet ? 0.45 : ai ? 0.8 : 1,
            width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          },
        ]}
      />
      <View pointerEvents="none" style={styles.label}>
        {loading ? (
          <ActivityIndicator color={labelColor} />
        ) : (
          // Cifras de ancho fijo: el tiempo de «Finalizar · 12:34» no hace bailar el texto cada segundo.
          <ThemedText type="smallBold" numberOfLines={1} style={{ color: labelColor, fontVariant: ['tabular-nums'] }}>
            {showHint ? hint : pressing && warning ? t.holdButton.releaseToCancel : title}
          </ThemedText>
        )}
        {caption && !loading && !showHint && !(pressing && warning) ? (
          <ThemedText type="small" style={[styles.caption, { color: labelColor }]}>
            {caption}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );

  if (!warning) return button;
  return (
    <View>
      {pressing ? (
        <View pointerEvents="none" style={styles.warningSlot}>
          <View style={[styles.balloon, balloonShadow]}>
            <View style={[styles.warning, { backgroundColor: theme.background }]}>
              <ThemedText type="small" style={styles.centered}>
                {warning}
              </ThemedText>
            </View>
            {/* La puntita del globo, hacia el botón. */}
            <View style={[styles.tail, { backgroundColor: theme.background }]} />
          </View>
        </View>
      ) : null}
      {button}
    </View>
  );
}

const balloonShadow = (
  Platform.OS === 'web' ? { filter: 'drop-shadow(0 4px 14px rgba(60, 30, 40, 0.18))' } : { boxShadow: '0 4px 14px rgba(60, 30, 40, 0.18)' }
) as object;

const noGesture = (Platform.OS === 'web' ? { touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } : {}) as object;

const styles = StyleSheet.create({
  button: {
    borderRadius: Radius.control,
    borderWidth: 1.5,
    paddingVertical: Spacing.three - 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    overflow: 'hidden',
  },
  compact: { flex: 1, minHeight: 44, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  label: { alignItems: 'center' },
  caption: { fontSize: 11, lineHeight: 14, opacity: 0.75 },
  captioned: { height: 48, paddingVertical: 0 },
  // Por encima del botón y separado de él, para que se lea con el dedo puesto.
  warningSlot: { position: 'absolute', left: 0, right: 0, bottom: '100%', paddingBottom: Spacing.two, alignItems: 'center', zIndex: 5 },
  balloon: { maxWidth: 280, alignItems: 'center' },
  warning: { borderRadius: 18, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two + 2 },
  centered: { textAlign: 'center' },
  tail: { width: 14, height: 14, marginTop: -7, borderBottomRightRadius: 3, transform: [{ rotate: '45deg' }] },
});
