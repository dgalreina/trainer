'use no memo';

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
import { tr, useT } from '@/i18n';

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
  const t = useT();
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
    <Screen title={t.settings.settings} stacked fade onBack={goBack}>
      <Group title={t.settings.notifications} />
      <PushCard always />
      {named ? (
        <Card style={styles.card}>
          <ThemedText type="smallBold">{t.settings.whatMessageNotificationsSay}</ThemedText>
          <OptionRows<PushContentMode>
            selected={content}
            onSelect={(mode) => mode && void setPushContent(mode)}
            options={[
              { value: 'full', title: t.settings.withTheText, hint: t.settings.anaSeeYouAt },
              { value: 'name', title: t.settings.onlyWhoWroteTo, hint: t.settings.anaWroteToYou },
              { value: 'none', title: t.settings.sayingNothing, hint: t.settings.youHaveANew },
            ]}
          />
          {content === 'full' ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t.settings.withTheTextYour}
            </ThemedText>
          ) : null}
        </Card>
      ) : null}

      <Group title={t.settings.language} />
      <Card style={styles.card}>
        <OptionRows<LanguagePreference>
          selected={languagePreference}
          onSelect={(value) => value && setLanguagePreference(value)}
          options={[
            { value: 'auto', title: t.settings.automatic, hint: t.settings.yourPhoneSLanguage },
            { value: 'es', title: t.settings.espaOl },
            { value: 'en', title: t.settings.english, hint: t.settings.inPreparationTheWhole },
          ]}
        />
      </Card>

      <Group title={t.settings.privacy} />
      {named ? (
        <Card>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <ThemedText type="smallBold">{t.settings.readReceipts}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {overview?.readReceipts === false
                  ? t.settings.offNobodySeesWhen
                  : t.settings.onYourFriendsSee}
              </ThemedText>
            </View>
            <Switch
              accessibilityLabel={t.settings.readReceipts}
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
          <Group title={t.settings.appearance} />
          <Card>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <ThemedText type="smallBold">{t.settings.alwaysUseLightMode}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {forceLight ? t.settings.theAppAlwaysLooks : t.settings.offTheAppFollows}
                </ThemedText>
              </View>
              <Switch
                accessibilityLabel={t.settings.alwaysUseLightMode}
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

      <Group title={t.settings.coach} />
      <Card>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <ThemedText type="smallBold">{t.settings.coachMessages}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {settings.coachNudges
                ? t.settings.onAWhileBefore
                : t.settings.offTheCoachOnly}
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel={t.settings.coachMessages}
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
          title={t.settings.deleteConversationWithThe}
          hint={t.settings.holdToDelete}
          onConfirm={() => void clearConversation().catch(() => {})}
        />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.settings.youHavenTTalked}
        </ThemedText>
      )}
      {messages.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.settings.theCoachWillStill}
        </ThemedText>
      ) : null}

      <Group title={t.settings.help} />
      <Button title={t.settings.seeTheTipsAgain} variant="secondary" onPress={() => showTips().catch(() => {})} />
      <Button title={t.settings.repeatTheWelcome} variant="secondary" onPress={() => router.push('/bienvenida')} />

      <Group title={t.settings.exercises} />
      <Button title={t.settings.exerciseCatalogue} variant="secondary" onPress={() => router.push('/ejercicios')} />

      <Group title={t.settings.information} />
      <Button title={t.settings.aboutHoryzon} variant="secondary" onPress={() => router.push('/acerca')} />

      {usage?.isAdmin ? null : (
        <>
          <Group title={t.settings.account} />
          <HoldButton
            tone="danger"
            title={t.settings.deleteMyAccount}
            hint={t.settings.holdFor5S}
            warning={tr().settings.deleteAccountWarning}
            duration={HOLD_CRITICAL_MS}
            onConfirm={() => void requestDeletion().catch(() => {})}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t.settings.yourProfileWorkoutsDiet}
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
