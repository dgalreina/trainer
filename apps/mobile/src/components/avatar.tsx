import { Image, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

/** La foto de perfil, redonda; sin ella (o sin aprobar), la inicial del nombre con un filo de color. `mine`: es la mía. */
export function Avatar({ name, photoUrl, size = 36, mine, official, plain }: { name: string; photoUrl?: string | null; size?: number; mine?: boolean; official?: boolean; /** Sin filo de color (cuando ya lo pone quien lo contiene). */ plain?: boolean }) {
  const t = useT();
  const theme = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  // Sin foto: la inicial con un filo del color de esa persona en el chat (amarillo la otra persona, salmón yo).
  const edge = plain || photoUrl || official ? null : { borderWidth: 2, borderColor: mine ? theme.primary : theme.butterEdge };
  return (
    <View style={[styles.box, box, { backgroundColor: theme.background }, edge]}>
      {official ? (
        // La cuenta oficial lleva el logo de la app.
        <Image accessibilityLabel={name} source={require('@/assets/images/icon.png')} style={box} resizeMode="cover" />
      ) : photoUrl ? (
        <Image accessibilityLabel={t.avatar.photoOf(name)} source={{ uri: photoUrl }} style={box} resizeMode="cover" />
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
