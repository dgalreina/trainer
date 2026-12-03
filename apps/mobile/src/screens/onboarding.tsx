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
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Button, Chip, ErrorText, Field, LinkButton, NumberInput } from '@/components/form';
import { OptionRows } from '@/components/option-rows';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCoach } from '@/lib/coach';
import { isValidISODate } from '@/lib/dates';
import { useMe } from '@/lib/me';
import { EXPERIENCE_LABELS, GOAL_LABELS, PLACE_LABELS, SEX_LABELS } from '@/lib/profile-labels';
import { useSettings } from '@/lib/settings';

const STEPS = ['hola', 'tu', 'cuerpo', 'objetivo', 'experiencia', 'lugar', 'dias', 'notas'] as const;
type Step = (typeof STEPS)[number];

const TITLES: Record<Step, string> = {
  hola: 'Te damos la bienvenida',
  tu: 'Sobre ti',
  cuerpo: 'Tu cuerpo',
  objetivo: '¿Qué quieres conseguir?',
  experiencia: '¿Cuánto has entrenado?',
  lugar: '¿Dónde vas a entrenar?',
  dias: '¿Cuántos días a la semana?',
  notas: '¿Algo que deba saber?',
};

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
        // El cálculo de calorías necesita la actividad: se parte de los días de entreno y se puede cambiar en Mis datos.
        ...(days && !profile.activityLevel
          ? { activityLevel: days <= 3 ? ('ligero' as const) : days <= 5 ? ('moderado' as const) : ('intenso' as const) }
          : {}),
      };
      if (Object.keys(answers).length > 0) await saveProfile(answers);
      if (w !== null && w >= 20 && w <= 400 && w !== latestWeight?.weightKg) {
        await addWeight({ date: new Date().toISOString(), weightKg: w });
      }
      await finishOnboarding();
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se han podido guardar tus respuestas');
      setSaving(false);
    }
  }

  function next() {
    const wrong = problem();
    if (wrong) return setError(wrong);
    setError(null);
    if (last) void finish();
    else setIndex(index + 1);
  }

  if (loading || !loaded) {
    return (
      <Screen stacked title="">
        <ActivityIndicator color={theme.primary} />
      </Screen>
    );
  }

  return (
    <Screen
      stacked
      title={TITLES[step]}
      onBack={
        index > 0
          ? () => {
              setError(null);
              setIndex(index - 1);
            }
          : undefined
      }>
      {step !== 'hola' ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          {index} de {STEPS.length - 1}
        </ThemedText>
      ) : null}

      {step === 'hola' ? (
        <>
          <ThemedText>
            Con unas pocas preguntas la app se ajusta a ti: calcula lo que gastas, y tu entrenador sabrá desde el principio
            con quién habla.
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            Es un minuto. Puedes dejar en blanco lo que quieras y cambiarlo después en «Yo».
          </ThemedText>
        </>
      ) : step === 'tu' ? (
        <>
          <Field label="¿Cómo te llamas?" value={name} onChangeText={setName} placeholder="Tu nombre" />
          <DateField label="Fecha de nacimiento" value={birthDate} onChange={setBirthDate} />
          <ThemedText type="smallBold" themeColor="textSecondary">
            Sexo (para calcular las calorías)
          </ThemedText>
          <View style={styles.chips}>
            {SEXES.map((value) => (
              <Chip key={value} label={SEX_LABELS[value]} active={sex === value} onPress={() => setSex(sex === value ? null : value)} />
            ))}
          </View>
        </>
      ) : step === 'cuerpo' ? (
        <>
          <View style={styles.numberRow}>
            <ThemedText type="smallBold">Altura (cm)</ThemedText>
            <NumberInput accessibilityLabel="Altura en centímetros" placeholder="cm" value={height} onChangeText={setHeight} />
          </View>
          <View style={styles.numberRow}>
            <ThemedText type="smallBold">Peso (kg)</ThemedText>
            <NumberInput accessibilityLabel="Peso en kilos" placeholder="kg" value={weight} onChangeText={setWeight} />
          </View>
        </>
      ) : step === 'objetivo' ? (
        <OptionRows options={GOALS.map((value) => ({ value, title: GOAL_LABELS[value] }))} selected={goal} onSelect={setGoal} />
      ) : step === 'experiencia' ? (
        <OptionRows
          options={EXPERIENCE_LEVELS.map((value) => ({ value, ...EXPERIENCE_LABELS[value] }))}
          selected={experience}
          onSelect={setExperience}
        />
      ) : step === 'lugar' ? (
        <OptionRows
          options={TRAINING_PLACES.map((value) => ({ value, ...PLACE_LABELS[value] }))}
          selected={place}
          onSelect={setPlace}
        />
      ) : step === 'dias' ? (
        <View style={styles.chips}>
          {DAYS.map((value) => (
            <Chip
              key={value}
              label={value === 1 ? '1 día' : `${value} días`}
              active={days === value}
              onPress={() => setDays(days === value ? null : value)}
            />
          ))}
        </View>
      ) : (
        <>
          <Field
            label="Lesiones, molestias o preferencias"
            value={notes}
            onChangeText={setNotes}
            placeholder="Por ejemplo: me molesta el hombro derecho"
            multiline
            numberOfLines={4}
            style={styles.notes}
          />
          {willMeetCoach ? (
            <ThemedText themeColor="textSecondary">
              Ahora conocerás a tu entrenador: te preguntará lo que falte y te preparará un entrenamiento si quieres.
            </ThemedText>
          ) : null}
        </>
      )}

      <ErrorText message={error} />
      <Button
        title={step === 'hola' ? 'Empezar' : last ? (willMeetCoach ? 'Conocer a mi entrenador' : 'Terminar') : 'Siguiente'}
        onPress={next}
        loading={saving}
      />
      {!last && !saving ? <LinkButton title="Saltar la bienvenida" centered onPress={() => void finish()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  numberRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  notes: { minHeight: 96, textAlignVertical: 'top' },
});
