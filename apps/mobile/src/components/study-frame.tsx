import { STUDY_FRAME_RATIO, type StudyCrop } from '@trainer/shared';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { STUDY_SILHOUETTES } from '@/lib/study-silhouettes';

/**
 * El encuadre de las fotos del «Estudio»: un marco alto y estrecho para que se vea la persona y no la habitación. No se
 * recorta la imagen: solo se guarda qué trozo enseñar, así que siempre se puede reajustar y verla entera.
 */

/** Una foto y su tamaño en píxeles. */
interface Picture {
  url: string;
  width: number;
  height: number;
}

/** Cuánto se puede ampliar respecto a lo que llena el marco, y reducir respecto a ver la foto entera. */
const MAX_ZOOM = 4;
const MIN_OF_WHOLE = 0.6;
/** Lo mínimo del marco que la foto debe seguir ocupando al arrastrarla. */
const KEEP = 0.3;

/** Mientras no se encuadre: lo más grande que cabe, por el centro. */
export function defaultCrop(width: number, height: number): StudyCrop {
  const ratio = width / height;
  if (ratio > STUDY_FRAME_RATIO) {
    const part = STUDY_FRAME_RATIO / ratio;
    return { x: (1 - part) / 2, y: 0, width: part, height: 1 };
  }
  const part = ratio / STUDY_FRAME_RATIO;
  return { x: 0, y: (1 - part) / 2, width: 1, height: part };
}

/**
 * Un encuadre guardado, llevado a la proporción actual del marco: se conservan su altura y su centro y cambian solo los
 * lados. Así los que se hicieron con otra proporción no se deforman.
 */
function fitted(crop: StudyCrop, photo: Picture): StudyCrop {
  const width = (crop.height * photo.height * STUDY_FRAME_RATIO) / photo.width;
  return { ...crop, x: crop.x + (crop.width - width) / 2, width };
}

