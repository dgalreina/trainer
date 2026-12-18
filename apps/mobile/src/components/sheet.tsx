import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useT } from '@/i18n';

/** Ventana centrada sobre un fondo atenuado; tocar fuera la cierra. El contenido hace scroll si no cabe. */
export function Sheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable accessibilityLabel={t.sheet.close} style={styles.backdrop} onPress={onClose} />
        <ThemedView type="background" style={styles.card}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.content}>{children}</View>
          </ScrollView>
        </ThemedView>
      </View>
    </Modal>
  );
}

/** Título centrado con una ✕ a la derecha, para las ventanas que no necesitan botón de cancelar. */
export function SheetTitle({ title, onClose }: { title: string; onClose: () => void }) {
  const t = useT();
  return (
    <View style={styles.titleRow}>
      <View style={styles.side} />
      <ThemedText type="smallBold" style={styles.title}>
        {title}
      </ThemedText>
      <Pressable accessibilityRole="button" accessibilityLabel={t.sheet.closeTheWindow} hitSlop={12} onPress={onClose} style={styles.side}>
        <ThemedText themeColor="textSecondary">✕</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center' },
  side: { width: 24, alignItems: 'flex-end' },
  root: { flex: 1, justifyContent: 'center', padding: Spacing.three },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  card: { maxHeight: '90%', borderRadius: Radius.card, padding: Spacing.three },
  content: { gap: Spacing.three },
});
