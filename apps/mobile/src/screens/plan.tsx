import type { AiPlan } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { CoachOrb } from '@/components/coach/coach-orb';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useCoach } from '@/lib/coach';

const PRO_FEATURES = [
  'Un entrenador personal que te conoce y está siempre disponible',
  'Entrenamientos y dietas hechos a tu medida',
  'Su opinión al terminar cada entreno',
  'Apunta comidas con una foto o contándoselo',
  'Compara tus fotos de progreso',
];

const FREE_SUMMARY = 'Entrenos, dietas, calendario y amigos, sin entrenador.';

/**
 * «Elige tu plan»: Pro (con el entrenador) es la protagonista; Gratis es un enlace discreto debajo, para que la elección
 * natural sea Pro. Sale una vez al terminar la bienvenida (`?inicio=1`) y desde Yo > Mi cuenta > «Cambiar de plan». Pro aún
 * no se puede contratar (llegará con la App Store). Con un código promocional se pasa a Legacy (Pro gratis para siempre);
 * el código solo se ofrece en la web: en la app de iPhone, Apple no permite desbloquear con códigos propios lo que vende
 * su suscripción, y allí lo pone el administrador.
 */
export function PlanScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { inicio } = useLocalSearchParams<{ inicio?: string }>();
  const first = inicio === '1';
  const { usage, refreshUsage } = useCoach();
  const plan: AiPlan = usage?.isAdmin ? 'pro' : (usage?.plan ?? 'gratis');
  const withCoach = plan === 'pro' || plan === 'legacy' || plan === 'prueba';
  const legacy = plan === 'legacy';

  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redeemed, setRedeemed] = useState(false);

  const leave = () => (first || !router.canGoBack() ? router.replace('/') : router.back());

  async function redeem() {
    setRedeeming(true);
    setError(null);
    try {
      await api.post('/me/plan/redeem', { code: code.trim() });
      await refreshUsage();
      setRedeemed(true);
      setShowCode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido canjear el código.');
    } finally {
      setRedeeming(false);
    }
  }

  // El código, solo en la web (ver arriba) y solo a quien aún no tiene el entrenador.
  const canRedeem = Platform.OS === 'web' && !withCoach;

  return (
    <Screen title={first ? 'Elige tu plan' : 'Tu plan'} stacked fade onBack={first ? undefined : leave}>
      <View style={[styles.hero, { backgroundColor: theme.tealSoft, borderColor: theme.teal }]}>
        <HeroGradient />
        {withCoach ? (
          <View style={[styles.current, { backgroundColor: theme.light }]}>
            <ThemedText type="smallBold" style={{ color: theme.aiText }}>
              Tu plan
            </ThemedText>
          </View>
        ) : null}

        <View style={styles.orb}>
          <CoachOrb size={84} />
        </View>
        <ThemedText type="subtitle" style={[styles.center, { color: theme.aiText }]}>
          {legacy ? 'Élite Trainer Legacy' : 'Élite Trainer Pro'}
        </ThemedText>
        <ThemedText style={[styles.center, styles.tagline]} themeColor="textSecondary">
          {legacy ? 'Pro gratis para siempre' : 'Tu entrenador personal, solo para ti'}
        </ThemedText>

        <View style={styles.features}>
          {PRO_FEATURES.map((feature) => (
            <View key={feature} style={styles.feature}>
              <View style={[styles.tick, { backgroundColor: theme.light }]}>
                <ThemedText type="smallBold" style={[styles.tickText, { color: theme.aiText }]}>
                  ✓
                </ThemedText>
              </View>
              <ThemedText type="small" style={styles.featureText}>
                {feature}
              </ThemedText>
            </View>
          ))}
        </View>

        {redeemed ? (
          <View style={[styles.notice, { backgroundColor: theme.light }]}>
            <ThemedText type="smallBold" style={{ color: theme.aiText }}>
              ¡Código canjeado!
            </ThemedText>
            <ThemedText type="small">Ya tienes a tu entrenador personal, gratis para siempre.</ThemedText>
          </View>
        ) : legacy ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Gracias por estar desde el principio.
          </ThemedText>
        ) : null}

        {!withCoach ? (
          <>
            <View style={[styles.price, { backgroundColor: theme.light }]}>
              <ThemedText type="small" style={{ color: theme.aiText }}>
                Primer mes a precio reducido
              </ThemedText>
            </View>
            <View style={[styles.cta, styles.ctaSoon, { borderColor: theme.teal }]}>
              <ThemedText type="smallBold" style={{ color: theme.aiText }}>
                Muy pronto
              </ThemedText>
            </View>
          </>
        ) : first ? (
          <Pressable
            accessibilityRole="button"
            onPress={leave}
            style={({ pressed }) => [styles.cta, { backgroundColor: theme.teal }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              Empezar
            </ThemedText>
          </Pressable>
        ) : null}

        {canRedeem ? (
          showCode ? (
            <View style={styles.codeBox}>
              <View style={styles.codeRow}>
                <TextInput
                  value={code}
                  onChangeText={(t) => setCode(t.toUpperCase())}
                  placeholder="Tu código"
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="characters"
                  autoFocus
                  maxLength={24}
                  onSubmitEditing={() => code.trim().length >= 4 && void redeem()}
                  style={[styles.codeInput, { backgroundColor: theme.light, color: theme.text }]}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void redeem()}
                  disabled={code.trim().length < 4 || redeeming}
                  style={({ pressed }) => [
                    styles.codeButton,
                    { backgroundColor: theme.teal },
                    (pressed || code.trim().length < 4 || redeeming) && styles.pressed,
                  ]}>
                  <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                    {redeeming ? '…' : 'Canjear'}
                  </ThemedText>
                </Pressable>
              </View>
              {error ? (
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {error}
                </ThemedText>
              ) : null}
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setShowCode(true)} hitSlop={8} style={styles.link}>
              <ThemedText type="small" style={{ color: theme.aiText, textDecorationLine: 'underline' }}>
                Tengo un código
              </ThemedText>
            </Pressable>
          )
        ) : null}
      </View>

      {/* Gratis: discreto a propósito. */}
      {!withCoach ? (
        <View style={styles.free}>
          {first ? (
            <Pressable accessibilityRole="button" onPress={leave} hitSlop={8}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.freeLink}>
                Prefiero empezar gratis
              </ThemedText>
            </Pressable>
          ) : (
            <ThemedText type="smallBold" themeColor="textSecondary">
              Ahora tienes el plan Gratis
            </ThemedText>
          )}
          <ThemedText type="small" themeColor="textSecondary" style={[styles.center, styles.freeNote]}>
            {FREE_SUMMARY}
          </ThemedText>
        </View>
      ) : null}
    </Screen>
  );
}

