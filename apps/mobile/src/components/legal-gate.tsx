import { LEGAL_MIN_AGE } from '@trainer/shared';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, LinkButton } from '@/components/form';
import { HOLD_CRITICAL_MS, HoldButton } from '@/components/hold-button';
import { LegalDocument } from '@/components/legal-document';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Waves, WAVES_HEIGHT } from '@/components/waves';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { LEGAL_DOCS, type LegalDocId } from '@/lib/legal-texts';

const CHECKS = [
  'Acepto las normas de uso y la política de privacidad.',
  'Doy permiso para usar mis datos de salud (peso, comidas y entrenos).',
  `Tengo ${LEGAL_MIN_AGE} años o más.`,
];

function Check({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={styles.check}>
      <View style={[styles.box, { borderColor: theme.primary, backgroundColor: checked ? theme.primary : 'transparent' }]}>
        {checked ? <ThemedText type="smallBold">✓</ThemedText> : null}
      </View>
      <ThemedText type="small" style={styles.checkText}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/**
 * Lo que sale en lugar de la app mientras no se hayan aceptado las normas y la privacidad (la primera vez, o al cambiar los
 * textos). Los textos se leen aquí mismo: la app de detrás aún no está montada.
 */
export function LegalGate({ updated, onAccept, onDelete }: { updated: boolean; onAccept: () => Promise<void>; onDelete: () => Promise<void> }) {
  const { signOut } = useAuth();
  const [checks, setChecks] = useState(CHECKS.map(() => false));
  const [reading, setReading] = useState<LegalDocId | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await onAccept();
    } catch {
      setError('No se ha podido guardar. Prueba otra vez.');
      setBusy(false);
    }
  }

  return (
    <ThemedView style={styles.fill}>
      {reading ? null : <Waves height={WAVES_HEIGHT} />}
      <SafeAreaView style={styles.fill}>
        {reading ? (
          <ScrollView key={reading} contentContainerStyle={styles.body}>
            <LinkButton title="‹ Volver" onPress={() => setReading(null)} />
            <ThemedText type="subtitle">{LEGAL_DOCS[reading].title}</ThemedText>
            <LegalDocument id={reading} />
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={[styles.body, styles.gate]}>
            <ThemedText type="subtitle">{updated ? 'Han cambiado las condiciones' : 'Antes de empezar'}</ThemedText>
            <View>
              <LinkButton title="Leer las normas de uso" onPress={() => setReading('normas')} />
              <LinkButton title="Leer la política de privacidad" onPress={() => setReading('privacidad')} />
            </View>
            {CHECKS.map((label, i) => (
              <Check key={label} label={label} checked={checks[i]} onPress={() => setChecks((c) => c.map((v, j) => (j === i ? !v : v)))} />
            ))}
            <Button title="Aceptar y continuar" disabled={!checks.every(Boolean)} loading={busy} onPress={() => void accept()} />
            {error ? (
              <ThemedText type="small" themeColor="danger">
                {error}
              </ThemedText>
            ) : null}
            <LinkButton centered title="Cerrar sesión" onPress={() => void signOut()} />
            {deleting ? (
              <HoldButton
                tone="danger"
                title="Borrar mi cuenta"
                hint="Mantén pulsado 5 s para borrar"
                warning="Tu cuenta se borrará en 30 días; hasta entonces puedes recuperarla"
                duration={HOLD_CRITICAL_MS}
                onConfirm={() => void onDelete().catch(() => setError('No se ha podido pedir el borrado.'))}
              />
            ) : (
              <LinkButton centered title="No acepto: borrar mi cuenta" onPress={() => setDeleting(true)} />
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.four, gap: Spacing.three, maxWidth: 560, width: '100%', alignSelf: 'center' },
  gate: { flexGrow: 1, justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  checkText: { flex: 1 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
