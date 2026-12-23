import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/**
 * La marca de «este ejercicio tiene vídeo», en la esquina de abajo a la derecha del dibujo: solo un triángulo pequeño en
 * salmón, discreto a propósito. El hueco de alrededor es para que sea fácil de tocar. También la llevan los
 * ejercicios estáticos, que tienen foto y ficha en vez de vídeo.
 */
export function PlayBadge() {
  const theme = useTheme();
  return (
    <View style={styles.box}>
      <View style={[styles.triangle, { borderLeftColor: theme.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  // Un triángulo hecho con bordes.
  triangle: {
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
});
