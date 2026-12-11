import {
  EXPERIENCE_LEVELS,
  GOALS,
  SEXES,
  TRAINING_PLACES,
  type ExperienceLevel,
  type Goal,
  type Sex,
  type TrainingPlace,
  type UpdateProfile,
} from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { BACK_BUTTON_SIZE, BackButton } from '@/components/back-button';
import { Button, Chip, ErrorText, Field, NumberInput } from '@/components/form';
import { ChoiceCard, LogoMark, Question, type OnboardingIcon } from '@/components/onboarding-parts';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Waves, WAVES_HEIGHT } from '@/components/waves';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCoach } from '@/lib/coach';
import { isValidISODate } from '@/lib/dates';
import { useMe } from '@/lib/me';
import { EXPERIENCE_LABELS, GOAL_LABELS, PLACE_LABELS, SEX_LABELS } from '@/lib/profile-labels';
import { useSettings } from '@/lib/settings';

const STEPS = ['hola', 'tu', 'cuerpo', 'objetivo', 'experiencia', 'lugar', 'dias', 'notas'] as const;
type Step = (typeof STEPS)[number];

const GOAL_ICONS: Record<Goal, OnboardingIcon> = { perder_grasa: 'llama', mantener: 'equilibrio', ganar_musculo: 'mancuerna' };
const EXPERIENCE_ICONS: Record<ExperienceLevel, OnboardingIcon> = { principiante: 'nivel1', intermedio: 'nivel2', avanzado: 'nivel3' };
const PLACE_ICONS: Record<TrainingPlace, OnboardingIcon> = { gimnasio: 'mancuerna', casa_material: 'casa', casa_sin_material: 'persona' };

/** Lo que tarda en deslizarse de una pregunta a otra. */
const SLIDE_MS = 380;

const DAYS = [1, 2, 3, 4, 5, 6, 7];

const toNumber = (text: string) => (text.trim() === '' ? null : Number.parseFloat(text.replace(',', '.')));

/**
 * La bienvenida de un usuario nuevo: unas preguntas fijas, una pantalla cada una, que se guardan en su perfil (sin IA).
 * Se puede saltar en cualquier momento y repetir desde Yo > Mi cuenta. Después, si su plan incluye IA, el entrenador se
 * presenta (ver `OnboardingGate`) y pregunta lo que falte, como el material que tiene en casa.
 */
