import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AutoCalibration } from '@/components/auto-calibration';
import { CoachButton } from '@/components/coach/coach-button';
import { CoachChat } from '@/components/coach/coach-chat';
import { OnboardingGate } from '@/components/onboarding-gate';
import { PushBridge } from '@/components/push-bridge';
import { ScreenTip } from '@/components/screen-tip';
import { AllSessionsProvider } from '@/lib/all-sessions';
import { AccountProvider } from '@/lib/account';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CoachProvider } from '@/lib/coach';
import { CoachPlanProvider } from '@/lib/coach-plan';
import { DietsProvider } from '@/lib/diets';
import { ExercisesProvider } from '@/lib/exercises';
import { FoodsProvider } from '@/lib/foods';
import { FriendsProvider } from '@/lib/friends';
import { LanguageBoundary, LanguageProvider } from '@/lib/language';
import { MeProvider } from '@/lib/me';
import { SettingsProvider } from '@/lib/settings';
import { appReady } from '@/lib/splash';
import { ThemePreferenceProvider, useThemePreference } from '@/lib/theme-preference';
import { TrainingsProvider } from '@/lib/trainings';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { status } = useAuth();
  const pathname = usePathname();
  // La pantalla de arranque: con sesión y en «Hoy» la quita «Hoy» cuando está completa; en lo demás, ya.
  useEffect(() => {
    if (status === 'signedOut' || (status === 'signedIn' && pathname !== '/')) appReady();
  }, [status, pathname]);
  // Mientras se recupera la sesión guardada no se decide a qué pantalla ir.
  if (status === 'loading') return null;
  const signedIn = status === 'signedIn';

  return (
    <>
    {/* Con sesión iniciada, el recálculo automático del gasto extra (no pinta nada). */}
    {signedIn ? <AutoCalibration /> : null}
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="entrenamiento/[id]/index" />
        <Stack.Screen name="entrenamiento/[id]/rutina/[rid]" />
        <Stack.Screen name="entreno/[id]/[rid]" />
        <Stack.Screen name="ejercicios" />
        <Stack.Screen name="alimentos" />
        <Stack.Screen name="mi-dieta/[id]" />
        <Stack.Screen name="bienvenida" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="entrenamiento-amigo/[id]" />
        <Stack.Screen name="dieta-amiga/[id]" />
        <Stack.Screen name="ajustes" />
        <Stack.Screen name="plan" />
        <Stack.Screen name="acerca" />
      </Stack.Protected>
      {/* Las normas y la privacidad se pueden abrir sin sesión (es la URL pública que piden las tiendas). */}
      <Stack.Screen name="normas" />
      <Stack.Screen name="privacidad" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
    {/* El entrenador: un icono flotante sobre todas las pantallas y su chat. */}
    {signedIn ? (
      <>
        <OnboardingGate />
        <PushBridge />
        <CoachButton />
        <CoachChat />
        <ScreenTip />
      </>
    ) : null}
    </>
  );
}

function ThemedApp() {
  const dark = useColorScheme() === 'dark';
  const { forceLight } = useThemePreference();
  const colors = Colors[dark ? 'dark' : 'light'];

  // Transición entre claro y oscuro (ver global.css). Va en un efecto de layout para que la clase llegue
  // en el mismo cambio que los colores nuevos, antes de pintar: si no, el salto ya habría ocurrido.
  const firstRender = useRef(true);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const root = document.documentElement;
    // Si el cambio ya lo anima una transición de vista (ver theme-preference.tsx), no se duplica.
    if (root.hasAttribute('data-view-transition')) return;
    root.classList.add('theme-transition');
    const timer = setTimeout(() => root.classList.remove('theme-transition'), 600);
    return () => clearTimeout(timer);
  }, [dark]);

  // En la web, el fondo de la página y el esquema de color del navegador siguen a la app:
  // si no, con el modo claro forzado en un móvil oscuro asomaría una franja oscura (rebote,
  // zonas seguras) y el navegador pintaría sus controles en oscuro.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const root = document.documentElement;
    root.style.backgroundColor = colors.background;
    document.body.style.backgroundColor = colors.background;
    root.style.colorScheme = forceLight ? 'light' : 'light dark';
  }, [colors.background, forceLight]);

  // El tema de navegación sale de nuestros tokens, no del de Expo.
  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      primary: colors.primary,
      border: colors.backgroundSelected,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <LanguageProvider>
      <AuthProvider>
        <AccountProvider>
        <AllSessionsProvider>
        <ExercisesProvider>
          <FoodsProvider>
          <TrainingsProvider>
            <DietsProvider>
              <MeProvider>
                <SettingsProvider>
                  <FriendsProvider>
                  <CoachPlanProvider>
                  <CoachProvider>
                    <AnimatedSplashOverlay />
                    <LanguageBoundary>
                      <RootNavigator />
                    </LanguageBoundary>
                  </CoachProvider>
                  </CoachPlanProvider>
                  </FriendsProvider>
                </SettingsProvider>
              </MeProvider>
            </DietsProvider>
          </TrainingsProvider>
          </FoodsProvider>
        </ExercisesProvider>
        </AllSessionsProvider>
        </AccountProvider>
      </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemePreferenceProvider>
      <ThemedApp />
    </ThemePreferenceProvider>
  );
}
