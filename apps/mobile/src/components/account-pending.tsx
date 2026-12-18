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

/**
 * Lo que ve una cuenta que ha pedido borrarse, en lugar de la app: puede recuperarla, borrarla ya (mantener pulsado 5 s)
 * o cerrar sesión. Hasta que pase la fecha nadie la ve en la app.
 */
export function AccountPending({ deleteAt, onRecover }: { deleteAt: string; onRecover: () => Promise<void> }) {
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
      setError('No se ha podido recuperar. Prueba otra vez.');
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
      setError('No se ha podido borrar. Prueba otra vez.');
    }
  }

  return (
    <ThemedView style={styles.fill}>
      <Waves height={WAVES_HEIGHT} />
      <View style={styles.body}>
        <ThemedText type="subtitle">Tu cuenta se borrará el {date}</ThemedText>
        <ThemedText themeColor="textSecondary">
          Ese día se borrarán para siempre tu perfil, tus entrenos, tu dieta, tus fotos y tus conversaciones. Hasta entonces nadie te ve
          en la app y puedes cambiar de idea.
        </ThemedText>
        <Button title="Recuperar mi cuenta" onPress={() => void recover()} loading={busy} />
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        <HoldButton
          tone="danger"
          title="Borrar ahora"
          hint="Mantén pulsado para borrar ya"
          warning="Se borrará todo ahora mismo y no se puede deshacer"
          duration={HOLD_CRITICAL_MS}
          onConfirm={() => void deleteNow()}
        />
        <Button title="Cerrar sesión" variant="secondary" onPress={() => void signOut()} />
      </View>
    </ThemedView>
  );
}

/** Lo que ve una cuenta suspendida por un administrador, en lugar de la app. */
export function AccountSuspended() {
  const { signOut } = useAuth();
  return (
    <ThemedView style={styles.fill}>
      <Waves height={WAVES_HEIGHT} />
      <View style={styles.body}>
        <ThemedText type="subtitle">Tu cuenta está suspendida</ThemedText>
        <ThemedText themeColor="textSecondary">
          Un administrador ha suspendido tu cuenta, así que de momento no puedes usar la app. Si crees que es un error, contacta con
          quien te invitó a la app.
        </ThemedText>
        <Button title="Cerrar sesión" variant="secondary" onPress={() => void signOut()} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { flex: 1, paddingHorizontal: Spacing.four, paddingTop: Spacing.four, gap: Spacing.three, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
