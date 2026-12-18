'use no memo';

import {
  foodMacros,
  foodNameKey,
  mealMacros,
  type Food,
  type Meal,
  type UpdateMeal,
} from '@trainer/shared';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Card } from '@/components/card';
import { Button, Chip, ErrorText, Field, LinkButton } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { TimeField } from '@/components/time-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tr, useT } from '@/i18n';

const MAX_RESULTS = 8;

const toNumber = (text: string) => Number(text.replace(',', '.').trim() || 'NaN');

// Al mantener pulsado, iOS selecciona el texto y abre su menú: se evita con estas propiedades de la web.
const noSelect = { userSelect: 'none', WebkitTouchCallout: 'none' } as object;

/** Una comida de la dieta: hora, nombre, sus alimentos con gramos y lo que suman. */
export function MealCard({
  meal,
  foods,
  byId,
  onChange,
  onRemove,
}: {
  meal: Meal;
  foods: Food[];
  byId: Map<string, Food>;
  onChange: (changes: UpdateMeal) => Promise<void>;
  onRemove: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  // Alimento cuya cantidad se está cambiando (índice en `meal.items`); se abre con un toque.
  const [editingItem, setEditingItem] = useState<number | null>(null);
  const [name, setName] = useState(meal.name);
  const [time, setTime] = useState(meal.time);
  const [error, setError] = useState<string | null>(null);

  const total = mealMacros(meal, byId);

  async function run(changes: UpdateMeal) {
    setError(null);
    try {
      await onChange(changes);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mealCard.couldnTSave);
      throw err;
    }
  }

  // Nombre y hora se guardan solos al dejar de tocarlos, sin botón.
  useEffect(() => {
    const trimmed = name.trim();
    if (!editing || !trimmed || !/^\d{2}:\d{2}$/.test(time)) return;
    if (trimmed === meal.name && time === meal.time) return;
    const timer = setTimeout(() => {
      run({ name: trimmed, time }).catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, name, time, meal.name, meal.time]);

  return (
    <Card tone="background" style={[styles.card, { borderWidth: 1, borderColor: theme.primary }]}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <ThemedText type="smallBold">
            {meal.time} · {meal.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t.mealCard.kcalPCF(total.kcal, total.protein, total.carbs, total.fat)}
          </ThemedText>
        </View>
        {/* El lápiz abre la edición de nombre y hora; con la edición abierta se cierra con ✓. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? t.mealCard.closeEditing : t.mealCard.editMeal}
          onPress={() => setEditing((v) => !v)}
          hitSlop={10}
          style={styles.edit}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={theme.primaryText} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            {editing ? (
              <Path d="M5 13l4 4L19 7" />
            ) : (
              <>
                <Path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
                <Path d="M13.5 6.5l4 4" />
              </>
            )}
          </Svg>
        </Pressable>
      </View>
      <View style={[styles.divider, { backgroundColor: theme.backgroundSelected }]} />

      {editing && (
        <View style={styles.block}>
          <View style={styles.editRow}>
            <View style={styles.editName}>
              <Field
                label={t.mealCard.name}
                accessibilityLabel={t.mealCard.mealName}
                value={name}
                onChangeText={setName}
                style={{ backgroundColor: theme.backgroundSelected }}
              />
            </View>
            <View style={styles.editTime}>
              <TimeField label={t.mealCard.time} value={time} onChange={setTime} background={theme.backgroundSelected} />
            </View>
          </View>
          <LinkButton title={t.mealCard.deleteMeal} onPress={onRemove} />
        </View>
      )}

      {meal.items.map((item, index) => {
        const food = byId.get(item.foodId);
        const macros = food ? foodMacros(food, item.grams) : null;
        if (editingItem === index && food) {
          return (
            <ItemEditor
              key={`${item.foodId}-${index}`}
              food={food}
              grams={item.grams}
              onCancel={() => setEditingItem(null)}
              onSave={async (grams) => {
                await run({ items: meal.items.map((it, i) => (i === index ? { ...it, grams } : it)) });
                setEditingItem(null);
              }}
            />
          );
        }
        return (
          <View key={`${item.foodId}-${index}`} style={styles.item}>
            {/* Un toque abre el cambio de cantidad. */}
            <Pressable
              accessibilityHint={t.mealCard.tapToChangeThe}
              onPress={() => {
                if (!food) return;
                setAdding(false);
                setEditingItem(index);
              }}
              style={[styles.headerText, noSelect]}>
              <ThemedText>
                {t.mealCard.g(item.grams, food?.name ?? t.mealCard.foodNotAvailable)}
              </ThemedText>
              {macros && (
                <ThemedText type="small" themeColor="textSecondary">
                  {t.mealCard.kcalPCF(macros.kcal, macros.protein, macros.carbs, macros.fat)}
                </ThemedText>
              )}
            </Pressable>
            <Pressable
              accessibilityLabel={t.mealCard.remove(food?.name ?? tr().sharedLabels.words.foodFallback)}
              hitSlop={10}
              onPress={() => run({ items: meal.items.filter((_, i) => i !== index) }).catch(() => {})}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>✕</ThemedText>
            </Pressable>
          </View>
        );
      })}

      {meal.items.length === 0 && !adding && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.mealCard.noFoodsYet}
        </ThemedText>
      )}

      {adding ? (
        <FoodPicker
          foods={foods}
          onCancel={() => setAdding(false)}
          onPick={async (foodId, grams) => {
            await run({ items: [...meal.items, { foodId, grams }] });
            setAdding(false);
          }}
        />
      ) : (
        <LinkButton
          title={t.mealCard.addFood}
          onPress={() => {
            setEditingItem(null);
            setAdding(true);
          }}
        />
      )}
      <ErrorText message={error} />
    </Card>
  );
}

