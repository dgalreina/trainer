import { useState } from 'react';

import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/lib/auth';
import { disablePush, enablePush, usePush } from '@/lib/push';

/**
 * Activar los avisos de mensajes y solicitudes. En Amigos solo sale mientras falte algo; en Mi cuenta (`always`),
 * también cuando están puestos, para poder apagarlos.
 */
export function PushCard({ always }: { always?: boolean }) {
  const state = usePush();
  const { accessToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state === 'loading' || state === 'unsupported' || (!always && (state === 'on' || state === 'denied'))) return null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError('No se ha podido. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">Avisos</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {state === 'on'
          ? 'Activados: te avisamos cuando te escriban, te pidan amistad o te la acepten.'
          : state === 'needs-install'
            ? 'Para recibirlos, añade la app a tu pantalla de inicio (Compartir > Añadir a pantalla de inicio) y ábrela desde su icono.'
            : state === 'denied'
              ? 'Están bloqueados. Actívalos en los ajustes de notificaciones del móvil.'
              : 'Actívalos para enterarte cuando te escriban, te pidan amistad o te la acepten.'}
      </ThemedText>
      <ErrorText message={error} />
      {state === 'off' ? <Button title="Activar avisos" loading={busy} onPress={() => void run(enablePush)} /> : null}
      {state === 'on' ? <Button title="Desactivar" variant="secondary" loading={busy} onPress={() => void run(async () => disablePush(await accessToken()))} /> : null}
    </Card>
  );
}
