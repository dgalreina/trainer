import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { LEGAL_DOCS, type LegalDocId } from '@/lib/legal-texts';
import { useT } from '@/i18n';

/** El texto de las normas o de la privacidad. */
export function LegalDocument({ id }: { id: LegalDocId }) {
  const t = useT();
  const doc = LEGAL_DOCS[id];
  return (
    <View style={styles.doc}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.legalDocument.updatedOn(doc.updated)}
      </ThemedText>
      {doc.sections.map((section) => (
        <View key={section.heading} style={styles.section}>
          <ThemedText type="smallBold">{section.heading}</ThemedText>
          {section.body.map((text) => (
            <ThemedText key={text} type="small">
              {text}
            </ThemedText>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  doc: { gap: Spacing.three },
  section: { gap: Spacing.two },
});