export function OnboardingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { profile, loading, saveProfile, latestWeight, addWeight } = useMe();
  const { settings, loaded, finishOnboarding } = useSettings();
  const { usage, messages } = useCoach();
  const reduced = useReducedMotion();
  // En un móvil bajo se sube un poco más para que quepa todo sin desplazar.
  const { height: windowHeight } = useWindowDimensions();
  const pageTop = windowHeight < 700 ? WAVES_HEIGHT - 115 : WAVES_HEIGHT - 85;
  const [width, setWidth] = useState(0);

  const [index, setIndex] = useState(0);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [experience, setExperience] = useState<ExperienceLevel | null>(null);
  const [place, setPlace] = useState<TrainingPlace | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al repetirla, parte de lo que ya había.
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current || loading) return;
    initialized.current = true;
    setName(profile.name ?? '');
    setBirthDate(profile.birthDate ?? '');
    setSex(profile.sex);
    setHeight(profile.heightCm === null ? '' : String(profile.heightCm));
    setWeight(latestWeight ? String(latestWeight.weightKg) : '');
    setGoal(profile.goal);
    setExperience(profile.experience);
    setPlace(profile.trainingPlace);
    setDays(profile.daysPerWeek);
    setNotes(profile.notes ?? '');
  }, [loading, profile, latestWeight]);

  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const hasAi = (usage?.capTokens ?? 0) > 0;
  const willMeetCoach = hasAi && !settings.coachWelcomed && messages.length === 0;

  /** Lo que no valga de la pantalla actual (los huecos vacíos sí valen: todo es opcional). */
  function problem(): string | null {
    if (step === 'tu' && birthDate !== '' && !isValidISODate(birthDate)) return 'Elige una fecha de nacimiento válida';
    if (step === 'cuerpo') {
      const h = toNumber(height);
      const w = toNumber(weight);
      if (h !== null && !(h >= 100 && h <= 250)) return 'La altura va de 100 a 250 cm';
      if (w !== null && !(w >= 20 && w <= 400)) return 'El peso va de 20 a 400 kg';
    }
    return null;
  }

  /** Guarda lo contestado (lo vacío no borra nada), marca la bienvenida como vista y entra en la app. */
  async function finish() {
    setSaving(true);
    setError(null);
    try {
      const h = toNumber(height);
      const w = toNumber(weight);
      const answers: UpdateProfile = {
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(isValidISODate(birthDate) ? { birthDate } : {}),
        ...(sex ? { sex } : {}),
        ...(h !== null && h >= 100 && h <= 250 ? { heightCm: h } : {}),
        ...(goal ? { goal } : {}),
        ...(experience ? { experience } : {}),
        ...(place ? { trainingPlace: place } : {}),
        ...(days ? { daysPerWeek: days } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        // El cálculo de calorías necesita la actividad: se parte de los días de entreno y se puede cambiar en Ficha técnica.
        ...(days && !profile.activityLevel
          ? { activityLevel: days <= 3 ? ('ligero' as const) : days <= 5 ? ('moderado' as const) : ('intenso' as const) }
          : {}),
      };
      if (Object.keys(answers).length > 0) await saveProfile(answers);
      if (w !== null && w >= 20 && w <= 400 && w !== latestWeight?.weightKg) {
        await addWeight({ date: new Date().toISOString(), weightKg: w });
      }
      // La primera vez sigue «Elige tu plan»; al repetir la bienvenida desde Ajustes, vuelve a la app.
      const firstTime = settings.onboardedAt === null;
      await finishOnboarding();
      router.replace(firstTime ? '/plan?inicio=1' : '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se han podido guardar tus respuestas');
      setSaving(false);
    }
  }

  /** Cambia de pregunta (el teclado se quita: si no, se quedaría abierto sobre una que no tiene campos). */
  function goTo(target: number) {
    setError(null);
    Keyboard.dismiss();
    if (Platform.OS === 'web') (document.activeElement as HTMLElement | null)?.blur();
    setIndex(target);
  }

  function next() {
    const wrong = problem();
    if (wrong) return setError(wrong);
    if (last) {
      setError(null);
      void finish();
    } else goTo(index + 1);
  }

  if (loading || !loaded) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator color={theme.primary} />
      </ThemedView>
    );
  }

  const content = (key: Step) =>
    key === 'hola' ? (
      <View style={styles.hello}>
        <LogoMark size={130} />
        <View style={styles.greeting}>
          <ThemedText type="subtitle" style={styles.centered}>
            ¡Hola!
          </ThemedText>
          <ThemedText type="smallBold" style={[styles.centered, styles.welcome]}>
            Te damos la bienvenida a Élite Trainer
          </ThemedText>
        </View>
        <ThemedText style={styles.centered}>
          Antes de empezar, cuéntanos un poco sobre ti para ajustar a tu medida tus entrenos, tus calorías y tu progreso.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Es un minuto. Puedes dejar en blanco lo que quieras.
        </ThemedText>
      </View>
    ) : key === 'tu' ? (
      <Question title="¿Cómo te llamas?">
        <Field value={name} onChangeText={setName} placeholder="Tu nombre" accessibilityLabel="¿Cómo te llamas?" />
        <DateField label="Fecha de nacimiento" value={birthDate} onChange={setBirthDate} />
        <ThemedText type="smallBold" themeColor="textSecondary">
          Sexo (para calcular las calorías)
        </ThemedText>
        <View style={styles.chips}>
          {SEXES.map((value) => (
            <Chip key={value} label={SEX_LABELS[value]} active={sex === value} onPress={() => setSex(sex === value ? null : value)} />
          ))}
        </View>
      </Question>
    ) : key === 'cuerpo' ? (
      <Question title="Tu cuerpo, hoy" hint="Con esto se calcula lo que gastas cada día.">
        <View style={styles.numberRow}>
          <ThemedText type="smallBold">Altura (cm)</ThemedText>
          <NumberInput field accessibilityLabel="Altura en centímetros" placeholder="cm" value={height} onChangeText={setHeight} />
        </View>
        <View style={styles.numberRow}>
          <ThemedText type="smallBold">Peso (kg)</ThemedText>
          <NumberInput field accessibilityLabel="Peso en kilos" placeholder="kg" value={weight} onChangeText={setWeight} />
        </View>
      </Question>
    ) : key === 'objetivo' ? (
      <Question title="¿Qué quieres conseguir?">
        {GOALS.map((value) => (
          <ChoiceCard
            key={value}
            icon={GOAL_ICONS[value]}
            title={GOAL_LABELS[value]}
            active={goal === value}
            onPress={() => setGoal(goal === value ? null : value)}
          />
        ))}
      </Question>
    ) : key === 'experiencia' ? (
      <Question title="¿Cuánto has entrenado?">
        {EXPERIENCE_LEVELS.map((value) => (
          <ChoiceCard
            key={value}
            icon={EXPERIENCE_ICONS[value]}
            {...EXPERIENCE_LABELS[value]}
            active={experience === value}
            onPress={() => setExperience(experience === value ? null : value)}
          />
        ))}
      </Question>
    ) : key === 'lugar' ? (
      <Question title="¿Dónde vas a entrenar?">
        {TRAINING_PLACES.map((value) => (
          <ChoiceCard
            key={value}
            icon={PLACE_ICONS[value]}
            {...PLACE_LABELS[value]}
            active={place === value}
            onPress={() => setPlace(place === value ? null : value)}
          />
        ))}
      </Question>
    ) : key === 'dias' ? (
      <Question title="¿Cuántos días a la semana?" hint="Los que puedas cumplir de verdad.">
        <View style={styles.days}>
          {DAYS.map((value) => {
            const active = days === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={value === 1 ? '1 día' : `${value} días`}
                accessibilityState={{ selected: active }}
                onPress={() => setDays(active ? null : value)}
                style={[
                  styles.day,
                  {
                    backgroundColor: active ? theme.primary : theme.background,
                    borderColor: active ? theme.primary : theme.backgroundSelected,
                  },
                ]}>
                <ThemedText type="smallBold" style={active ? { color: theme.onPrimary } : undefined}>
                  {value}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </Question>
    ) : (
      <Question title="¿Algo que deba saber?" hint="Lesiones, molestias o preferencias.">
        <Field
          accessibilityLabel="Lesiones, molestias o preferencias"
          value={notes}
          onChangeText={setNotes}
          placeholder="Por ejemplo: me molesta el hombro derecho"
          multiline
          numberOfLines={4}
          style={styles.notes}
        />
        {willMeetCoach ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
            Ahora conocerás a tu entrenador: te preguntará lo que falte y te preparará un entrenamiento si quieres.
          </ThemedText>
        ) : null}
      </Question>
    );

  return (
    <ThemedView style={styles.root}>
      <Waves height={WAVES_HEIGHT} />
      <SafeAreaView style={styles.safe}>
        <View style={styles.top}>
          <View style={styles.side}>{index > 0 ? <BackButton onPress={() => goTo(index - 1)} /> : null}</View>
          <View style={[styles.side, styles.sideRight]}>
            {!last && !saving ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Saltar la bienvenida" onPress={() => void finish()} hitSlop={10}>
                <ThemedText type="small" themeColor="textSecondary">
                  Saltar
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Todas las preguntas en fila: al avanzar la fila se desliza (lo anima el navegador). */}
        <View style={styles.viewport} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 ? (
            <View style={[styles.strip, { width: width * STEPS.length, transform: [{ translateX: -index * width }] }, slide(reduced, 'transform')]}>
              {STEPS.map((key, i) => (
                <View
                  key={key}
                  aria-hidden={i !== index}
                  // Oculta salvo la actual (la que sale se ve hasta que acaba de salir): así no se llega a ella con el teclado.
                  style={[{ width }, { visibility: i === index ? 'visible' : 'hidden' } as object, slide(reduced, 'visibility')]}>
                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[styles.page, { paddingTop: pageTop }]}>
                    {content(key)}
                  </ScrollView>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.bottom}>
          {/* En la primera pantalla ocupa su sitio sin verse: el botón no salta al empezar. */}
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={`Pregunta ${index} de ${STEPS.length - 1}`}
            aria-hidden={index === 0}
            style={[styles.track, { backgroundColor: theme.backgroundSelected, opacity: index === 0 ? 0 : 1 }]}>
            <View
              style={[
                styles.bar,
                { backgroundColor: theme.primary, width: `${(index / (STEPS.length - 1)) * 100}%` },
                slide(reduced, 'width'),
              ]}
            />
          </View>
          <ErrorText message={error} />
          <Button
            title={step === 'hola' ? 'Empezar' : last ? (willMeetCoach ? 'Conocer a mi entrenador' : 'Terminar') : 'Siguiente'}
            onPress={next}
            loading={saving}
          />
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

/** La transición de la web para esa propiedad; ninguna si el usuario pide menos movimiento. */
const slide = (reduced: boolean, property: string) =>
  ({
    transitionProperty: property,
    transitionDuration: reduced ? '0ms' : `${SLIDE_MS}ms`,
    transitionTimingFunction: 'cubic-bezier(0.45, 0, 0.2, 1)',
  }) as object;

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1, alignItems: 'center' },
  safe: { flex: 1, width: '100%', maxWidth: 520 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.three, paddingTop: Spacing.three },
  side: { width: BACK_BUTTON_SIZE + Spacing.two, height: BACK_BUTTON_SIZE, justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end', paddingRight: Spacing.two },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginBottom: Spacing.three },
  bar: { height: 6, borderRadius: 3 },
  viewport: { flex: 1, overflow: 'hidden' },
  strip: { flex: 1, flexDirection: 'row' },
  // Todo empieza a la misma altura, justo bajo las ondas: así los títulos no saltan al pasar de una pregunta a otra.
  page: { flexGrow: 1, gap: Spacing.three, paddingHorizontal: Spacing.four, paddingBottom: Spacing.four },
  bottom: { paddingHorizontal: Spacing.four, paddingBottom: Spacing.five, gap: Spacing.two },
  hello: { alignItems: 'center', gap: Spacing.three },
  greeting: { alignItems: 'center', gap: Spacing.one },
  welcome: { fontSize: 18, lineHeight: 24 },
  centered: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  numberRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  days: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.three },
  day: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  notes: { minHeight: 110, textAlignVertical: 'top' },
});
