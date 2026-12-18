'use no memo';

import { REPORT_REASONS, type FriendEntry, type FriendMessage, type ReportReason } from '@trainer/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tr, useT } from '@/i18n';

/** El menú de un mensaje: mantener pulsado. Responder, copiar, reenviar a otro amigo, denunciar (si es de la otra persona) y eliminar para mí. */
export function MessageMenu({
  message,
  others,
  onClose,
  onReply,
  onCopy,
  onForward,
  friendName,
  onReport,
  onBlock,
  onDelete,
  reportable = true,
  blockable = true,
  forwardable = true,
}: {
  message: FriendMessage;
  /** Los demás amigos, a quienes se puede reenviar. */
  others: FriendEntry[];
  onClose: () => void;
  onReply: () => void;
  onCopy: () => void;
  onForward: (to: FriendEntry) => void;
  /** Su nombre de usuario, para ofrecer bloquearlo tras el reporte. */
  friendName: string;
  /** Envía el reporte; devuelve si se ha podido (si no, quien llama cierra el menú con el aviso). */
  onReport: (reason: ReportReason) => Promise<boolean>;
  onBlock: () => void;
  onDelete: () => void;
  /** Con la cuenta oficial no hay a quién reportar; desde su bandeja tampoco se reenvía. */
  reportable?: boolean;
  /** Desde la bandeja oficial se reporta, pero no se ofrece bloquear. */
  blockable?: boolean;
  forwardable?: boolean;
}) {
  const t = useT();
  const theme = useTheme();
  const [step, setStep] = useState<'menu' | 'forward' | 'report' | 'reported'>('menu');
  const [sending, setSending] = useState(false);
  const sendReport = async (reason: ReportReason) => {
    if (sending) return;
    setSending(true);
    const ok = await onReport(reason);
    setSending(false);
    // Enviado: se ofrece bloquear a esa persona. Si falló, quien llama ya ha cerrado el menú con el aviso.
    if (ok) setStep('reported');
  };
  // Al soltar el dedo tras mantener pulsado, el navegador manda un «clic fantasma» al fondo: no debe cerrar el menú recién abierto.
  const openedAt = useRef(Date.now());
  // El menú entra con un pequeño «pop»; el fondo, no.
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(pop, { toValue: 1, duration: 130, useNativeDriver: false }).start();
  }, [pop]);
  const closeFromBackdrop = () => {
    if (Date.now() - openedAt.current > 600) onClose();
  };
  const icon = { stroke: theme.text, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

  return (
    // Sin animación del Modal: el fondo ya sale desenfocado desde el primer instante (con un fundido salía oscuro y
    // el desenfoque llegaba un momento después). Solo el menú entra con una pequeña animación.
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Fondo desenfocado: tocar fuera cierra. */}
        <Pressable accessibilityLabel={t.messageMenu.close} style={[styles.backdrop, backdrop]} onPress={closeFromBackdrop} />
        <Animated.View style={[styles.content, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }]} pointerEvents="box-none">
          {/* El mensaje, para ver sobre cuál se actúa. */}
          <View
            style={[
              styles.preview,
              message.mine ? { alignSelf: 'flex-end', backgroundColor: theme.primary } : { alignSelf: 'flex-start', backgroundColor: theme.butter },
            ]}>
            <ThemedText numberOfLines={5} style={message.mine ? { color: theme.onPrimary } : undefined}>
              {message.text || (message.image ? (message.image.viewOnce ? t.messageMenu.viewOncePhoto : tr().messageMenu.photoLabel) : '')}
            </ThemedText>
          </View>

          <View style={[styles.menu, { backgroundColor: theme.background }]}>
            {step === 'forward' ? (
              <>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heading}>
                  {t.messageMenu.forwardTo}
                </ThemedText>
                <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                  {others.length === 0 ? (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                      {t.messageMenu.youHaveNoMore}
                    </ThemedText>
                  ) : null}
                  {others.map((friend) => (
                    <Row key={friend.id} label={friend.official ? friend.username : `@${friend.username}`} onPress={() => onForward(friend)} lead={<Avatar name={friend.username} photoUrl={friend.photoUrl} official={friend.official} size={30} />} />
                  ))}
                </ScrollView>
              </>
            ) : step === 'report' ? (
              <>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heading}>
                  {t.messageMenu.whatSWrongWith}
                </ThemedText>
                {REPORT_REASONS.map((reason) => (
                  <Row key={reason} label={t.sharedLabels.reportReason[reason]} onPress={() => void sendReport(reason)} />
                ))}
              </>
            ) : step === 'reported' ? (
              <>
                <ThemedText type="smallBold" style={styles.heading}>
                  {t.messageMenu.reportSentThankYou}
                </ThemedText>
                {blockable ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.heading}>
                      {t.messageMenu.doYouAlsoWant(friendName)}
                    </ThemedText>
                    <Row label={t.messageMenu.block(friendName)} danger onPress={onBlock} />
                    <Row label={t.messageMenu.noThanks} onPress={onClose} />
                  </>
                ) : (
                  <Row label={t.messageMenu.close} onPress={onClose} />
                )}
              </>
            ) : (
              <>
                <Row
                  label={t.messageMenu.reply}
                  onPress={onReply}
                  lead={
                    <Svg width={22} height={22} viewBox="0 0 24 24">
                      <Path d="M10 8L4 13l6 5M4 13h9a7 7 0 017 7" {...icon} />
                    </Svg>
                  }
                />
                {/* Copiar solo si hay texto; reenviar solo mensajes de texto (una foto no se reenvía). */}
                {message.text ? (
                  <Row
                    label={t.messageMenu.copy}
                    onPress={onCopy}
                    lead={
                      <Svg width={22} height={22} viewBox="0 0 24 24">
                        <Rect x={9} y={9} width={11} height={11} rx={2.5} {...icon} />
                        <Path d="M15 9V6.5A2.5 2.5 0 0012.5 4h-6A2.5 2.5 0 004 6.5v6A2.5 2.5 0 006.5 15H9" {...icon} />
                      </Svg>
                    }
                  />
                ) : null}
                {message.image || !forwardable ? null : (
                  <Row
                    label={t.messageMenu.forward}
                    onPress={() => setStep('forward')}
                    lead={
                      <Svg width={22} height={22} viewBox="0 0 24 24">
                        <Path d="M14 8l6 5-6 5M20 13h-9a7 7 0 00-7 7" {...icon} />
                      </Svg>
                    }
                  />
                )}
                {/* Solo se denuncia lo que escribe la otra persona. */}
                {message.mine || !reportable ? null : (
                  <Row
                    label={t.messageMenu.report}
                    onPress={() => setStep('report')}
                    lead={
                      <Svg width={22} height={22} viewBox="0 0 24 24">
                        <Path d="M12 4l9 16H3L12 4zM12 10v4.5M12 17.5v.01" {...icon} />
                      </Svg>
                    }
                  />
                )}
                <Row
                  label={t.messageMenu.delete}
                  danger
                  onPress={onDelete}
                  lead={
                    <Svg width={22} height={22} viewBox="0 0 24 24">
                      <Path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5" {...icon} stroke={theme.danger} />
                    </Svg>
                  }
                />
              </>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

function Row({ label, lead, onPress, danger }: { label: string; lead?: ReactNode; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.row}>
      {lead ? <View style={styles.lead}>{lead}</View> : null}
      <ThemedText style={danger ? { color: theme.danger } : undefined}>{label}</ThemedText>
    </Pressable>
  );
}

/** Desenfoque del fondo (solo web; en nativo, solo se oscurece), suave: se sigue intuyendo la conversación. */
const backdrop = { backgroundColor: 'rgba(40, 28, 32, 0.18)', backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)' } as object;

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
