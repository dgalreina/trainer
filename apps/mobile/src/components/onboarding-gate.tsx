import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { Waves, WAVES_HEIGHT } from '@/components/waves';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';
import { NOT_NEW_KEY, useAuth } from '@/lib/auth';
import { useCoach } from '@/lib/coach';
import { useDiets } from '@/lib/diets';
import { useMe } from '@/lib/me';
import { useSettings } from '@/lib/settings';
import { getItem, setItem } from '@/lib/storage';
import { useTrainings } from '@/lib/trainings';

/** Si en este tiempo no se sabe si la cuenta es nueva (sin conexión), se enseña la app igualmente. */
const MAX_WAIT_MS = 6000;
/** Lo que tarda la pantalla de espera en desvanecerse sobre la que toque. */
const FADE_MS = 500;

/**
 * Lleva a un usuario nuevo a la bienvenida y, cuando la ha pasado y su plan incluye IA, hace que el entrenador se
 * presente (también si la IA se le activa más tarde: al volver a abrir la app). Solo con sesión.
 *
 * Mientras no se sabe si la cuenta es nueva tapa la app: si no, «Hoy» asomaba un instante antes de la bienvenida. El
 * dispositivo recuerda las cuentas que no lo son, y con ellas no se espera.
 */
export function OnboardingGate() {
  const router = useRouter();
  const pathname = usePathname();
  const theme = useTheme();
  const t = useT();
  const { email } = useAuth();
  const { settings, loaded, showTips } = useSettings();
  const { profile, loading: meLoading, error: meError, latestWeight } = useMe();
  const { diets, loading: dietsLoading, error: dietsError } = useDiets();
  const { trainings, loading: trainingsLoading, error: trainingsError } = useTrainings();
  const { usage, welcome } = useCoach();

  // Nuevo de verdad: sin bienvenida y sin nada guardado (quien ya usaba la app no la ve).
  const isNew =
    loaded &&
    settings.onboardedAt === null &&
    !meLoading &&
    !trainingsLoading &&
    !trainingsError &&
    !dietsLoading &&
    !dietsError &&
    !meError &&
    Object.values(profile).every((value) => value === null) &&
    latestWeight === null &&
    trainings.length === 0 &&
    diets.length === 0;

  const redirected = useRef(false);
  useEffect(() => {
    if (!isNew || redirected.current) return;
    redirected.current = true;
    router.replace('/bienvenida');
    // Solo quien es nuevo de verdad tendrá las mini ayudas de cada pantalla.
    showTips().catch(() => {});
  }, [isNew, router, showTips]);

  const meetCoach =
    loaded &&
    Boolean(settings.onboardedAt) &&
    !settings.coachWelcomed &&
    (usage?.capTokens ?? 0) > 0 &&
    // En «Elige tu plan» se espera a que siga: si canjea un código, el entrenador se presenta al salir.
    pathname !== '/bienvenida' &&
    pathname !== '/plan';
  const welcomed = useRef(false);
  useEffect(() => {
    if (!meetCoach || welcomed.current) return;
    welcomed.current = true;
    welcome();
  }, [meetCoach, welcome]);

  /** Null mientras se lee del dispositivo. */
  const [knownNotNew, setKnownNotNew] = useState<boolean | null>(null);
  useEffect(() => {
    void getItem(NOT_NEW_KEY).then((saved) => setKnownNotNew(saved === email));
  }, [email]);

  const checking = meLoading || trainingsLoading || dietsLoading;
  const failed = meError || Boolean(trainingsError) || Boolean(dietsError);
  const decided = loaded && (Boolean(settings.onboardedAt) || (!checking && !isNew));
  useEffect(() => {
    if (decided && !failed && email) void setItem(NOT_NEW_KEY, email);
  }, [decided, failed, email]);

  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGaveUp(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const cover = !knownNotNew && !gaveUp && !decided && pathname !== '/bienvenida';
  // Al terminar no desaparece de golpe: se desvanece sobre la pantalla que toque. Como las ondas de las dos van
  // acompasadas, parece que se quedan y que lo demás aparece sobre ellas (la transición es de la web).
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (cover) return setGone(false);
    const timer = setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(timer);
  }, [cover]);

  // Quien no ha tenido que esperar (`knownNotNew`) no ve ni el fundido.
  if (!cover && (gone || knownNotNew)) return null;
  return (
    <ThemedView
      style={[styles.cover, { opacity: cover ? 1 : 0, pointerEvents: cover ? 'auto' : 'none' }, fade]}
      accessibilityLabel={cover ? t.onboarding.openingApp : undefined}
      aria-hidden={!cover}>
      <Waves height={WAVES_HEIGHT} />
      <View style={styles.center}>
        <ActivityIndicator color={theme.primary} />
      </View>
    </ThemedView>
  );
}

const fade = { transitionProperty: 'opacity', transitionDuration: `${FADE_MS}ms`, transitionTimingFunction: 'ease-in-out' } as object;

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
