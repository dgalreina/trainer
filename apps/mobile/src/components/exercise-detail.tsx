import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BACK_BUTTON_SIZE, BackButton } from '@/components/back-button';
import { ExerciseMotion } from '@/components/exercise-motion';
import { ExerciseVideo } from '@/components/exercise-video';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { exerciseGuide } from '@/lib/exercise-guides';
import type { ExerciseFrames } from '@/lib/exercise-images';
import { exerciseVideo } from '@/lib/exercise-videos';
import { useT } from '@/i18n';

/** Ancho máximo del contenido en pantallas grandes. */
const MAX_WIDTH = 480;
/** Parte del alto de la pantalla que ocupa el vídeo o el dibujo, que queda fijo; el texto se desplaza debajo. */
const MEDIA_HEIGHT = 0.5;

/** Un ejercicio a pantalla completa: el vídeo (o el dibujo) bien grande y, debajo, para qué sirve y cómo se hace. */
export function ExerciseDetail({
  name,
  frames,
  playing,
  onClose,
}: {
  name: string;
  frames: ExerciseFrames;
  playing: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const video = exerciseVideo(name);
  const guide = exerciseGuide(name);
  const column = Math.min(width - Spacing.four * 2, MAX_WIDTH);
  // Cada vídeo tiene su proporción y el dibujo es cuadrado: al mayor tamaño que quepa de ancho y de alto.
  const ratio = video ? video.ratio : 1;
  const mediaWidth = Math.min(column, height * MEDIA_HEIGHT * ratio);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={[styles.screen, { backgroundColor: theme.background, paddingTop: insets.top + Spacing.two }]}>
        <View style={styles.header}>
          <BackButton onPress={onClose} />
          <ThemedText type="smallBold" style={styles.title}>
            {name}
          </ThemedText>
          {/* Un hueco igual que la flecha, para que el nombre quede centrado. */}
          <View style={styles.headerSpace} />
        </View>
        <View style={[styles.media, { width: mediaWidth }]}>
          {video ? <ExerciseVideo source={video} playing={playing} /> : <ExerciseMotion frames={frames} animate={playing} />}
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
          {guide ? (
            <View style={[styles.guide, { width: column }]}>
              <Section title={t.exerciseDetail.whatItSFor}>
                {guide.purpose.map((item) => (
                  <Line key={item} mark="•" text={item} />
                ))}
              </Section>
              <Section title={t.exerciseDetail.howToDoIt}>
                {guide.steps.map((step, i) => (
                  <Line key={step} mark={`${i + 1}.`} text={step} />
                ))}
              </Section>
              <Section title={t.exerciseDetail.avoid}>
                {guide.avoid.map((item) => (
                  <Line key={item} mark="•" text={item} />
                ))}
              </Section>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {children}
    </View>
  );
}

function Line({ mark, text }: { mark: string; text: string }) {
  return (
    <View style={styles.line}>
      <ThemedText type="small" themeColor="primaryText" style={styles.mark}>
        {mark}
      </ThemedText>
      <ThemedText type="small" style={styles.lineText}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two, paddingBottom: Spacing.two },
  title: { flex: 1, textAlign: 'center' },
  headerSpace: { width: BACK_BUTTON_SIZE },
  content: { alignItems: 'center', paddingTop: Spacing.three },
  media: { maxWidth: '100%', alignSelf: 'center' },
  guide: { gap: Spacing.three },
  section: { gap: Spacing.one },
  line: { flexDirection: 'row', gap: Spacing.two },
  mark: { width: 20 },
  lineText: { flex: 1 },
});
