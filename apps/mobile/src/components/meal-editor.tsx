'use no memo';

import { foodMacros, sumMacros, type Diet, type MealItem } from '@trainer/shared';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Chip, ErrorText, Field, LinkButton } from '@/components/form';
import { FoodPicker, ItemEditor } from '@/components/meal-card';
import { Sheet } from '@/components/sheet';
import { ThemedText } from '@/components/themed-text';
import { TimeField } from '@/components/time-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDay, startOfDay } from '@/lib/dates';
import { useFoods } from '@/lib/foods';
import { tr, useT } from '@/i18n';

export interface MealForm {
  name: string;
  /** "HH:MM" */
  time: string;
  items: MealItem[];
}

/** Lo que se guarda: el nombre, el momento exacto y los alimentos. */
export interface MealDraft {
  name: string;
  date: Date;
  items: MealItem[];
}

/**
 * Ventana para crear o editar una comida de un día. Guardar o borrar solo afecta a esa comida de
 * ese día: si venía de la dieta, la plantilla de la dieta no se toca (lo decide quien la abre).
 */
export function MealEditor({
  visible,
  day,
  initial,
  diet,
  canDelete,
  onSave,
  onDelete,
  onClose,
}: {
  visible: boolean;
  day: string;
  initial: MealForm;
  /** La dieta que rige ese día: al crear una comida nueva se puede empezar desde una suya. */
  diet?: Diet | null;
  canDelete: boolean;
  onSave: (draft: MealDraft) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const { foods } = useFoods();
  const byId = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const [name, setName] = useState(initial.name);
  const [time, setTime] = useState(initial.time);
  const [items, setItems] = useState<MealItem[]>(initial.items);
  const [picking, setPicking] = useState(false);
  // El alimento cuya cantidad se está cambiando (índice en `items`); se abre tocándolo.
  const [editing, setEditing] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cada vez que se abre, parte de lo que se le pasa (la ventana vive siempre montada).
  useEffect(() => {
    if (!visible) return;
    setName(initial.name);
    setTime(initial.time);
    setItems(initial.items);
    setPicking(false);
    setEditing(null);
    setError(null);
    // Solo al abrirse: las ediciones en curso no se pisan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const total = sumMacros(
    items.flatMap((item) => {
      const food = byId.get(item.foodId);
      return food ? [foodMacros(food, item.grams)] : [];
    }),
  );

  async function save() {
    if (!name.trim()) return setError(t.mealEditor.giveTheMealA);
    if (items.length === 0) return setError(t.mealEditor.addAtLeastOne);
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return setError(t.mealEditor.chooseAValidTime);

    const date = startOfDay(day);
    date.setHours(Number(match[1]), Number(match[2]));

    setSaving(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), date, items });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mealEditor.couldnTSaveThe);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    setError(null);
    try {
      await onDelete();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mealEditor.couldnTDeleteThe);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <ThemedText type="smallBold">{t.mealEditor.mealOn(formatDay(day))}</ThemedText>

      {!canDelete && diet && diet.meals.length > 0 && (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t.mealEditor.startFromYourDiet(diet.name)}
          </ThemedText>
          <View style={styles.chips}>
            {diet.meals.map((meal) => (
              <Chip
                key={meal.id}
                label={`${meal.time} ${meal.name}`}
                active={false}
                onPress={() => {
                  setName(meal.name);
                  setTime(meal.time);
                  setItems(meal.items);
                }}
              />
            ))}
          </View>
        </>
      )}

      <Field
        label={t.mealEditor.name}
        accessibilityLabel={t.mealEditor.mealName}
        value={name}
        onChangeText={setName}
        placeholder={t.mealEditor.breakfastLunchDinner}
        style={{ backgroundColor: theme.backgroundSelected }}
      />
      <TimeField label={t.mealEditor.time} value={time} onChange={setTime} background={theme.backgroundSelected} />

      {items.map((item, index) => {
        const food = byId.get(item.foodId);
        const macros = food ? foodMacros(food, item.grams) : null;
        if (editing === index && food) {
          return (
            <ItemEditor
              key={`${item.foodId}-${index}`}
              food={food}
              grams={item.grams}
              onCancel={() => setEditing(null)}
              onSave={async (grams) => {
                setItems((prev) => prev.map((it, i) => (i === index ? { ...it, grams } : it)));
                setEditing(null);
              }}
            />
          );
        }
        return (
          <View key={`${item.foodId}-${index}`} style={styles.itemRow}>
            {/* Un toque abre el cambio de cantidad, como en la dieta. */}
            <Pressable
              accessibilityRole="button"
              accessibilityHint={t.mealEditor.tapToChangeThe}
              onPress={() => {
                if (!food) return;
                setPicking(false);
                setEditing(index);
              }}
              style={styles.itemText}>
              <ThemedText>
                {t.mealEditor.g(item.grams, food?.name ?? tr().mealEditor.food)}
              </ThemedText>
              {macros && (
                <ThemedText type="small" themeColor="textSecondary">
                  {t.mealEditor.kcalPCF(macros.kcal, macros.protein, macros.carbs, macros.fat)}
                </ThemedText>
              )}
            </Pressable>
            <Pressable
              accessibilityLabel={t.mealEditor.remove(food?.name ?? tr().sharedLabels.words.foodFallback)}
              hitSlop={10}
              onPress={() => {
                setEditing(null);
                setItems((prev) => prev.filter((_, i) => i !== index));
              }}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>✕</ThemedText>
            </Pressable>
          </View>
        );
      })}

      {picking ? (
        <FoodPicker
          foods={foods}
          onCancel={() => setPicking(false)}
          onPick={async (foodId, grams) => {
            setItems((prev) => [...prev, { foodId, grams }]);
            setPicking(false);
          }}
        />
      ) : (
        <LinkButton
          title={t.mealEditor.addFood}
          onPress={() => {
            setEditing(null);
            setPicking(true);
          }}
        />
      )}

      {items.length > 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.mealEditor.totalKcalPC(total.kcal, total.protein, total.carbs, total.fat)}
        </ThemedText>
      )}
      <ErrorText message={error} />
      <Button title={t.mealEditor.saveMeal} onPress={save} loading={saving} />
      {canDelete && <Button variant="danger" title={t.mealEditor.deleteMeal} onPress={remove} disabled={saving} />}
      <Button variant="secondary" title={t.mealEditor.cancel} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  itemText: { flex: 1 },
});
