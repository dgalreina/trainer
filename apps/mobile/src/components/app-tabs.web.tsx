import { usePathname, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { TabIcon } from '@/components/tab-icon';
import { useT } from '@/i18n';
import { TabsPager } from '@/components/tabs-pager';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFriends } from '@/lib/friends';
import { tabPosition } from '@/lib/tab-position';
import { TABS, tabIndexFromPath } from '@/lib/tabs';

// Por debajo de este ancho las pestañas ocupan todo el espacio: sin nombre de marca.
const BRAND_MIN_WIDTH = 520;
// Por debajo de este ancho los nombres van algo más pequeños.
const COMPACT_MAX_WIDTH = 440;
/** Hueco entre el borde de la barra y la marca de la pestaña, igual por arriba, por abajo y por los lados. */
const BAR_PADDING = 6;
/** Redondeo normal de la marca. */
const MARK_RADIUS = Spacing.three;

/**
 * Pestañas de la web: el paginador con las pantallas y la barra flotante encima.
 * No usan el navegador de pestañas de Expo porque este solo muestra una pantalla a la vez,
 * y aquí hacen falta todas juntas para poder deslizarlas.
 */
export default function AppTabs() {
  return (
    <View style={styles.root}>
      <TabsPager />
      <TabBar />
    </View>
  );
}

function TabBar() {
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  // Un punto en Amigos cuando alguien espera respuesta: una solicitud o un mensaje sin leer.
  const { overview } = useFriends();
  const pending = (overview?.incoming.length ?? 0) > 0 || (overview?.newShared ?? 0) > 0 || Boolean(overview?.friends.some((f) => f.unread > 0));
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const active = tabIndexFromPath(pathname);
  const compact = width < COMPACT_MAX_WIDTH;
  const brand = width >= BRAND_MIN_WIDTH;
  // Lo que miden las pestañas juntas: todas son iguales.
  const [row, setRow] = useState({ width: 0, height: 0 });
  const tabWidth = row.width / TABS.length;

  // La marca de la pestaña se desliza con las páginas. En los extremos, el lado que toca el borde de la barra toma su
  // misma curva (concéntrica); el cambio de forma es gradual según se acerca.
  const mark = useAnimatedStyle(() => {
    const last = TABS.length - 1;
    const position = Math.min(Math.max(tabPosition.value, 0), last);
    const end = row.height / 2;
    // Con el nombre de la marca a la izquierda, la primera pestaña no toca el borde.
    const left = brand ? MARK_RADIUS : interpolate(position, [0, 1], [end, MARK_RADIUS], Extrapolation.CLAMP);
    const right = interpolate(position, [last - 1, last], [MARK_RADIUS, end], Extrapolation.CLAMP);
    return {
      transform: [{ translateX: position * tabWidth }],
      borderTopLeftRadius: left,
      borderBottomLeftRadius: left,
      borderTopRightRadius: right,
      borderBottomRightRadius: right,
    };
  }, [row.height, tabWidth, brand]);

  return (
    <View style={[styles.tabListContainer, compact && styles.tabListCompact]} pointerEvents="box-none">
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        {brand && (
          <ThemedText type="smallBold" style={styles.brandText}>
            Horyzon
          </ThemedText>
        )}

        <View
          style={styles.tabs}
          onLayout={(e) => setRow({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <Animated.View
          pointerEvents="none"
          style={[styles.mark, { width: tabWidth, backgroundColor: theme.backgroundSelected }, mark]}
        />
        {TABS.map((tab, i) => {
          const focused = i === active;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => router.navigate(tab.path)}
              style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]}>
              {/* Icono con su nombre debajo: todas iguales y se entienden sin aprenderse los dibujos. */}
              <View style={styles.tabButtonView}>
                <View>
                  <TabIcon name={tab.key} color={focused ? theme.text : theme.textSecondary} />
                  {tab.key === 'amigos' && pending ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
                </View>
                <ThemedText type="small" numberOfLines={1} themeColor={focused ? 'text' : 'textSecondary'} style={[styles.label, compact && styles.labelCompact]}>
                  {t.tabs[tab.key as keyof typeof t.tabs]}
                </ThemedText>
              </View>
            </Pressable>
          );
        })}
        </View>
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    padding: BAR_PADDING,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
  },
  tabListCompact: { paddingHorizontal: Spacing.two },
  tabs: { flex: 1, flexDirection: 'row' },
  mark: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  dot: { position: 'absolute', top: -1, right: -5, width: 8, height: 8, borderRadius: 4 },
  brandText: {
    paddingLeft: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
  // Todas el mismo ancho: la barra no se mueve al cambiar de pestaña.
  tabButton: { flex: 1 },
  tabButtonView: {
    alignItems: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.one,
  },
  label: { fontSize: 11, lineHeight: 13 },
  // En un móvil estrecho, algo más pequeña para que «Calendario» no se corte.
  labelCompact: { fontSize: 10.5 },
});
