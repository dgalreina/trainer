'use no memo';

import { createElement, type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { isValidISODate, todayISO } from '@/lib/dates';

/**
 * Hace que tocar lo de dentro (por ejemplo una fecha) abra el selector de fecha del propio móvil, sin ventanas nuestras: al
 * elegir y aceptar, avisa con el día nuevo. Es un `<input type="date">` invisible encima, así que el sistema pone su calendario.
 * Solo web por ahora (en la app nativa se hará con el selector del sistema).
 */
export function DateTap({
  value,
  label,
  onPick,
  style,
  children,
}: {
  value: string;
  label: string;
  onPick: (day: string) => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View style={style}>
      {children}
      {Platform.OS === 'web'
        ? createElement('input', {
            type: 'date',
            value,
            max: todayISO(),
            'aria-label': label,
            onChange: (event: { target: { value: string } }) => {
              const day = event.target.value;
              if (isValidISODate(day) && day <= todayISO() && day !== value) onPick(day);
            },
            style: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 0, padding: 0 },
          })
        : null}
    </View>
  );
}
