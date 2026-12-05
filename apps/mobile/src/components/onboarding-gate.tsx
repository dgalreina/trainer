import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useCoach } from '@/lib/coach';
import { useDiets } from '@/lib/diets';
import { useMe } from '@/lib/me';
import { useSettings } from '@/lib/settings';
import { useTrainings } from '@/lib/trainings';

/**
 * Lleva a un usuario nuevo a la bienvenida y, cuando la ha pasado y su plan incluye IA, hace que el entrenador se
 * presente (también si la IA se le activa más tarde: al volver a abrir la app). No pinta nada; solo con sesión.
 */
export function OnboardingGate() {
  const router = useRouter();
  const pathname = usePathname();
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
    loaded && Boolean(settings.onboardedAt) && !settings.coachWelcomed && (usage?.capTokens ?? 0) > 0 && pathname !== '/bienvenida';
  const welcomed = useRef(false);
  useEffect(() => {
    if (!meetCoach || welcomed.current) return;
    welcomed.current = true;
    welcome();
  }, [meetCoach, welcome]);

  return null;
}
