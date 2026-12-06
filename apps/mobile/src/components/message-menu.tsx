import type { FriendEntry, FriendMessage } from '@trainer/shared';
import { useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** El menú de un mensaje: mantener pulsado. Responder, copiar y reenviar a otro amigo. */
export function MessageMenu({
  message,
  others,
  onClose,
  onReply,
  onCopy,
  onForward,
}: {
  message: FriendMessage;
  /** Los demás amigos, a quienes se puede reenviar. */
  others: FriendEntry[];
  onClose: () => void;
  onReply: () => void;
  onCopy: () => void;
  onForward: (to: FriendEntry) => void;
}) {
  const theme = useTheme();
  const [forwarding, setForwarding] = useState(false);
  // Al soltar el dedo tras mantener pulsado, el navegador manda un «clic fantasma» al fondo: no debe cerrar el menú recién abierto.
  const openedAt = useRef(Date.now());
  const closeFromBackdrop = () => {
    if (Date.now() - openedAt.current > 600) onClose();
  };
  const icon = { stroke: theme.text, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Fondo desenfocado: tocar fuera cierra. */}
        <Pressable accessibilityLabel="Cerrar" style={[styles.backdrop, backdrop]} onPress={closeFromBackdrop} />
        <View style={styles.content} pointerEvents="box-none">
          {/* El mensaje, para ver sobre cuál se actúa. */}
          <View
            style={[
              styles.preview,
              message.mine ? { alignSelf: 'flex-end', backgroundColor: theme.primary } : { alignSelf: 'flex-start', backgroundColor: theme.butter },
            ]}>
            <ThemedText numberOfLines={5} style={message.mine ? { color: theme.onPrimary } : undefined}>
              {message.text}
            </ThemedText>
          </View>

          <View style={[styles.menu, { backgroundColor: theme.background }]}>
            {forwarding ? (
              <>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heading}>
                  Reenviar a…
                </ThemedText>
                <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                  {others.length === 0 ? (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                      No tienes más amigos a quienes reenviarlo.
                    </ThemedText>
                  ) : null}
                  {others.map((friend) => (
                    <Row key={friend.id} label={`@${friend.username}`} onPress={() => onForward(friend)} lead={<Avatar name={friend.username} photoUrl={friend.photoUrl} size={30} />} />
                  ))}
                </ScrollView>
              </>
            ) : (
              <>
                <Row
                  label="Responder"
                  onPress={onReply}
                  lead={
                    <Svg width={22} height={22} viewBox="0 0 24 24">
                      <Path d="M10 8L4 13l6 5M4 13h9a7 7 0 017 7" {...icon} />
                    </Svg>
                  }
                />
                <Row
                  label="Copiar"
                  onPress={onCopy}
                  lead={
                    <Svg width={22} height={22} viewBox="0 0 24 24">
                      <Rect x={9} y={9} width={11} height={11} rx={2.5} {...icon} />
                      <Path d="M15 9V6.5A2.5 2.5 0 0012.5 4h-6A2.5 2.5 0 004 6.5v6A2.5 2.5 0 006.5 15H9" {...icon} />
                    </Svg>
                  }
                />
                <Row
                  label="Reenviar"
                  onPress={() => setForwarding(true)}
                  lead={
                    <Svg width={22} height={22} viewBox="0 0 24 24">
                      <Path d="M14 8l6 5-6 5M20 13h-9a7 7 0 00-7 7" {...icon} />
                    </Svg>
                  }
                />
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, lead, onPress }: { label: string; lead: ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.row}>
      <View style={styles.lead}>{lead}</View>
      <ThemedText>{label}</ThemedText>
    </Pressable>
  );
}

/** Desenfoque del fondo (solo web; en nativo, solo se oscurece). */
const backdrop = { backgroundColor: 'rgba(40, 28, 32, 0.35)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as object;

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: Spacing.three },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  content: { gap: Spacing.two, width: '100%', maxWidth: 420, alignSelf: 'center' },
  preview: { maxWidth: '85%', borderRadius: Radius.card, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  menu: { borderRadius: Radius.card, paddingVertical: Spacing.one, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three - 2, paddingHorizontal: Spacing.three },
  lead: { width: 30, alignItems: 'center' },
  heading: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
  list: { maxHeight: 280 },
  empty: { padding: Spacing.three },
});
