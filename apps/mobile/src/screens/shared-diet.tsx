'use no memo';

import type { Diet, SharedDietView } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api } from '@/lib/api';
import { todayISO } from '@/lib/dates';
import { useDiets } from '@/lib/diets';
import { useFoods } from '@/lib/foods';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

const number = (n: number) => n.toLocaleString(getLocale());

/** Una dieta que comparte un amigo: comidas con alimentos y gramos, las calorías del día, y un botón para guardarla. */
export function SharedDietScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { reload } = useDiets();
  const { reload: reloadFoods } = useFoods();
  const [diet, setDiet] = useState<SharedDietView | null>(null);
  const [gone, setGone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<SharedDietView>(`/shared-diets/${id}`)
      .then((d) => !cancelled && setDiet(d))
      .catch((e) => !cancelled && (e instanceof ApiError && e.status === 404 ? setGone(true) : setError(t.sharedDiet.couldnTLoadIt)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/amigos'));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const saved = await api.post<Diet>(`/shared-diets/${id}/save`, { startDate: todayISO() });
      // Puede haberse creado algún alimento propio: se vuelve a pedir el catálogo.
      await Promise.all([reload(), reloadFoods()]);
      // Se guarda como una más, SIN ponerla como actual: directo a su copia.
      router.replace({ pathname: '/mi-dieta/[id]', params: { id: saved.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : t.sharedDiet.couldnTSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen title={diet?.name ?? tr().sharedDiet.diet} subtitle={diet ? t.sharedDiet.by(diet.owner.username) : undefined} stacked fade onBack={goBack}>
      {gone ? (
        <ThemedText themeColor="textSecondary">{t.sharedDiet.thisDietIsNo}</ThemedText>
      ) : !diet ? (
        error ? <ErrorText message={error} /> : <ActivityIndicator color={theme.primary} />
      ) : (
        <>
          <View style={styles.owner}>
            <Avatar name={diet.owner.username} photoUrl={diet.owner.photoUrl} size={32} />
            <ThemedText type="small" themeColor="textSecondary" style={styles.ownerText}>
              {t.sharedDiet.oneDayOfThis(number(diet.totals.kcal), diet.totals.protein, diet.totals.carbs, diet.totals.fat)}
            </ThemedText>
          </View>

          {diet.meals.map((meal, index) => (
            <Card key={index} style={styles.meal}>
              <View style={styles.mealHead}>
                <ThemedText type="smallBold">
                  {meal.time} · {meal.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t.sharedDiet.kcal(number(meal.kcal))}
                </ThemedText>
              </View>
              {meal.items.map((item, i) => (
                <View key={i} style={styles.item}>
                  <ThemedText type="small" style={styles.itemName}>
                    {item.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t.sharedDiet.gKcal(number(item.grams), number(item.kcal))}
                  </ThemedText>
                </View>
              ))}
            </Card>
          ))}

          <ErrorText message={error} />
          <Button title={t.sharedDiet.saveAsMine} onPress={() => void save()} loading={saving} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            {t.sharedDiet.aCopyOfYour(diet.owner.username)}
          </ThemedText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  owner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  ownerText: { flex: 1 },
  meal: { gap: Spacing.one },
  mealHead: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  itemName: { flex: 1 },
  note: { textAlign: 'center' },
});
