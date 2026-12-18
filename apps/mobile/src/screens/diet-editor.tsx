'use no memo';

import { dietMacros } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { DateField } from '@/components/date-field';
import { Button, ErrorText, Field, LinkButton } from '@/components/form';
import { MealCard } from '@/components/meal-card';
import { HoldButton } from '@/components/hold-button';
import { Screen } from '@/components/screen';
import { ShareCard } from '@/components/share-card';
import { ThemedText } from '@/components/themed-text';
import { TimeField } from '@/components/time-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { confirmAction } from '@/lib/confirm';
import { isValidISODate, todayISO } from '@/lib/dates';
import { useDiets } from '@/lib/diets';
import { useFoods } from '@/lib/foods';
import { useMe } from '@/lib/me';
import { tr, useT } from '@/i18n';

/** Dieta: sus datos, el objetivo diario calculado y las comidas del día con sus alimentos. */
export function DietEditorScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { diets, loading, create, update, remove, addMeal, updateMeal, removeMeal } = useDiets();
  const { profile } = useMe();
  const { foods } = useFoods();
  const byId = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const isNew = id === 'nueva';
  const existing = isNew ? undefined : diets.find((d) => d.id === id);

  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [addingMeal, setAddingMeal] = useState(false);
  const [mealName, setMealName] = useState('');
  const [mealTime, setMealTime] = useState('08:00');

  // El formulario se rellena una sola vez, cuando la dieta está disponible.
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current || !existing) return;
    initialized.current = true;
    setName(existing.name);
    setStartDate(existing.startDate);
  }, [existing]);

  // Una dieta que ya existe se guarda sola: al dejar de tocar un campo válido, se envía el cambio.
  useEffect(() => {
    if (!existing || !initialized.current) return;
    const trimmed = name.trim();
    if (!trimmed || !isValidISODate(startDate)) return;
    if (trimmed === existing.name && startDate === existing.startDate) return;
    const timer = setTimeout(() => {
      update(existing.id, { name: trimmed, startDate })
        .then(() => setError(null))
        .catch((err) => setError(err instanceof Error ? err.message : t.dietEditor.couldnTSave));
    }, 700);
    return () => clearTimeout(timer);
  }, [existing, name, startDate, update]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/dieta'));
  async function onSave() {
    const trimmed = name.trim();
    if (!trimmed) return setError(t.dietEditor.giveTheDietA);
    if (!isValidISODate(startDate)) return setError(t.dietEditor.chooseAValidStart);

    setSaving(true);
    setError(null);
    try {
      // El objetivo no se pregunta aquí: parte del de «Yo» y los cálculos usan siempre el actual.
      const created = await create({ name: trimmed, goal: profile.goal ?? 'mantener', startDate });
      // Recién creada está vacía: se pasa a su página para añadirle comidas.
      router.replace({ pathname: '/mi-dieta/[id]', params: { id: created.id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.dietEditor.couldnTSave);
    } finally {
      setSaving(false);
    }
  }

  async function onShare(shared: boolean) {
    if (!existing) return;
    setSharing(true);
    setError(null);
    try {
      await update(existing.id, { shared });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.dietEditor.couldnTChangeIt);
    } finally {
      setSharing(false);
    }
  }

  async function onDelete() {
    if (!existing) return;
    // Sin ventana: el botón ya pide mantener pulsado.
    try {
      await remove(existing.id);
      goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.dietEditor.couldnTDeleteIt);
    }
  }

  async function onAddMeal() {
    if (!existing) return;
    if (!mealName.trim()) return setError(t.dietEditor.giveTheMealA);
    setError(null);
    try {
      await addMeal(existing.id, { name: mealName.trim(), time: mealTime, items: [] });
      setMealName('');
      setAddingMeal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.dietEditor.couldnTAddThe);
    }
  }

  if (!isNew && !existing) {
    return (
      <Screen title={t.dietEditor.diet} stacked onBack={goBack}>
        {loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : (
          <ThemedText themeColor="textSecondary">{t.dietEditor.thisDietWasnT}</ThemedText>
        )}
      </Screen>
    );
  }

  const total = existing ? dietMacros(existing, byId) : null;

  return (
    <Screen
      title={isNew ? t.dietEditor.newDiet : t.dietEditor.editDiet}
      subtitle={isNew ? undefined : existing?.name || undefined}
      stacked
      fade
      onBack={goBack}>
      <Field
        label={t.dietEditor.name}
        accessibilityLabel={t.dietEditor.dietName}
        value={name}
        onChangeText={setName}
        placeholder={t.dietEditor.cuttingBulking}
      />
      <DateField label={t.dietEditor.startDate} value={startDate} onChange={setStartDate} />

      <ErrorText message={error} />
      {isNew && <Button title={t.dietEditor.createDiet} onPress={onSave} loading={saving} />}

      {existing && total && (
        <>
          <ThemedText type="smallBold" style={styles.section}>
            {t.dietEditor.meals}
          </ThemedText>
          {existing.meals.length === 0 && !addingMeal && (
            <ThemedText themeColor="textSecondary">
              {t.dietEditor.itHasNoMeals}
            </ThemedText>
          )}
          {existing.meals.map((meal) => (
            <MealCard
              key={meal.id}
              meal={meal}
              foods={foods}
              byId={byId}
              onChange={async (changes) => {
                await updateMeal(existing.id, meal.id, changes);
              }}
              onRemove={async () => {
                const ok = await confirmAction(t.dietEditor.deleteMeal, t.dietEditor.willBeDeleted(meal.name), t.dietEditor.delete);
                if (ok) await removeMeal(existing.id, meal.id).catch(() => {});
              }}
            />
          ))}

          {addingMeal ? (
            <Card style={styles.newMeal}>
              <Field
                label={t.dietEditor.mealName}
                accessibilityLabel={t.dietEditor.newMealName}
                value={mealName}
                onChangeText={setMealName}
                placeholder={t.dietEditor.breakfastLunchDinner}
                style={{ backgroundColor: theme.backgroundSelected }}
              />
              <TimeField label={t.dietEditor.time} value={mealTime} onChange={setMealTime} />
              <Button title={t.dietEditor.addMeal} onPress={onAddMeal} />
              <LinkButton title={t.dietEditor.cancel} onPress={() => setAddingMeal(false)} centered />
            </Card>
          ) : (
            <Button variant="secondary" title={t.dietEditor.addMeal2} onPress={() => setAddingMeal(true)} />
          )}

          <Card tone="primarySoft" style={styles.targets}>
            <ThemedText type="smallBold">{t.dietEditor.yourDayOnThis}</ThemedText>
            <ThemedText>
              {t.dietEditor.kcalPCF(total.kcal, total.protein, total.carbs, total.fat)}
            </ThemedText>
          </Card>

          <ShareCard
            shared={Boolean(existing.shared)}
            sharing={sharing}
            onToggle={(next) => void onShare(next)}
            seen={tr().dietEditor.sharedSeen}
          />
          <HoldButton tone="danger" title={t.dietEditor.deleteDiet} hint={t.dietEditor.holdToDelete} onConfirm={() => void onDelete()} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  targets: { gap: Spacing.one },
  section: { marginTop: Spacing.two },
  newMeal: { gap: Spacing.two },
});
