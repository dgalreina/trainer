'use no memo';

import { createFoodSchema, foodNameKey, type FoodCategory } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Button, Chip, ErrorText, Field, LinkButton } from '@/components/form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { FOOD_CATEGORY_LABELS, FOOD_CATEGORY_LIST } from '@/lib/food-labels';
import { useFoods } from '@/lib/foods';
import { tr, useT } from '@/i18n';

const FORM_FIELDS = [
  { key: 'name', get label() {
    return tr().screensFoods.name;
  }, numeric: false },
  { key: 'kcal', get label() {
    return tr().screensFoods.caloriesKcal;
  }, numeric: true },
  { key: 'protein', get label() {
    return tr().screensFoods.proteinG;
  }, numeric: true },
  { key: 'carbs', get label() {
    return tr().screensFoods.carbsG;
  }, numeric: true },
  { key: 'fat', get label() {
    return tr().screensFoods.fatG;
  }, numeric: true },
] as const;

const toNumber = (text: string) => Number(text.replace(',', '.').trim() || 'NaN');

/** Catálogo de alimentos con sus macros por 100 g. Se pueden añadir alimentos propios. */
export function FoodsScreen() {
  const t = useT();
  const router = useRouter();
  const theme = useTheme();
  const { foods, loading, error: loadError, reload, create, archive } = useFoods();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FoodCategory | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });

  const key = foodNameKey(query);
  const visible = useMemo(
    () =>
      foods.filter(
        (f) => (!category || f.category === category) && (!key || foodNameKey(f.name).includes(key)),
      ),
    [foods, category, key],
  );

  function openForm() {
    setForm({ name: query.trim(), kcal: '', protein: '', carbs: '', fat: '' });
    setError(null);
    setAdding(true);
  }

  async function onSave() {
    const parsed = createFoodSchema.safeParse({
      name: form.name,
      category: category ?? 'otros',
      kcal: toNumber(form.kcal),
      protein: toNumber(form.protein),
      carbs: toNumber(form.carbs),
      fat: toNumber(form.fat),
    });
    if (!parsed.success) {
      setError(t.screensFoods.checkTheNameAnd);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await create(parsed.data);
      setAdding(false);
      setQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.screensFoods.couldnTCreateThe);
    } finally {
      setSaving(false);
    }
  }

  const set = (field: keyof typeof form) => (text: string) =>
    setForm((prev) => ({ ...prev, [field]: text }));

  return (
    <Screen
      title={t.screensFoods.foods}
      scroll={false}
      stacked
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/dieta'))}>
      <Field
        label={t.screensFoods.search}
        accessibilityLabel={t.screensFoods.search}
        value={query}
        onChangeText={setQuery}
        placeholder={t.screensFoods.chickenRiceBanana}
        autoCapitalize="none"
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        <View style={styles.chips}>
          <Chip label={t.screensFoods.all} active={!category} onPress={() => setCategory(null)} />
          {FOOD_CATEGORY_LIST.map((c) => (
            <Chip
              key={c}
              label={FOOD_CATEGORY_LABELS[c]}
              active={category === c}
              onPress={() => setCategory(category === c ? null : c)}
            />
          ))}
        </View>
      </ScrollView>

      <ErrorText message={adding ? null : (error ?? loadError)} />

      <FlatList
        showsVerticalScrollIndicator={false}
        data={visible}
        keyExtractor={(f) => f.id}
        refreshing={loading}
        onRefresh={reload}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          adding ? (
            <Card style={styles.form}>
              <ThemedText type="smallBold">{t.screensFoods.yourOwnFoodValues}</ThemedText>
              {FORM_FIELDS.map(({ key: field, label, numeric }) => (
                <Field
                  key={field}
                  label={label}
                  accessibilityLabel={label}
                  value={form[field]}
                  onChangeText={set(field)}
                  keyboardType={numeric ? 'decimal-pad' : 'default'}
                  // La tarjeta ya es del color de los campos: se oscurecen un punto para verse.
                  style={{ backgroundColor: theme.backgroundSelected }}
                />
              ))}
              <ThemedText type="small" themeColor="textSecondary">
                {t.screensFoods.categoryTheOneYou(FOOD_CATEGORY_LABELS[category ?? 'otros'])}
              </ThemedText>
              <ErrorText message={error} />
              <Button title={t.screensFoods.saveFood} onPress={onSave} loading={saving} />
              <LinkButton title={t.screensFoods.cancel} onPress={() => setAdding(false)} centered />
            </Card>
          ) : (
            <Button title={t.screensFoods.createYourOwnFood} variant="secondary" onPress={openForm} />
          )
        }
        ListEmptyComponent={
          loading ? undefined : (
            <ThemedText themeColor="textSecondary">{t.screensFoods.noFoodsMatch}</ThemedText>
          )
        }
        renderItem={({ item }) => (
          <Card style={styles.row}>
            <View style={styles.rowText}>
              <ThemedText>{item.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.screensFoods.kcalPCF(item.kcal, item.protein, item.carbs, item.fat, item.ownerId ? tr().screensFoods.yours : '')}
              </ThemedText>
            </View>
            {item.ownerId && (
              <Pressable
                accessibilityLabel={t.screensFoods.archive(item.name)}
                onPress={() =>
                  archive(item).catch((err) =>
                    setError(err instanceof Error ? err.message : t.screensFoods.couldnTArchiveIt),
                  )
                }
                hitSlop={10}>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>✕</ThemedText>
              </Pressable>
            )}
          </Card>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipScroll: { flexGrow: 0, flexShrink: 0 },
  chips: { flexDirection: 'row', gap: Spacing.two },
  list: { gap: Spacing.two, paddingBottom: Spacing.four },
  form: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowText: { flex: 1 },
});
