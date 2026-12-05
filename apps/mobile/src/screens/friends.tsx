import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { TabIcon } from '@/components/tab-icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Amigos: todavía sin hacer. Primero irá buscarse por nombre de usuario y enviarse entrenamientos. */
export function FriendsScreen() {
  const theme = useTheme();
  return (
    <Screen>
      <Card style={styles.card}>
        <View style={[styles.icon, { backgroundColor: theme.background }]}>
          <TabIcon name="amigos" size={34} color={theme.primaryText} />
        </View>
        <ThemedText type="smallBold">Muy pronto</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.text}>
          Aquí podrás añadir a tus amigos y enviaros entrenamientos.
        </ThemedText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five },
  icon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