/** Cambia la cantidad de un alimento ya añadido a la comida: gramos o una de sus porciones. */
export function ItemEditor({
  food,
  grams,
  onSave,
  onCancel,
}: {
  food: Food;
  grams: number;
  onSave: (grams: number) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const [text, setText] = useState(String(grams));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = toNumber(text);
  const preview = amount > 0 ? foodMacros(food, amount) : null;

  async function save() {
    if (!(amount > 0 && amount <= 5000)) return setError(t.mealCard.enterTheGramsBetween);
    setSaving(true);
    setError(null);
    try {
      await onSave(amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mealCard.couldnTSave);
      setSaving(false);
    }
  }

  return (
    <View style={[styles.picker, { backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="smallBold">{food.name}</ThemedText>
      <Field
        label={t.mealCard.amountG}
        accessibilityLabel={t.mealCard.grams}
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        placeholder="g"
        autoFocus
        style={{ backgroundColor: theme.backgroundElement }}
      />
      {food.portions.length > 0 && (
        <View style={styles.chips}>
          {food.portions.map((p) => (
            <Chip
              key={p.name}
              label={`${p.name} (${p.grams} g)`}
              active={amount === p.grams}
              onPress={() => setText(String(p.grams))}
            />
          ))}
        </View>
      )}
      {preview && (
        <ThemedText type="small" themeColor="textSecondary">
          {t.mealCard.kcalPCF(preview.kcal, preview.protein, preview.carbs, preview.fat)}
        </ThemedText>
      )}
      <ErrorText message={error} />
      <Button title={t.mealCard.saveAmount} onPress={save} loading={saving} />
      <LinkButton title={t.mealCard.cancel} onPress={onCancel} centered />
    </View>
  );
}

/** Busca un alimento del catálogo y pide la cantidad: en gramos o con una de sus porciones. */
export function FoodPicker({
  foods,
  onPick,
  onCancel,
}: {
  foods: Food[];
  onPick: (foodId: string, grams: number) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Food | null>(null);
  const [grams, setGrams] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = foodNameKey(query);
  const results = useMemo(
    () =>
      key ? foods.filter((f) => foodNameKey(f.name).includes(key)).slice(0, MAX_RESULTS) : [],
    [foods, key],
  );

  const amount = toNumber(grams);
  const preview = chosen && amount > 0 ? foodMacros(chosen, amount) : null;

  async function add() {
    if (!chosen) return;
    if (!(amount > 0 && amount <= 5000)) return setError(t.mealCard.enterTheGramsBetween);
    setSaving(true);
    setError(null);
    try {
      await onPick(chosen.id, amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mealCard.couldnTAddIt);
      setSaving(false);
    }
  }

  return (
    <View style={[styles.picker, { backgroundColor: theme.backgroundSelected }]}>
      {chosen ? (
        <>
          <ThemedText type="smallBold">{chosen.name}</ThemedText>
          <Field
            label={t.mealCard.amountG}
            accessibilityLabel={t.mealCard.grams}
            value={grams}
            onChangeText={setGrams}
            keyboardType="decimal-pad"
            placeholder="g"
            autoFocus
            style={{ backgroundColor: theme.backgroundElement }}
          />
          {chosen.portions.length > 0 && (
            <View style={styles.chips}>
              {chosen.portions.map((p) => (
                <Chip
                  key={p.name}
                  label={`${p.name} (${p.grams} g)`}
                  active={amount === p.grams}
                  onPress={() => setGrams(String(p.grams))}
                />
              ))}
            </View>
          )}
          {preview && (
            <ThemedText type="small" themeColor="textSecondary">
              {t.mealCard.kcalPCF(preview.kcal, preview.protein, preview.carbs, preview.fat)}
            </ThemedText>
          )}
          <ErrorText message={error} />
          <Button title={t.mealCard.addToTheMeal} onPress={add} loading={saving} />
          <LinkButton title={t.mealCard.chooseAnotherFood} onPress={() => setChosen(null)} centered />
        </>
      ) : (
        <>
          <Field
            label={t.mealCard.searchFood}
            accessibilityLabel={t.mealCard.searchFood}
            value={query}
            onChangeText={setQuery}
            placeholder={t.mealCard.chickenRiceBanana}
            autoCapitalize="none"
            autoFocus
            style={{ backgroundColor: theme.backgroundElement }}
          />
          {key && results.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              {t.mealCard.nothingWithThatName}
            </ThemedText>
          )}
          {results.map((food) => (
            <Pressable
              key={food.id}
              accessibilityRole="button"
              onPress={() => {
                setChosen(food);
                setGrams(food.portions[0] ? String(food.portions[0].grams) : '100');
              }}
              style={styles.result}>
              <ThemedText>{food.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.mealCard.kcal100G(food.kcal)}
              </ThemedText>
            </Pressable>
          ))}
          <LinkButton title={t.mealCard.cancel} onPress={onCancel} centered />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  header: { justifyContent: 'center', minHeight: 44 },
  titles: { alignItems: 'center', paddingHorizontal: 36 },
  edit: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: Spacing.one },
  divider: { height: 2, borderRadius: 1, marginBottom: Spacing.one },
  headerText: { flex: 1 },
  block: { gap: Spacing.three },
  editRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  editName: { flex: 1, gap: Spacing.one },
  editTime: { width: 130, gap: Spacing.one },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  picker: { gap: Spacing.two, padding: Spacing.three, borderRadius: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  result: { paddingVertical: Spacing.one },
});
