import { CONTACT_EMAIL, DEVELOPER_NAME } from '@trainer/shared';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Button } from '@/components/form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** «Acerca de»: versión, quién la hace, contacto, textos legales y créditos. */
export function AboutScreen() {
  const router = useRouter();
  return (
    <Screen title="Acerca de" stacked fade onBack={() => (router.canGoBack() ? router.back() : router.replace('/yo'))}>
      <Card style={styles.card}>
        <ThemedText type="smallBold">Élite Trainer</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Versión {Constants.expoConfig?.version ?? '1.0.0'}
        </ThemedText>
        <ThemedText type="small">Desarrollada por {DEVELOPER_NAME}.</ThemedText>
        {CONTACT_EMAIL ? <ThemedText type="small">Contacto: {CONTACT_EMAIL}</ThemedText> : null}
      </Card>
      <Button title="Normas de uso" variant="secondary" onPress={() => router.push('/normas')} />
      <Button title="Política de privacidad" variant="secondary" onPress={() => router.push('/privacidad')} />
      <ThemedText type="small" themeColor="textSecondary">
        Élite Trainer no sustituye el consejo médico. Lo que ves y lo que dice el entrenador es orientativo.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Imágenes de referencia para las ilustraciones: free-exercise-db (dominio público); «Burpee 3 Hands Grounded», Wikimedia
        Commons (CC BY-SA 4.0); «HackSquatMachineExercise», GeorgeStepanek, Wikimedia Commons (CC BY-SA 3.0).
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.one },
});
