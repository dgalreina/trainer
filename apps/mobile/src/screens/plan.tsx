import type { AiPlan } from '@trainer/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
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

const FREE_FEATURES = [
  'Tus entrenamientos y rutinas, serie a serie',
  'Dietas y lo que comes en el calendario',
  'Tu peso, tus marcas y tu progreso',
  'Amigos, chat y rankings',
];

const FREE_SUMMARY = 'Entrenos, dietas, calendario y amigos, sin entrenador.';

/**
 * Planes. Dos caras:
 * - **«Elige tu plan»** (una vez, al terminar la bienvenida: `?inicio=1`): Pro es la protagonista y Gratis un enlace
 *   discreto debajo, para que la elección natural sea Pro.
 * - **«Tu plan»** (Yo > Mi cuenta > «Cambiar de plan»): dos tarjetas iguales, Gratis y Pro, con la actual marcada; al
 *   tocar la otra se despliega cómo cambiar. Legacy no puede pasar a Gratis (lo perdería para siempre) y un administrador
 *   siempre es Pro.
 * Pro aún no se puede contratar (llegará con la App Store). Con un código promocional se pasa a Legacy (Pro gratis para
 * siempre); el código solo se ofrece en la web: en la app de iPhone, Apple no permite desbloquear con códigos propios lo
 * que vende su suscripción, y allí lo pone el administrador.
 */
export function PlanScreen() {
  const router = useRouter();
  const { inicio } = useLocalSearchParams<{ inicio?: string }>();
  const first = inicio === '1';
  const { usage, refreshUsage } = useCoach();
  const isAdmin = Boolean(usage?.isAdmin);
  const plan: AiPlan = isAdmin ? 'pro' : (usage?.plan ?? 'gratis');
  const withCoach = plan === 'pro' || plan === 'legacy' || plan === 'prueba';

  const [redeemed, setRedeemed] = useState(false);
  const leave = () => (first || !router.canGoBack() ? router.replace('/') : router.back());

  async function redeem(code: string) {
    await api.post('/me/plan/redeem', { code: code.trim() });
    await refreshUsage();
    setRedeemed(true);
  }

  // El código, solo en la web (ver arriba) y solo a quien aún no tiene el entrenador.
  const canRedeem = Platform.OS === 'web' && !withCoach;

  if (!first) {
    return (
      <Screen title="Tu plan" stacked fade onBack={leave}>
        <ComparePlans plan={plan} isAdmin={isAdmin} canRedeem={canRedeem} redeemed={redeemed} onRedeem={redeem} />
      </Screen>
    );
  }

  return (
    <Screen title="Elige tu plan" stacked fade>
      <ProCard plan={plan} hero current={withCoach}>
        {redeemed ? <Redeemed /> : null}
        {!withCoach ? (
          <ProSoon canRedeem={canRedeem} onRedeem={redeem} />
        ) : (
          <CtaButton title="Empezar" onPress={leave} />
        )}
      </ProCard>

      {/* Gratis: discreto a propósito. */}
      {!withCoach ? <FreeLink onPress={leave} /> : null}
    </Screen>
  );
}

/** «Tu plan»: Gratis y Pro, iguales, con la actual marcada; al tocar la otra se despliega cómo cambiar. */
function ComparePlans({
  plan,
  isAdmin,
  canRedeem,
  redeemed,
  onRedeem,
}: {
  plan: AiPlan;
  isAdmin: boolean;
  canRedeem: boolean;
  redeemed: boolean;
  onRedeem: (code: string) => Promise<void>;
}) {
  const withCoach = plan !== 'gratis';
  const [open, setOpen] = useState(false);

  const freeNote = isAdmin
    ? 'Como administrador siempre tienes Pro.'
    : plan === 'legacy'
      ? 'Tu plan Legacy es para siempre y no se cambia a Gratis: si lo dejaras, no podrías recuperarlo.'
      : 'Para pasar a Gratis, cancela tu suscripción.';

  return (
    <>
      <FreeCard current={!withCoach} onPress={withCoach && !open ? () => setOpen(true) : undefined} open={open}>
        {withCoach && open ? (
          <ThemedText type="small" themeColor="textSecondary">
            {freeNote}
          </ThemedText>
        ) : null}
      </FreeCard>

      <ProCard plan={plan} current={withCoach} onPress={!withCoach && !open ? () => setOpen(true) : undefined} open={open}>
        {redeemed ? <Redeemed /> : null}
        {!withCoach && open ? <ProSoon canRedeem={canRedeem} onRedeem={onRedeem} /> : null}
      </ProCard>

    </>
  );
}

