'use no memo';

import { trainingProgress, type TrainingTemplate } from '@trainer/shared';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { Screen } from '@/components/screen';
import { SessionHistory } from '@/components/session-history';
import { SectionTabs, TemplatesPlaceholder } from '@/components/section-tabs';
import { TabIcon } from '@/components/tab-icon';
import { TemplateCard } from '@/components/template-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { routineTitle } from '@/lib/routine-title';
import { confirmAction } from '@/lib/confirm';
import { todayISO } from '@/lib/dates';
import { useTheme } from '@/hooks/use-theme';
import { useNewTraining } from '@/lib/new-training';
import { useSettings } from '@/lib/settings';
import { progressLabel } from '@/lib/training-progress';
import { useTrainings } from '@/lib/trainings';
import { tr, useT } from '@/i18n';

export function TrainingsScreen() {
  const t = useT();
  const router = useRouter();
  const { trainings, templates, templatesError, reloadTemplates, loading, error, refresh, applyTemplate } = useTrainings();
  // Al entrar se vuelve a pedir al servidor: el entrenamiento pudo cambiar desde otro sitio.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  const { settings, setActiveTraining } = useSettings();
  const theme = useTheme();
  const today = todayISO();
  const newTraining = useNewTraining();
  const [createError, setCreateError] = useState<string | null>(null);
  const [section, setSection] = useState<'mis' | 'plantillas' | 'historial'>('mis');
  const [usingId, setUsingId] = useState<string | null>(null);
  // Cerrojo síncrono: dos pulsaciones seguidas (aunque sea en otra tarjeta) no crean dos entrenamientos.
  const using = useRef(false);
  const [templateError, setTemplateError] = useState<string | null>(null);

  // «Usar»: copia la plantilla a los entrenos propios, desde hoy, y la abre para ajustarla.
  async function onUseTemplate(template: TrainingTemplate) {
    if (using.current) return;
    using.current = true;
    setUsingId(template.id);
    setTemplateError(null);
    try {
      const training = await applyTemplate(template.id, todayISO());
      setSection('mis');
      router.push({ pathname: '/entrenamiento/[id]', params: { id: training.id } });
    } catch (err) {
      setTemplateError(err instanceof Error ? err.message : t.screensTrainings.couldnTUseThe);
    } finally {
      using.current = false;
      setUsingId(null);
    }
  }

  return (
    <Screen
      fade
      fixedTop={
        <SectionTabs
          options={[
            { key: 'mis', label: t.screensTrainings.myWorkouts },
            { key: 'plantillas', label: t.screensTrainings.templates },
            { key: 'historial', label: t.screensTrainings.history },
          ]}
          value={section}
          onChange={setSection}
        />
      }>
      {section === 'historial' ? (
        <SessionHistory />
      ) : section === 'plantillas' ? (
        templates.length === 0 ? (
          <>
            <TemplatesPlaceholder
              text={templatesError ? t.screensTrainings.couldnTLoadThe : t.screensTrainings.noTrainingTemplatesAre}
            />
            {templatesError ? <Button title={t.screensTrainings.retry} variant="secondary" onPress={reloadTemplates} /> : null}
          </>
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {t.screensTrainings.exampleTrainingPlansTo}
            </ThemedText>
            <ErrorText message={templateError} />
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                using={usingId === template.id}
                disabled={usingId !== null}
                onUse={() => onUseTemplate(template)}
              />
            ))}
          </>
        )
      ) : (
        <>
          <Button
            title={t.screensTrainings.newTrainingPlan}
            onPress={() =>
              newTraining().then(
                () => setCreateError(null),
                (err) => setCreateError(err instanceof Error ? err.message : t.screensTrainings.couldnTCreateIt),
              )
            }
          />
          <ErrorText message={error ?? createError} />

          {!loading && trainings.length === 0 && !error && (
            <ThemedText themeColor="textSecondary">
              {t.screensTrainings.youDonTHave}
            </ThemedText>
          )}

          {trainings.map((training) => {
            const progress = trainingProgress(training, today);
            const isActive = settings.activeTrainingId === training.id;
            return (
              <Card
                key={training.id}
                tone={isActive ? 'primarySoft' : 'backgroundElement'}
                onPress={() =>
                  router.push({ pathname: '/entrenamiento/[id]', params: { id: training.id } })
                }
                style={styles.card}>
                <View style={styles.header}>
                  <ThemedText type="smallBold" style={styles.name}>
                    {training.name}
                  </ThemedText>
                  <View style={styles.right}>
                  {/* Dos personitas: lo tienen compartido tus amigos. */}
                  {training.shared ? (
                    <View accessible accessibilityLabel={t.screensTrainings.sharedWithYourFriends}>
                      <TabIcon name="amigos" size={21} color={theme.textSecondary} />
                    </View>
                  ) : null}
                  {/* El punto marca el entrenamiento actual; tocar fuera de él abre el entrenamiento. */}
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isActive }}
                    accessibilityLabel={isActive ? t.screensTrainings.removeAsCurrentTraining(training.name) : t.screensTrainings.useAsCurrentTraining(training.name)}
                    hitSlop={8}
                    onPress={() => {
                      if (!isActive) {
                        setActiveTraining(training.id).catch(() => {});
                        return;
                      }
                      // Se puede dejar sin entrenamiento actual, pero avisando de lo que pasa.
                      void confirmAction(
                        t.screensTrainings.removeTheCurrentTraining,
                        t.screensTrainings.ifYouRemoveToday(training.name),
                        t.screensTrainings.remove,
                      ).then((ok) => (ok ? setActiveTraining(null).catch(() => {}) : undefined));
                    }}
                    style={styles.dotHit}>
                    <View style={[styles.dot, { borderColor: theme.primaryText }, isActive && { backgroundColor: theme.primary }]} />
                  </Pressable>
                  </View>
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {progressLabel(training, progress)} · {training.routines.length}{' '}
                  {tr().sharedLabels.words.routines(training.routines.length)}
                </ThemedText>
                {training.routines.length > 0 && (
                  <ThemedText type="small">{training.routines.map((r) => routineTitle(training.routines, r.id)).join(' · ')}</ThemedText>
                )}
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.one },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dotHit: { padding: Spacing.one },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2 },
});
