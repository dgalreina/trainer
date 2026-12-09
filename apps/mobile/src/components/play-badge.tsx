import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

export const PLAY_BADGE_SIZE = 20;

/** La marca de «este ejercicio tiene vídeo»: un play pequeño, que va en la esquina de abajo a la derecha del dibujo. */
export function PlayBadge() {
  const theme = useTheme();
  return (
    <View style={[styles.circle, { backgroundColor: theme.primaryText, borderColor: theme.background }]}>
      <View style={[styles.triangle, { borderLeftColor: theme.background }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: PLAY_BADGE_SIZE,
    height: PLAY_BADGE_SIZE,
    borderRadius: PLAY_BADGE_SIZE / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Un triángulo hecho con bordes; el margen lo centra a la vista (su peso cae a la izquierda).
  triangle: {
    width: 0,
    height: 0,
    marginLeft: 2,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 6,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
});