/** Degradado suave de fondo de la tarjeta, en los colores del entrenador (cielo, verde azulado y un toque lima). */
function HeroGradient() {
  const theme = useTheme();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id="plan-hero" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={theme.skySoft} />
          <Stop offset="0.55" stopColor={theme.tealSoft} />
          <Stop offset="1" stopColor={theme.lime} stopOpacity={0.45} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#plan-hero)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: Radius.card,
    overflow: 'hidden',
    // Filo muy fino: sin él, el borde se diluía con la sombra.
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.four,
    gap: Spacing.two,
    ...({ boxShadow: '0 10px 30px rgba(31, 124, 138, 0.14)' } as object),
  },
  current: {
    position: 'absolute',
    top: Spacing.three,
    right: Spacing.three,
    borderRadius: Radius.pill,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  orb: { alignSelf: 'center', marginBottom: Spacing.one },
  center: { textAlign: 'center' },
  tagline: { marginTop: -Spacing.one },
  features: { gap: Spacing.two, marginVertical: Spacing.two },
  feature: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tick: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontSize: 13, lineHeight: 16 },
  featureText: { flex: 1 },
  notice: { borderRadius: Radius.card, padding: Spacing.three, gap: 2 },
  price: {
    alignSelf: 'center',
    borderRadius: Radius.pill,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
  },
  cta: {
    borderRadius: Radius.pill,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  ctaSoon: { borderWidth: 1.5, borderStyle: 'dashed' },
  pressed: { opacity: 0.6 },
  link: { alignSelf: 'center', paddingVertical: Spacing.one },
  codeBox: { gap: Spacing.one },
  codeRow: { flexDirection: 'row', gap: Spacing.two },
  codeInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    letterSpacing: 1,
  },
  codeButton: { borderRadius: Radius.pill, paddingHorizontal: Spacing.four, justifyContent: 'center' },
  free: { alignItems: 'center', gap: Spacing.one, marginTop: Spacing.three },
  freeLink: { textDecorationLine: 'underline' },
  freeNote: { maxWidth: 280 },
});
