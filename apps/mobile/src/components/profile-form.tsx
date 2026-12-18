'use no memo';

import {
  ACTIVITY_LEVELS,
  EMPTY_PROFILE,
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
import { tr, useT } from '@/i18n';
import { formatDay, formatTime, isoOf, isValidISODate, todayISO } from '@/lib/dates';
import { useMe } from '@/lib/me';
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
  const t = useT();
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
      return setError(t.profileForm.heightMustBeBetween(MIN_HEIGHT_CM, MAX_HEIGHT_CM));
    }
    if (birthDate !== '' && !isValidISODate(birthDate)) return setError(t.profileForm.chooseAValidDate);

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
      setError(err instanceof Error ? err.message : t.profileForm.couldnTSaveYour);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <ActivityIndicator color={theme.primary} />;

  const weightDate = latestWeight ? new Date(latestWeight.date) : null;

  return (
    <View style={styles.form}>
      <Field label={t.profileForm.name} value={name} onChangeText={(value) => change('name', value)} placeholder={t.profileForm.whatShouldICall} />

      <DateField label={t.profileForm.dateOfBirth} value={birthDate} onChange={(value) => change('birthDate', value)} />
      {age !== null && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.profileForm.yearsOld(age)}
        </ThemedText>
      )}

      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.profileForm.sexUsedToCalculate}
      </ThemedText>
      <View style={styles.chips}>
        {SEXES.map((value) => (
          <Chip
            key={value}
            label={t.profile.sex[value]}
            active={sex === value}
            onPress={() => change('sex', sex === value ? null : value)}
          />
        ))}
      </View>

      {sex === 'no_indicado' && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.profileForm.aValueHalfwayBetween}
        </ThemedText>
      )}

      <View style={styles.heightRow}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heightLabel}>
          {t.profileForm.heightCm}
        </ThemedText>
        <NumberInput accessibilityLabel={t.profileForm.heightInCentimetres} placeholder="cm" value={height} onChangeText={(value) => change('height', value)} />
      </View>

      <Card tone="primarySoft" style={styles.weightCard}>
        <ThemedText type="small" themeColor="textSecondary">
          {t.profileForm.currentWeight}
        </ThemedText>
        {latestWeight && weightDate ? (
          <>
            <ThemedText type="subtitle">{t.profileForm.kg(latestWeight.weightKg.toLocaleString(getLocale()))}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {formatDay(isoOf(weightDate))}, {formatTime(weightDate)}
            </ThemedText>
          </>
        ) : (
          <ThemedText themeColor="textSecondary">{t.profileForm.youHavenTWeighed}</ThemedText>
        )}
      </Card>

      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.profileForm.activityLevel}
      </ThemedText>
      <SelectField
        accessibilityLabel={t.profileForm.activityLevel}
        placeholder={t.profileForm.chooseYourActivityLevel}
        options={ACTIVITY_LEVELS.map((value) => ({ value, ...t.profile.activity[value] }))}
        selected={activity}
        onSelect={(value) => change('activity', value)}
      />

      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.profileForm.goal}
      </ThemedText>
      <View style={styles.chips}>
        {GOALS.map((value) => (
          <Chip
            key={value}
            label={t.profile.goal[value]}
            active={goal === value}
            onPress={() => change('goal', goal === value ? null : value)}
          />
        ))}
      </View>

      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.profileForm.experience}
      </ThemedText>
      <View style={styles.chips}>
        {EXPERIENCE_LEVELS.map((value) => (
          <Chip
            key={value}
            label={t.profile.experience[value].title}
            active={experience === value}
            onPress={() => change('experience', experience === value ? null : value)}
          />
        ))}
      </View>

      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.profileForm.whereYouTrain}
      </ThemedText>
      <View style={styles.chips}>
        {TRAINING_PLACES.map((value) => (
          <Chip
            key={value}
            label={t.profile.place[value].title}
            active={place === value}
            onPress={() => change('place', place === value ? null : value)}
          />
        ))}
      </View>

      {place === 'casa_material' ? (
        <>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {t.profileForm.yourEquipment}
          </ThemedText>
          <View style={styles.chips}>
            {HOME_EQUIPMENT.map((value) => {
              const has = equipment?.includes(value) ?? false;
              return (
                <Chip
                  key={value}
                  label={tr().sharedLabels.equipment[value]}
                  active={has}
                  onPress={() => change('equipment', has ? (equipment ?? []).filter((e) => e !== value) : [...(equipment ?? []), value])}
                />
              );
            })}
          </View>
          <Field
            label={t.profileForm.equipmentDetails}
            value={equipmentNotes}
            onChangeText={(value) => change('equipmentNotes', value)}
            placeholder={t.profileForm.forExampleDumbbellsUp}
          />
        </>
      ) : null}

      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.profileForm.trainingDaysPerWeek}
      </ThemedText>
      <View style={styles.chips}>
        {[1, 2, 3, 4, 5, 6, 7].map((value) => (
          <Chip key={value} label={String(value)} active={days === value} onPress={() => change('days', days === value ? null : value)} />
        ))}
      </View>

      <Field
        label={t.profileForm.injuriesAndNotes}
        value={notes}
        onChangeText={(value) => change('notes', value)}
        placeholder={t.profileForm.whatYourCoachShould}
        multiline
        numberOfLines={4}
        style={styles.notes}
      />

      <ErrorText message={error} />
      <Button title={saved ? t.profileForm.savedTick : t.profileForm.saveMyDetails} onPress={save} loading={saving} />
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
