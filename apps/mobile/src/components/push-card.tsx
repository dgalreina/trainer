import { useState } from 'react';

import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/lib/auth';
import { disablePush, enablePush, usePush } from '@/lib/push';
import { useT } from '@/i18n';

/**
 * Activar los avisos de mensajes y solicitudes. En Amigos solo sale mientras falte algo; en Mi cuenta (`always`),
 * también cuando están puestos, para poder apagarlos.
 */
export function PushCard({ always }: { always?: boolean }) {
  const t = useT();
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
      setError(t.pushCard.couldnTDoIt);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">{t.pushCard.notifications}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {state === 'on'
          ? t.pushCard.onWeLlNotify
          : state === 'needs-install'
            ? t.pushCard.toReceiveThemAdd
            : state === 'denied'
              ? t.pushCard.theyReBlockedTurn
              : t.pushCard.turnThemOnTo}
      </ThemedText>
      <ErrorText message={error} />
      {state === 'off' ? <Button title={t.pushCard.turnOnNotifications} loading={busy} onPress={() => void run(enablePush)} /> : null}
      {state === 'on' ? <Button title={t.pushCard.turnOff} variant="secondary" loading={busy} onPress={() => void run(async () => disablePush(await accessToken()))} /> : null}
    </Card>
  );
}
