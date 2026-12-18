import { CONTACT_EMAIL, DEVELOPER_NAME } from '@trainer/shared';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Button } from '@/components/form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useT } from '@/i18n';

/** «Acerca de»: versión, quién la hace, contacto, textos legales y créditos. */
export function AboutScreen() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen title={t.about.about} stacked fade onBack={() => (router.canGoBack() ? router.back() : router.replace('/yo'))}>
      <Card style={styles.card}>
        <ThemedText type="smallBold">Horyzon</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t.about.version(Constants.expoConfig?.version ?? '1.0.0')}
        </ThemedText>
        <ThemedText type="small">{t.about.developedBy(DEVELOPER_NAME)}</ThemedText>
        {CONTACT_EMAIL ? <ThemedText type="small">{t.about.contact(CONTACT_EMAIL)}</ThemedText> : null}
      </Card>
      <Button title={t.about.termsOfUse} variant="secondary" onPress={() => router.push('/normas')} />
      <Button title={t.about.privacyPolicy} variant="secondary" onPress={() => router.push('/privacidad')} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.about.horyzonIsNotA}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.about.referenceImagesForThe}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.one },
});
