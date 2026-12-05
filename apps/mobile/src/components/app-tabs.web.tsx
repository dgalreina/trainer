import { usePathname, useRouter } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { TabIcon } from '@/components/tab-icon';
import { TabsPager } from '@/components/tabs-pager';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { TABS, tabIndexFromPath } from '@/lib/tabs';

// Por debajo de este ancho las pestañas ocupan todo el espacio: sin nombre de marca.
const BRAND_MIN_WIDTH = 520;
// Por debajo de este ancho la barra se compacta (menos relleno) para que quepan todas sin salirse.
const COMPACT_MAX_WIDTH = 440;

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
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const active = tabIndexFromPath(pathname);
  const compact = width < COMPACT_MAX_WIDTH;

  return (
    <View style={[styles.tabListContainer, compact && styles.tabListCompact]} pointerEvents="box-none">
      <ThemedView type="backgroundElement" style={[styles.innerContainer, compact && styles.innerCompact]}>
        {width >= BRAND_MIN_WIDTH && (
          <ThemedText type="smallBold" style={styles.brandText}>
            Élite Trainer
          </ThemedText>
        )}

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
              <ThemedView
                type={focused ? 'backgroundSelected' : 'backgroundElement'}
                style={styles.tabButtonView}>
                <TabIcon name={tab.key} color={focused ? theme.text : theme.textSecondary} />
                <ThemedText type="small" numberOfLines={1} themeColor={focused ? 'text' : 'textSecondary'} style={[styles.label, compact && styles.labelCompact]}>
                  {tab.label}
                </ThemedText>
              </ThemedView>
            </Pressable>
          );
        })}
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
    paddingVertical: Spacing.one + 2,
    paddingHorizontal: Spacing.three,
    justifyContent: 'space-between',
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
  },
  tabListCompact: { paddingHorizontal: Spacing.two },
  innerCompact: { paddingHorizontal: Spacing.one + 2, gap: 0 },
  brandText: {
    marginRight: 'auto',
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
    borderRadius: Spacing.three,
  },
  label: { fontSize: 11, lineHeight: 13 },
  // En un móvil estrecho, algo más pequeña para que «Calendario» no se corte.
  labelCompact: { fontSize: 10.5 },
});