/** El trozo elegido de una foto, llenando un hueco de la proporción del marco. */
export function FramedPhoto({ photo, crop, width }: { photo: Picture; crop: StudyCrop | null; width: number }) {
  const height = width / STUDY_FRAME_RATIO;
  const part = crop ? fitted(crop, photo) : defaultCrop(photo.width, photo.height);
  const imageWidth = width / part.width;
  const imageHeight = height / part.height;
  return (
    // Donde el marco se sale de la foto queda en blanco.
    <View style={{ width, height, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
      <Image
        source={{ uri: photo.url }}
        // La imagen no debe llevarse los toques ni abrir el menú de iOS al mantener pulsado.
        pointerEvents="none"
        style={{ position: 'absolute', width: imageWidth, height: imageHeight, left: -part.x * imageWidth, top: -part.y * imageHeight }}
      />
    </View>
  );
}

interface Position {
  /** Píxeles de pantalla por píxel de la foto. */
  scale: number;
  /** Dónde queda la esquina de la foto respecto al marco. */
  x: number;
  y: number;
}

/** Pantalla para encuadrar: se mueve arrastrando y se amplía con dos dedos (o con la rueda del ratón). */
export function FrameEditor({
  photo,
  shape,
  crop,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  photo: Picture;
  /** Qué silueta: la postura, con `_mujer` si toca (como los dibujos de ejemplo). */
  shape: string;
  crop: StudyCrop | null;
  busy?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (crop: StudyCrop) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // El marco, lo más grande que quepa dejando sitio para la explicación y los botones.
  const height = Math.round(Math.min(window.height - insets.top - insets.bottom - 230, (window.width - 2 * Spacing.four) / STUDY_FRAME_RATIO));
  const width = Math.round(height * STUDY_FRAME_RATIO);

  // Se puede reducir hasta ver la foto entera y algo más: así una foto sin piernas se coloca a su altura en la silueta.
  const min = Math.min(width / photo.width, height / photo.height) * MIN_OF_WHOLE;
  const max = Math.max(width / photo.width, height / photo.height) * MAX_ZOOM;
  const clampScale = (scale: number) => Math.min(Math.max(scale, min), max);
  const place = (scale: number, x: number, y: number): Position => {
    const s = clampScale(scale);
    return {
      scale: s,
      x: Math.min(width * (1 - KEEP), Math.max(width * KEEP - photo.width * s, x)),
      y: Math.min(height * (1 - KEEP), Math.max(height * KEEP - photo.height * s, y)),
    };
  };
  const [position, setPosition] = useState<Position>(() => {
    const part = crop ? fitted(crop, photo) : defaultCrop(photo.width, photo.height);
    const scale = width / (part.width * photo.width);
    return place(scale, -part.x * photo.width * scale, -part.y * photo.height * scale);
  });
  const live = useRef(position);
  live.current = position;
  // El área de los gestos: dentro de un `Modal`, el nodo aparece después del primer pintado.
  const [box, setBox] = useState<ComponentRef<typeof View> | null>(null);

  /** Cambia la ampliación dejando fijo el punto (`cx`, `cy`) del marco. */
  const zoomAt = (factor: number, cx: number, cy: number) => {
    const p = live.current;
    const scale = clampScale(p.scale * factor);
    const k = scale / p.scale;
    setPosition(place(scale, cx - (cx - p.x) * k, cy - (cy - p.y) * k));
  };

  // Arrastrar, pellizcar y rueda: con eventos del navegador (punteros), que funcionan igual con dedo y con ratón.
  useEffect(() => {
    const el = box as unknown as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const pointers = new Map<number, { x: number; y: number }>();
    let lastDistance = 0;
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        lastDistance = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const before = pointers.get(e.pointerId);
      if (!before) return;
      const now = local(e);
      pointers.set(e.pointerId, now);
      if (pointers.size === 1) {
        const p = live.current;
        const next = place(p.scale, p.x + now.x - before.x, p.y + now.y - before.y);
        live.current = next;
        setPosition(next);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastDistance > 0) zoomAt(distance / lastDistance, (a.x + b.x) / 2, (a.y + b.y) / 2);
        lastDistance = distance;
      }
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      lastDistance = 0;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
    // `place` y `zoomAt` solo dependen de la foto y del tamaño del marco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, photo, width, height]);

  const confirm = () => {
    const p = live.current;
    onConfirm({
      x: -p.x / (photo.width * p.scale),
      y: -p.y / (photo.height * p.scale),
      width: width / (photo.width * p.scale),
      height: height / (photo.height * p.scale),
    });
  };

  return (
    <Modal visible animationType="fade" onRequestClose={busy ? () => undefined : onCancel}>
      <ThemedView style={[styles.root, { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.three }]}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          Mueve la foto con un dedo y amplíala o redúcela con dos, hasta que encajes más o menos en la silueta. Si no sales de cuerpo entero, no pasa nada.
        </ThemedText>
        <View
          ref={setBox}
          testID="study-frame"
          // `touch-action: none`: sin esto, el navegador usa el gesto para desplazar la página en vez de mover la foto.
          style={[{ width, height, overflow: 'hidden', backgroundColor: '#FFFFFF', borderColor: theme.backgroundSelected }, styles.frame, touchNone]}>
          <Image
            source={{ uri: photo.url }}
            pointerEvents="none"
            style={{ position: 'absolute', width: photo.width * position.scale, height: photo.height * position.scale, left: position.x, top: position.y }}
          />
          <Silhouette shape={shape} width={width} height={height} />
        </View>
        <View style={styles.buttons}>
          {error ? <ThemedText type="small" style={[styles.center, { color: theme.danger }]}>{error}</ThemedText> : null}
          <Button title="Usar este encuadre" loading={busy} onPress={confirm} />
          <Button title="Cancelar" variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      </ThemedView>
    </Modal>
  );
}

/**
 * Una persona punteada y holgada en la postura de la foto, solo como referencia de tamaño y altura (los trazados salen de
 * los dibujos de ejemplo: `scripts/make-study-silhouettes.py`). Línea blanca sobre otra oscura para que se vea con
 * cualquier fondo.
 */
function Silhouette({ shape, width, height }: { shape: string; width: number; height: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height} viewBox="0 0 72 160">
        {[
          { color: 'rgba(0,0,0,0.35)', size: 0.9 },
          { color: '#FFFFFF', size: 0.45 },
        ].map((line) => (
          <Path
            key={line.color}
            d={STUDY_SILHOUETTES[shape]}
            fill="none"
            stroke={line.color}
            strokeWidth={line.size}
            strokeDasharray="2.2 1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </Svg>
    </View>
  );
}

const touchNone = { touchAction: 'none', cursor: 'grab' } as object;

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.four, gap: Spacing.two },
  center: { textAlign: 'center' },
  frame: { borderWidth: 1 },
  buttons: { alignSelf: 'stretch', gap: Spacing.two },
});
