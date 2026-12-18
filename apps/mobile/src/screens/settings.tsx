import type { LanguagePreference, PushContentMode } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';

import { Card } from '@/components/card';
import { Button } from '@/components/form';
import { HOLD_CRITICAL_MS, HoldButton } from '@/components/hold-button';
import { LocationCard } from '@/components/location-card';
import { OptionRows } from '@/components/option-rows';
import { PushCard } from '@/components/push-card';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccount } from '@/lib/account';
import { useCoach } from '@/lib/coach';
import { useFriends } from '@/lib/friends';
import { useLanguage } from '@/lib/language';
import { useSettings } from '@/lib/settings';
import { DARK_MODE_ENABLED, useThemePreference } from '@/lib/theme-preference';

/** Un título de grupo de ajustes. */
function Group({ title }: { title: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.group}>
      {title}
    </ThemedText>
  );
}

/** Ajustes: lo que se elige o se activa, agrupado. El nombre de usuario y la foto se cambian en «Mi cuenta», donde se ven. */
export function SettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { overview, setReceipts, setPushContent } = useFriends();
  const { messages, clearConversation, usage } = useCoach();
  const { requestDeletion } = useAccount();
  const { showTips, settings, setCoachNudges } = useSettings();
  const { forceLight, setForceLight } = useThemePreference();
  const { preference: languagePreference, setPreference: setLanguagePreference } = useLanguage();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/yo'));
  const named = Boolean(overview?.username);
  const content: PushContentMode = overview?.pushContent ?? 'name';

  return (
    <Screen title="Ajustes" stacked fade onBack={goBack}>
      <Group title="Avisos" />
      <PushCard always />
      {named ? (
        <Card style={styles.card}>
          <ThemedText type="smallBold">Qué dicen los avisos de mensajes</ThemedText>
          <OptionRows<PushContentMode>
            selected={content}
            onSelect={(mode) => mode && void setPushContent(mode)}
            options={[
              { value: 'full', title: 'Con el texto', hint: '«@ana: nos vemos a las 7»' },
              { value: 'name', title: 'Solo quién te escribe', hint: '«@ana te ha escrito»' },
              { value: 'none', title: 'Sin decir nada', hint: '«Tienes un mensaje nuevo»' },
            ]}
          />
          {content === 'full' ? (
            <ThemedText type="small" themeColor="textSecondary">
              Con el texto, tus mensajes viajan por los servidores de Apple y de Google hasta tu móvil para poder mostrarse en la pantalla bloqueada. Elige otra opción si prefieres que no.
            </ThemedText>
          ) : null}
        </Card>
      ) : null}

      <Group title="Idioma" />
      <Card style={styles.card}>
        <OptionRows<LanguagePreference>
          selected={languagePreference}
          onSelect={(value) => value && setLanguagePreference(value)}
          options={[
            { value: 'auto', title: 'Automático', hint: 'El idioma de tu móvil' },
            { value: 'es', title: 'Español' },
            { value: 'en', title: 'English', hint: 'En preparación: de momento solo cambia el formato de fechas y números' },
          ]}
        />
      </Card>

      <Group title="Privacidad" />
      {named ? (
        <Card>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <ThemedText type="smallBold">Confirmaciones de lectura</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {overview?.readReceipts === false
                  ? 'Apagadas: nadie ve cuándo lees sus mensajes, ni tú los de los demás. El «recibido» se sigue viendo.'
                  : 'Encendidas: tus amigos ven con un tick blanco cuándo has leído sus mensajes, y tú los suyos.'}
              </ThemedText>
            </View>
            <Switch
              accessibilityLabel="Confirmaciones de lectura"
              value={overview?.readReceipts !== false}
              onValueChange={(on) => void setReceipts(on)}
              trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
            />
          </View>
        </Card>
      ) : null}
      {named ? <LocationCard /> : null}

      {DARK_MODE_ENABLED ? (
        <>
          <Group title="Apariencia" />
          <Card>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <ThemedText type="smallBold">Usar siempre modo claro</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {forceLight ? 'La app se ve siempre en claro.' : 'Desactivado: la app sigue el modo de tu móvil.'}
                </ThemedText>
              </View>
              <Switch
                accessibilityLabel="Usar siempre modo claro"
                value={forceLight}
                onValueChange={setForceLight}
                trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
                thumbColor="#FFFFFF"
                {...({ activeThumbColor: '#FFFFFF' } as object)}
              />
            </View>
          </Card>
        </>
      ) : null}

      <Group title="Entrenador" />
      <Card>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <ThemedText type="smallBold">Mensajes del entrenador</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {settings.coachNudges
                ? 'Encendidos: un rato antes de tu hora habitual de entrenar, el entrenador te escribe un mensaje de ánimo (como mucho uno al día). Hace falta tener los avisos activados.'
                : 'Apagados: el entrenador solo habla cuando tú le escribes.'}
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Mensajes del entrenador"
            value={settings.coachNudges}
            onValueChange={(on) => void setCoachNudges(on).catch(() => {})}
            trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
            thumbColor="#FFFFFF"
            {...({ activeThumbColor: '#FFFFFF' } as object)}
          />
        </View>
      </Card>
      {messages.length > 0 ? (
        <HoldButton
          tone="danger"
          title="Borrar conversación con el entrenador"
          hint="Mantén pulsado para borrar"
          onConfirm={() => void clearConversation().catch(() => {})}
        />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Aún no has hablado con el entrenador.
        </ThemedText>
      )}
      {messages.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          El entrenador seguirá conociendo tu perfil y tus datos.
        </ThemedText>
      ) : null}

      <Group title="Ayuda" />
      <Button title="Ver las ayudas otra vez" variant="secondary" onPress={() => showTips().catch(() => {})} />
      <Button title="Repetir la bienvenida" variant="secondary" onPress={() => router.push('/bienvenida')} />

      <Group title="Ejercicios" />
      <Button title="Catálogo de ejercicios" variant="secondary" onPress={() => router.push('/ejercicios')} />

      <Group title="Información" />
      <Button title="Acerca de Horyzon" variant="secondary" onPress={() => router.push('/acerca')} />

      {usage?.isAdmin ? null : (
        <>
          <Group title="Cuenta" />
          <HoldButton
            tone="danger"
            title="Borrar mi cuenta"
            hint="Mantén pulsado 5 s para borrar"
            warning="Tu cuenta se borrará en 30 días; hasta entonces puedes recuperarla"
            duration={HOLD_CRITICAL_MS}
            onConfirm={() => void requestDeletion().catch(() => {})}
          />
          <ThemedText type="small" themeColor="textSecondary">
            Se borrarán tu perfil, entrenos, dieta, fotos y conversaciones. Tienes 30 días para cambiar de idea.
          </ThemedText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: Spacing.three },
  card: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowText: { flex: 1, gap: Spacing.half },
});
