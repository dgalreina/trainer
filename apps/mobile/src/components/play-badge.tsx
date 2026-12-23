import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * La marca de «este ejercicio tiene vídeo», en la esquina de abajo a la derecha del dibujo: solo un triángulo pequeño en
 * salmón, discreto a propósito. El hueco de alrededor es para que sea fácil de tocar. Con `still` (ejercicio estático, que
 * tiene foto y ficha pero no vídeo) es una «i».
 */
export function PlayBadge({ still = false }: { still?: boolean }) {
  const theme = useTheme();
  if (still) {
    return (
      <View style={styles.box}>
        <ThemedText type="smallBold" themeColor="primaryText">
          i
        </ThemedText>
      </View>
    );
  }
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
