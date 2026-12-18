import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { Button } from '@/components/form';
import { Sheet } from '@/components/sheet';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import type { PickedPhoto } from '@/lib/photo';
import { useT } from '@/i18n';

/** Lado del círculo en pantalla (px). */
const VIEW = 280;
/** Cuánto se puede ampliar respecto a lo mínimo que llena el círculo. */
const MAX_ZOOM = 5;

interface Frame {
  /** Píxeles de pantalla por píxel de la foto. */
  scale: number;
  /** Dónde queda la esquina de la foto respecto al círculo (≤ 0: la foto siempre llena el círculo). */
  x: number;
  y: number;
}

/**
 * Encuadrar la foto de perfil: se mueve arrastrando y se amplía o reduce con dos dedos (o con la rueda del ratón).
 * La foto nunca deja huecos dentro del círculo. «Usar esta foto» devuelve el cuadrado que se ve en el círculo,
 * en píxeles de la foto de trabajo.
 */
export function PhotoCropper({
  photo,
  busy,
  onCancel,
  onAnother,
  onConfirm,
}: {
  photo: PickedPhoto;
  busy?: boolean;
  onCancel: () => void;
  /** «Elegir otra foto»: vuelve al selector y, si se elige otra, sustituye a esta. */
  onAnother: () => void;
  onConfirm: (crop: { x: number; y: number; side: number }) => void;
}) {
  const t = useT();
  const theme = useTheme();
  const min = VIEW / Math.min(photo.width, photo.height);
  const place = (scale: number, x: number, y: number): Frame => {
    const s = Math.min(Math.max(scale, min), min * MAX_ZOOM);
    return {
      scale: s,
      x: Math.min(0, Math.max(VIEW - photo.width * s, x)),
      y: Math.min(0, Math.max(VIEW - photo.height * s, y)),
    };
  };
  // Al empezar, la foto llena el círculo y está centrada.
  const [frame, setFrame] = useState<Frame>(() => place(min, (VIEW - photo.width * min) / 2, (VIEW - photo.height * min) / 2));
  const live = useRef(frame);
  live.current = frame;
  const box = useRef<ComponentRef<typeof View>>(null);

  /** Cambia la ampliación dejando fijo el punto (`cx`, `cy`) del círculo. */
  const zoomAt = (factor: number, cx: number, cy: number) => {
    const f = live.current;
    const scale = Math.min(Math.max(f.scale * factor, min), min * MAX_ZOOM);
    const k = scale / f.scale;
    setFrame(place(scale, cx - (cx - f.x) * k, cy - (cy - f.y) * k));
  };

  // Arrastrar, pellizcar y rueda: con eventos del navegador (punteros), que funcionan igual con dedo y con ratón.
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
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
        const f = live.current;
        setFrame(place(f.scale, f.x + now.x - before.x, f.y + now.y - before.y));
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
    // `place` y `zoomAt` solo dependen de la foto, que no cambia mientras está abierta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  const confirm = () => {
    const f = live.current;
    onConfirm({ x: -f.x / f.scale, y: -f.y / f.scale, side: VIEW / f.scale });
  };

  return (
    <Sheet visible onClose={busy ? () => undefined : onCancel}>
      <ThemedText type="smallBold" style={styles.center}>
        {t.photoCropper.frameYourPhoto}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {t.photoCropper.moveThePhotoWith}
      </ThemedText>
      <View
        ref={box}
        // `touch-action: none`: sin esto, el navegador usa el gesto para desplazar la página en vez de mover la foto.
        style={[styles.circle, { borderColor: theme.primary, backgroundColor: theme.backgroundElement }, touchNone]}>
        <Image
          source={{ uri: photo.url }}
          style={{
            position: 'absolute',
            width: photo.width * frame.scale,
            height: photo.height * frame.scale,
            left: frame.x,
            top: frame.y,
          }}
          // La imagen no debe llevarse los toques ni abrir el menú de iOS al mantener pulsado.
          pointerEvents="none"
        />
      </View>
      <Button title={t.photoCropper.useThisPhoto} loading={busy} onPress={confirm} />
      <Button title={t.photoCropper.chooseAnotherPhoto} variant="secondary" disabled={busy} onPress={onAnother} />
      <Button title={t.photoCropper.cancel} variant="secondary" disabled={busy} onPress={onCancel} />
    </Sheet>
  );
}

const touchNone = { touchAction: 'none', cursor: 'grab' } as object;

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  circle: { width: VIEW, height: VIEW, borderRadius: VIEW / 2, borderWidth: 3, overflow: 'hidden', alignSelf: 'center' },
});
