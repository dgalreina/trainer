import {
  ACTIVITY_LEVELS,
  EMPTY_PROFILE,
  EQUIPMENT_LABELS,
  EXPERIENCE_LEVELS,
  GOALS,
  HOME_EQUIPMENT,
  SEXES,
  TRAINING_PLACES,
  ageFromBirthDate,
  type Profile,
  type UpdateProfile,
} from '@trainer/shared';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { DateField } from '@/components/date-field';
import { Button, Chip, ErrorText, Field, NumberInput } from '@/components/form';
import { SelectField } from '@/components/select-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDay, formatTime, isoOf, isValidISODate, todayISO } from '@/lib/dates';
import { useMe } from '@/lib/me';
import { ACTIVITY_LABELS, EXPERIENCE_LABELS, GOAL_LABELS, PLACE_LABELS, SEX_LABELS } from '@/lib/profile-labels';
import { getLocale } from '@/lib/language';

const MIN_HEIGHT_CM = 100;
const MAX_HEIGHT_CM = 250;
const SAVED_VISIBLE_MS = 2500;

/** Campo del formulario → campo del perfil. */
const FIELDS = {
  name: 'name',
  birthDate: 'birthDate',
  sex: 'sex',
  height: 'heightCm',
  activity: 'activityLevel',
  goal: 'goal',
  notes: 'notes',
  experience: 'experience',
  place: 'trainingPlace',
  days: 'daysPerWeek',
  equipment: 'equipment',
  equipmentNotes: 'equipmentNotes',
} as const;

