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
import { useTrainings } from '@/lib/trainings';

/** «Hoy» sin entrenamiento, para quien tiene entrenador. */
const EMPTY_TODAY_WITH_COACH =
  'Esta es la sección Hoy. Aquí eliges qué rutina vas a hacer hoy, pero aún no tienes entrenamiento. Crea uno en **Entrenos** o pídeselo a tu entrenador con el icono de abajo.';

/** Muy cortas a propósito: si pesan, no se leen. */
const TIPS: Record<ScreenTipId, { title: string; text: string }> = {
  hoy_vacio: {
    title: 'Hoy',
    text: 'Esta es la sección Hoy. Aquí eliges qué rutina vas a hacer hoy, pero aún no tienes entrenamiento. Crea uno en **Entrenos** o usa una plantilla.',
  },
  hoy: { title: 'Hoy', text: 'Esta es la sección Hoy. Aquí eliges qué rutina de tu entrenamiento vas a hacer hoy.' },
  entreno: { title: 'Tu entreno', text: 'Pulsa Comenzar y ajusta pesos y repeticiones. Al acabar, mantén pulsado Finalizar.' },
  calendario: { title: 'Calendario', text: 'En el calendario ves tus entrenos, comidas, pasos y peso. Toca un hueco para añadir uno (las comidas de tu dieta y los entrenos ya aparecen solos). Puedes moverlos y editarlos. Con todo esto, el calendario calcula las calorías del día y te dice si vas en déficit, mantenimiento o superávit.' },
  entrenos: { title: 'Entrenos', text: 'Aquí están tus entrenamientos y las plantillas. Marca el que quieras como activo.' },
  dietas: { title: 'Dietas', text: 'Crea tu dieta o usa la que te prepare el entrenador. La actual aparece en tu calendario.' },
  amigos: { title: 'Amigos', text: 'Busca a alguien por su nombre de usuario y escríbele. Si activas tu ubicación, verás quién entrena cerca.' },
  yo: { title: 'Yo', text: 'Tu ficha, tus métricas y tu cuenta. Cuanto más completes, mejor se ajusta todo.' },
};

const PATHS: Record<string, ScreenTipId> = {
  '/': 'hoy',
  '/calendario': 'calendario',
  '/entrenamientos': 'entrenos',
  '/dieta': 'dietas',
  '/amigos': 'amigos',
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
  const { open: chatOpen, usage, messages } = useCoach();
  const { loading: trainingsLoading, error: trainingsError } = useTrainings();
  const hasAi = (usage?.capTokens ?? 0) > 0;

  let id: ScreenTipId | undefined = pathname.startsWith('/entreno/') ? 'entreno' : PATHS[pathname];
  // «Hoy» tiene dos: una mientras no hay entrenamiento y otra para cuando ya hay rutinas que explicar.
  if (id === 'hoy' && !activeTraining) {
    // Hasta saber si de verdad no lo hay, y si el entrenador está a punto de presentarse, no se enseña nada.
    if (trainingsLoading || trainingsError || !usage || (hasAi && !settings.coachWelcomed && messages.length === 0)) return null;
    id = 'hoy_vacio';
  }
  // Mientras se habla con el entrenador no se interrumpe.
  if (!id || chatOpen || !settings.pendingTips.includes(id)) return null;
  const tip = id === 'hoy_vacio' && hasAi ? { ...TIPS[id], text: EMPTY_TODAY_WITH_COACH } : TIPS[id];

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
          <ThemedText>
            {tip.text.split('**').map((part, i) =>
              i % 2 === 1 ? (
                <ThemedText key={i} style={{ fontWeight: 700 }}>
                  {part}
                </ThemedText>
              ) : (
                part
              ),
            )}
          </ThemedText>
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
