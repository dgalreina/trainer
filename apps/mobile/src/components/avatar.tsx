import { Image, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/** La foto de perfil, redonda; sin ella (o sin aprobar), la inicial del nombre con un filo de color. `mine`: es la mía. */
export function Avatar({ name, photoUrl, size = 36, mine }: { name: string; photoUrl?: string | null; size?: number; mine?: boolean }) {
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  // Sin foto: la inicial con un filo del color de esa persona en el chat (amarillo la otra persona, salmón yo).
  const edge = photoUrl ? null : { borderWidth: 2, borderColor: mine ? theme.primary : theme.butterEdge };
  return (
    <View style={[styles.box, box, { backgroundColor: theme.background }, edge]}>
      {photoUrl ? (
        <Image accessibilityLabel={`Foto de ${name}`} source={{ uri: photoUrl }} style={box} resizeMode="cover" />
      ) : (
        <ThemedText type="smallBold" style={{ color: theme.primaryText, fontSize: Math.round(size * 0.42) }}>
          {name.charAt(0).toUpperCase()}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