const toForm = (profile: Profile) => ({
  name: profile.name ?? '',
  birthDate: profile.birthDate ?? '',
  sex: profile.sex,
  height: profile.heightCm === null ? '' : String(profile.heightCm),
  activity: profile.activityLevel,
  goal: profile.goal,
  notes: profile.notes ?? '',
  experience: profile.experience,
  place: profile.trainingPlace,
  days: profile.daysPerWeek,
  equipment: profile.equipment,
  equipmentNotes: profile.equipmentNotes ?? '',
});
type FormValues = ReturnType<typeof toForm>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Formulario con los datos personales y cómo entrena. */
export function ProfileForm() {
  const theme = useTheme();
  const { profile, loading, saveProfile, latestWeight } = useMe();

  const [form, setForm] = useState<FormValues>(() => toForm(EMPTY_PROFILE));
  const { name, birthDate, sex, height, activity, goal, notes, experience, place, days, equipment, equipmentNotes } = form;
  const change = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setForm((current) => ({ ...current, [key]: value }));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lo último que se sabe del servidor. El perfil también cambia por fuera (la bienvenida o el entrenador): se traen los
  // campos que el usuario no ha tocado y, al guardar, solo se manda lo que él ha cambiado.
  const synced = useRef(toForm(EMPTY_PROFILE));
  useEffect(() => {
    if (loading) return;
    const before = synced.current;
    const next = toForm(profile);
    synced.current = next;
    setForm((current) => {
      const merged = { ...current };
      for (const key of Object.keys(next) as (keyof FormValues)[]) {
        if (same(current[key], before[key])) Object.assign(merged, { [key]: next[key] });
      }
      return merged;
    });
  }, [loading, profile]);

  const age = isValidISODate(birthDate) ? ageFromBirthDate(birthDate, todayISO()) : null;

  async function save() {
    const heightNumber = height.trim() === '' ? null : Number.parseFloat(height.replace(',', '.'));
    if (heightNumber !== null && !(heightNumber >= MIN_HEIGHT_CM && heightNumber <= MAX_HEIGHT_CM)) {
      return setError(`La altura va de ${MIN_HEIGHT_CM} a ${MAX_HEIGHT_CM} cm`);
    }
    if (birthDate !== '' && !isValidISODate(birthDate)) return setError('Elige una fecha de nacimiento válida');

    const values: Required<UpdateProfile> = {
      name: name.trim() || null,
      birthDate: birthDate || null,
      sex,
      heightCm: heightNumber,
      activityLevel: activity,
      goal,
      notes: notes.trim() || null,
      experience,
      trainingPlace: place,
      daysPerWeek: days,
      equipment,
      equipmentNotes: equipmentNotes.trim() || null,
    };
    const changes: UpdateProfile = Object.fromEntries(
      (Object.keys(FIELDS) as (keyof FormValues)[])
        .filter((key) => !same(form[key], synced.current[key]))
        .map((key) => [FIELDS[key], values[FIELDS[key]]]),
    );

    setSaving(true);
    setError(null);
    try {
      if (Object.keys(changes).length > 0) {
        const next = toForm(await saveProfile(changes));
        synced.current = next;
        setForm(next);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), SAVED_VISIBLE_MS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se han podido guardar tus datos');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <ActivityIndicator color={theme.primary} />;

  const weightDate = latestWeight ? new Date(latestWeight.date) : null;

  return (
    <View style={styles.form}>
      <Field label="Nombre" value={name} onChangeText={(value) => change('name', value)} placeholder="Cómo quieres que te llame" />

      <DateField label="Fecha de nacimiento" value={birthDate} onChange={(value) => change('birthDate', value)} />
      {age !== null && (
        <ThemedText type="small" themeColor="textSecondary">
          {age} años
        </ThemedText>
      )}

      <ThemedText type="smallBold" themeColor="textSecondary">
        Sexo (para calcular las calorías)
      </ThemedText>
      <View style={styles.chips}>
        {SEXES.map((value) => (
          <Chip
            key={value}
            label={SEX_LABELS[value]}
            active={sex === value}
            onPress={() => change('sex', sex === value ? null : value)}
          />
        ))}
      </View>

      {sex === 'no_indicado' && (
        <ThemedText type="small" themeColor="textSecondary">
          Se calculará con un valor intermedio entre hombre y mujer.
        </ThemedText>
      )}

      <View style={styles.heightRow}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heightLabel}>
          Altura (cm)
        </ThemedText>
        <NumberInput accessibilityLabel="Altura en centímetros" placeholder="cm" value={height} onChangeText={(value) => change('height', value)} />
      </View>

      <Card tone="primarySoft" style={styles.weightCard}>
        <ThemedText type="small" themeColor="textSecondary">
          Peso actual
        </ThemedText>
        {latestWeight && weightDate ? (
          <>
            <ThemedText type="subtitle">{latestWeight.weightKg.toLocaleString(getLocale())} kg</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {formatDay(isoOf(weightDate))}, {formatTime(weightDate)}
            </ThemedText>
          </>
        ) : (
          <ThemedText themeColor="textSecondary">Aún no te has pesado. Regístralo en la pestaña Calendario.</ThemedText>
        )}
      </Card>

      <ThemedText type="smallBold" themeColor="textSecondary">
        Nivel de actividad
      </ThemedText>
      <SelectField
        accessibilityLabel="Nivel de actividad"
        placeholder="Elige tu nivel de actividad"
        options={ACTIVITY_LEVELS.map((value) => ({ value, ...ACTIVITY_LABELS[value] }))}
        selected={activity}
        onSelect={(value) => change('activity', value)}
      />

      <ThemedText type="smallBold" themeColor="textSecondary">
        Objetivo
      </ThemedText>
      <View style={styles.chips}>
        {GOALS.map((value) => (
          <Chip
            key={value}
            label={GOAL_LABELS[value]}
            active={goal === value}
            onPress={() => change('goal', goal === value ? null : value)}
          />
        ))}
      </View>

      <ThemedText type="smallBold" themeColor="textSecondary">
        Experiencia
      </ThemedText>
      <View style={styles.chips}>
        {EXPERIENCE_LEVELS.map((value) => (
          <Chip
            key={value}
            label={EXPERIENCE_LABELS[value].title}
            active={experience === value}
            onPress={() => change('experience', experience === value ? null : value)}
          />
        ))}
      </View>

      <ThemedText type="smallBold" themeColor="textSecondary">
        Dónde entrenas
      </ThemedText>
      <View style={styles.chips}>
        {TRAINING_PLACES.map((value) => (
          <Chip
            key={value}
            label={PLACE_LABELS[value].title}
            active={place === value}
            onPress={() => change('place', place === value ? null : value)}
          />
        ))}
      </View>

      {place === 'casa_material' ? (
        <>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Tu material
          </ThemedText>
          <View style={styles.chips}>
            {HOME_EQUIPMENT.map((value) => {
              const has = equipment?.includes(value) ?? false;
              return (
                <Chip
                  key={value}
                  label={EQUIPMENT_LABELS[value]}
                  active={has}
                  onPress={() => change('equipment', has ? (equipment ?? []).filter((e) => e !== value) : [...(equipment ?? []), value])}
                />
              );
            })}
          </View>
          <Field
            label="Detalles del material"
            value={equipmentNotes}
            onChangeText={(value) => change('equipmentNotes', value)}
            placeholder="Por ejemplo: mancuernas de hasta 20 kg"
          />
        </>
      ) : null}

      <ThemedText type="smallBold" themeColor="textSecondary">
        Días de entreno por semana
      </ThemedText>
      <View style={styles.chips}>
        {[1, 2, 3, 4, 5, 6, 7].map((value) => (
          <Chip key={value} label={String(value)} active={days === value} onPress={() => change('days', days === value ? null : value)} />
        ))}
      </View>

      <Field
        label="Lesiones y notas"
        value={notes}
        onChangeText={(value) => change('notes', value)}
        placeholder="Lo que tu entrenador debe tener en cuenta"
        multiline
        numberOfLines={4}
        style={styles.notes}
      />

      <ErrorText message={error} />
      <Button title={saved ? 'Guardado ✓' : 'Guardar mis datos'} onPress={save} loading={saving} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.three },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  heightRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  heightLabel: { flex: 1 },
  weightCard: { gap: Spacing.half },
  notes: { minHeight: 96, textAlignVertical: 'top' },
});
