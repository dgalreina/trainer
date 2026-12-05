import type { ScreenTipId } from '@trainer/shared';
import { usePathname } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { CoachOrb } from '@/components/coach/coach-orb';
import { ActionButton } from '@/components/coach/proposal-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCoach } from '@/lib/coach';
import { useSettings } from '@/lib/settings';

/** Muy cortas a propósito: si pesan, no se leen. */
const TIPS: Record<ScreenTipId, { title: string; text: string }> = {
  hoy: { title: 'Hoy', text: 'Aquí tienes las rutinas de tu entrenamiento. Toca la que quieras hacer hoy.' },
  entreno: { title: 'Tu entreno', text: 'Pulsa Comenzar y ajusta pesos y repeticiones. Al acabar, mantén pulsado Finalizar.' },
  calendario: { title: 'Calendario', text: 'Toca un hueco para apuntar comida, peso o entreno. Mantén pulsado un círculo para moverlo.' },
  entrenos: { title: 'Entrenos', text: 'Aquí están tus entrenamientos y las plantillas. El punto marca el que sale en Hoy.' },
  dietas: { title: 'Dietas', text: 'Crea tu dieta o usa la que te prepare el entrenador. La actual aparece en tu calendario.' },
  yo: { title: 'Yo', text: 'Tus datos, tu peso y tu cuenta. Cuanto más completes, mejor se ajusta todo.' },
};

const PATHS: Record<string, ScreenTipId> = {
  '/': 'hoy',
  '/calendario': 'calendario',
  '/entrenamientos': 'entrenos',
  '/dieta': 'dietas',
  '/yo': 'yo',
};

/**
 * La mini ayuda de una pantalla, la primera vez que un usuario nuevo entra en ella: el fondo se difumina y sale una
 * tarjeta con los colores del entrenador. Son textos fijos (sin IA). Cuáles quedan por ver está en sus ajustes.
 */
export function ScreenTip() {
  const theme = useTheme();
  const pathname = usePathname();
  const { settings, activeTraining, dismissTip } = useSettings();
  const { open: chatOpen } = useCoach();

  const id = pathname.startsWith('/entreno/') ? 'entreno' : PATHS[pathname];
  // Mientras se habla con el entrenador no se interrumpe, y la de «Hoy» espera a que haya rutinas que explicar.
  if (!id || chatOpen || !settings.pendingTips.includes(id) || (id === 'hoy' && !activeTraining)) return null;
  const tip = TIPS[id];

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <View style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: theme.background }, blur]} />
      <View role="dialog" aria-label={tip.title} style={[styles.card, { backgroundColor: theme.background, borderColor: theme.sky }]}>
        <View style={[styles.header, { backgroundColor: theme.tealSoft }]}>
          <CoachOrb size={44} />
          <ThemedText type="smallBold" style={{ color: theme.aiText }}>
            {tip.title}
          </ThemedText>
        </View>
        <View style={styles.body}>
          <ThemedText>{tip.text}</ThemedText>
          <View style={styles.row}>
            <ActionButton label="Entendido" onPress={() => dismissTip(id)} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => dismissTip(null)} hitSlop={8} style={styles.skip}>
            <ThemedText type="small" themeColor="textSecondary">
              No mostrar más ayudas
            </ThemedText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** El desenfoque es de la web; en nativo queda solo el velo. */
const blur = (Platform.OS === 'web' ? { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } : {}) as object;

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  veil: { opacity: 0.55 },
  card: { width: '100%', maxWidth: 360, borderRadius: Radius.card, borderWidth: 1.5, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  body: { padding: Spacing.three, gap: Spacing.three },
  row: { flexDirection: 'row' },
  skip: { alignSelf: 'center' },
});