/** Tarjeta de Gratis, en el salmón de la app. */
function FreeCard({
  current,
  onPress,
  open,
  children,
}: {
  current: boolean;
  onPress?: () => void;
  open?: boolean;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const body = (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: current || open ? theme.primary : theme.backgroundSelected },
        current && { borderWidth: 2 },
      ]}>
      <CardHeader title="Gratis" tagline="Para siempre" current={current} accent={theme.primaryText} light={theme.light} />
      <Features items={FREE_FEATURES} tickColor={theme.primaryText} tickBackground={theme.light} />
      {children}
      {onPress && !open ? <SwitchHint text="Cambiar a Gratis" color={theme.primaryText} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** Tarjeta de Pro (o Legacy), en los colores del entrenador. `hero`: la grande de «Elige tu plan». */
function ProCard({
  plan,
  hero,
  current,
  onPress,
  open,
  children,
}: {
  plan: AiPlan;
  hero?: boolean;
  current: boolean;
  onPress?: () => void;
  open?: boolean;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const legacy = plan === 'legacy';
  const title = legacy ? 'Legacy' : 'Pro';
  const tagline = legacy ? 'Pro gratis para siempre' : hero ? 'Tu entrenador personal, solo para ti' : 'Con tu entrenador personal';
  const body = (
    <View
      style={[
        hero ? styles.hero : styles.card,
        { backgroundColor: theme.tealSoft, borderColor: theme.teal },
        !hero && current && { borderWidth: 2 },
      ]}>
      <ProGradient />
      {hero ? (
        <>
          {current ? <Badge color={theme.aiText} background={theme.light} floating /> : null}
          <View style={styles.orb}>
            <CoachOrb size={84} />
          </View>
          <ThemedText type="subtitle" style={[styles.center, { color: theme.aiText }]}>
            {`Élite Trainer ${title}`}
          </ThemedText>
          <ThemedText style={[styles.center, styles.tagline]} themeColor="textSecondary">
            {tagline}
          </ThemedText>
        </>
      ) : (
        <CardHeader
          title={title}
          tagline={tagline}
          current={current}
          accent={theme.aiText}
          light={theme.light}
        />
      )}
      {!hero ? (
        <ThemedText type="small" themeColor="textSecondary">
          Todo lo de Gratis, y además:
        </ThemedText>
      ) : null}
      <Features items={PRO_FEATURES} tickColor={theme.aiText} tickBackground={theme.light} />
      {legacy ? (
        <ThemedText type="small" themeColor="textSecondary" style={hero ? styles.center : undefined}>
          Gracias por estar desde el principio.
        </ThemedText>
      ) : null}
      {children}
      {onPress && !open ? <SwitchHint text="Cambiar a Pro" color={theme.aiText} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

function CardHeader({
  title,
  tagline,
  current,
  accent,
  light,
  icon,
}: {
  title: string;
  tagline: string;
  current: boolean;
  accent: string;
  light: string;
  icon?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      {icon}
      <View style={styles.headerText}>
        <ThemedText type="subtitle" style={{ color: accent }}>
          {title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {tagline}
        </ThemedText>
      </View>
      {current ? <Badge color={accent} background={light} /> : null}
    </View>
  );
}

function Badge({ color, background, floating }: { color: string; background: string; floating?: boolean }) {
  return (
    <View style={[styles.badge, floating && styles.badgeFloating, { backgroundColor: background }]}>
      <ThemedText type="smallBold" style={{ color }}>
        Tu plan
      </ThemedText>
    </View>
  );
}

function Features({ items, tickColor, tickBackground }: { items: string[]; tickColor: string; tickBackground: string }) {
  return (
    <View style={styles.features}>
      {items.map((feature) => (
        <View key={feature} style={styles.feature}>
          <View style={[styles.tick, { backgroundColor: tickBackground }]}>
            <ThemedText type="smallBold" style={[styles.tickText, { color: tickColor }]}>
              ✓
            </ThemedText>
          </View>
          <ThemedText type="small" style={styles.featureText}>
            {feature}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function SwitchHint({ text, color }: { text: string; color: string }) {
  return (
    <ThemedText type="smallBold" style={[styles.hint, { color }]}>
      {`${text} ›`}
    </ThemedText>
  );
}

/** Pro todavía no se puede contratar: precio de entrada, «Muy pronto» y, en la web, el código. */
function ProSoon({ canRedeem, onRedeem }: { canRedeem: boolean; onRedeem: (code: string) => Promise<void> }) {
  const theme = useTheme();
  return (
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
      {canRedeem ? <CodeRedeem onRedeem={onRedeem} /> : null}
    </>
  );
}

function CodeRedeem({ onRedeem }: { onRedeem: (code: string) => Promise<void> }) {
  const theme = useTheme();
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = code.trim().length >= 4 && !redeeming;

  async function redeem() {
    setRedeeming(true);
    setError(null);
    try {
      await onRedeem(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido canjear el código.');
    } finally {
      setRedeeming(false);
    }
  }

  if (!showCode) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setShowCode(true)} hitSlop={8} style={styles.link}>
        <ThemedText type="small" style={{ color: theme.aiText, textDecorationLine: 'underline' }}>
          Tengo un código
        </ThemedText>
      </Pressable>
    );
  }
  return (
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
          onSubmitEditing={() => ready && void redeem()}
          style={[styles.codeInput, { backgroundColor: theme.light, color: theme.text }]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => void redeem()}
          disabled={!ready}
          style={({ pressed }) => [styles.codeButton, { backgroundColor: theme.teal }, (pressed || !ready) && styles.pressed]}>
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
  );
}

function Redeemed() {
  const theme = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.light }]}>
      <ThemedText type="smallBold" style={{ color: theme.aiText }}>
        ¡Código canjeado!
      </ThemedText>
      <ThemedText type="small">Ya tienes a tu entrenador personal, gratis para siempre.</ThemedText>
    </View>
  );
}

function CtaButton({ title, onPress }: { title: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.cta, { backgroundColor: theme.teal }, pressed && styles.pressed]}>
      <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

function FreeLink({ onPress }: { onPress: () => void }) {
  return (
    <View style={styles.free}>
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.freeLink}>
          Prefiero empezar gratis
        </ThemedText>
      </Pressable>
      <ThemedText type="small" themeColor="textSecondary" style={[styles.center, styles.freeNote]}>
        {FREE_SUMMARY}
      </ThemedText>
    </View>
  );
}

/** Degradado suave de fondo de la tarjeta de Pro, en los colores del entrenador (cielo, verde azulado y un toque lima). */
function ProGradient() {
  const theme = useTheme();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id="plan-pro" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={theme.skySoft} />
          <Stop offset="0.55" stopColor={theme.tealSoft} />
          <Stop offset="1" stopColor={theme.lime} stopOpacity={0.45} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#plan-pro)" />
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
  card: {
    borderRadius: Radius.card,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headerText: { flex: 1, gap: 2 },
  badge: { borderRadius: Radius.pill, paddingVertical: Spacing.one, paddingHorizontal: Spacing.three },
  badgeFloating: { position: 'absolute', top: Spacing.three, right: Spacing.three },
  orb: { alignSelf: 'center', marginBottom: Spacing.one },
  center: { textAlign: 'center' },
  tagline: { marginTop: -Spacing.one },
  features: { gap: Spacing.two, marginVertical: Spacing.one },
  feature: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tick: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontSize: 13, lineHeight: 16 },
  featureText: { flex: 1 },
  hint: { alignSelf: 'flex-end' },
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
