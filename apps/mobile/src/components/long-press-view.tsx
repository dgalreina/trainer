import { useEffect, useRef, type ReactNode } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { buzz } from '@/lib/haptics';

/** Cuánto hay que mantener el dedo (ms) y cuánto se puede mover (px) antes de que deje de contar como pulsación larga. */
const LONG_PRESS_MS = 350;
const SLOP_PX = 10;

/**
 * Una zona en la que mantener pulsado abre algo (con vibración donde se puede). Va con temporizador propio y no con
 * `Pressable.onLongPress`, que en la web con el dedo no disparaba: el resto de la app hace igual. Mover el dedo (un
 * gesto para desplazar la lista) lo cancela. Con el ratón, el botón derecho hace lo mismo.
 */
export function LongPressView({
  onLongPress,
  style,
  children,
  accessibilityLabel,
}: {
  onLongPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityLabel?: string;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const latest = useRef(onLongPress);
  latest.current = onLongPress;
  const fired = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  // En la web el aviso trae el evento del navegador sin normalizar: la posición está en `touches[0]`.
  const point = (e: GestureResponderEvent) => {
    const native = e.nativeEvent as unknown as { touches?: { pageX: number; pageY: number }[]; pageX?: number; pageY?: number };
    const touch = native.touches?.[0] ?? native;
    return { x: touch.pageX ?? 0, y: touch.pageY ?? 0 };
  };

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={style}
      onTouchStart={(e) => {
        start.current = point(e);
        fired.current = false;
        clear();
        timer.current = setTimeout(() => {
          timer.current = null;
          fired.current = true;
          buzz(20);
          latest.current();
        }, LONG_PRESS_MS);
      }}
      onTouchMove={(e) => {
        const p = point(e);
        if (Math.hypot(p.x - start.current.x, p.y - start.current.y) > SLOP_PX) clear();
      }}
      onTouchEnd={(e) => {
        clear();
        // Tras una pulsación larga se cancela el clic que el navegador manda al soltar (caería sobre lo que se acaba de abrir).
        if (fired.current) e.preventDefault?.();
      }}
      onTouchCancel={clear}
      // El menú del navegador (botón derecho, o mantener pulsado en Android) abre el nuestro.
      {...({
        onContextMenu: (e: { preventDefault: () => void }) => {
          e.preventDefault();
          clear();
          latest.current();
        },
      } as object)}>
      {children}
    </View>
  );
}
