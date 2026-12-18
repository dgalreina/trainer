'use no memo';

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/form';
import { HOLD_CRITICAL_MS, HoldButton } from '@/components/hold-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Waves, WAVES_HEIGHT } from '@/components/waves';
import { Spacing } from '@/constants/theme';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

/**
 * Lo que ve una cuenta que ha pedido borrarse, en lugar de la app: puede recuperarla, borrarla ya (mantener pulsado 5 s)
 * o cerrar sesión. Hasta que pase la fecha nadie la ve en la app.
 */
export function AccountPending({ deleteAt, onRecover }: { deleteAt: string; onRecover: () => Promise<void> }) {
  const t = useT();
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const date = new Date(deleteAt).toLocaleDateString(getLocale(), { day: 'numeric', month: 'long', year: 'numeric' });

  async function recover() {
    setBusy(true);
    setError(null);
    try {
      await onRecover();
    } catch {
      setError(t.accountPending.couldnTRecoverIt);
      setBusy(false);
    }
  }

  async function deleteNow() {
    setError(null);
    try {
      await api.post('/me/account/delete-now', {});
      // La cuenta ya no existe: se cierra la sesión.
      await signOut();
    } catch {
      setError(t.accountPending.couldnTDeleteIt);
    }
  }

  return (
    <ThemedView style={styles.fill}>
      <Waves height={WAVES_HEIGHT} />
      <View style={styles.body}>
        <ThemedText type="subtitle">{t.accountPending.yourAccountWillBe(date)}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t.accountPending.onThatDayYour}
        </ThemedText>
        <Button title={t.accountPending.recoverMyAccount} onPress={() => void recover()} loading={busy} />
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <HoldButton
          tone="danger"
          title={t.accountPending.deleteNow}
          hint={t.accountPending.holdToDeleteNow}
          warning={tr().accountPending.deleteNowWarning}
          duration={HOLD_CRITICAL_MS}
          onConfirm={() => void deleteNow()}
        />
        <Button title={t.accountPending.signOut} variant="secondary" onPress={() => void signOut()} />
      </View>
    </ThemedView>
  );
}

/** Lo que ve una cuenta suspendida por un administrador, en lugar de la app. */
export function AccountSuspended() {
  const t = useT();
  const { signOut } = useAuth();
  return (
    <ThemedView style={styles.fill}>
      <Waves height={WAVES_HEIGHT} />
      <View style={styles.body}>
        <ThemedText type="subtitle">{t.accountPending.yourAccountIsSuspended}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t.accountPending.anAdministratorHasSuspended}
        </ThemedText>
        <Button title={t.accountPending.signOut} variant="secondary" onPress={() => void signOut()} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { flex: 1, paddingHorizontal: Spacing.four, paddingTop: Spacing.four, gap: Spacing.three, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
