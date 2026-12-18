import type { NearbyOverview } from '@trainer/shared';
import { useEffect, useState } from 'react';

import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { api } from '@/lib/api';
import { getPosition, locationSupported } from '@/lib/location';
import { useT } from '@/i18n';

/**
 * Activar o desactivar «Personas cerca» desde Mi cuenta (en Amigos se activa también). Desactivarlo borra la zona
 * aproximada guardada y deja de verte y de ver a nadie.
 */
export function LocationCard() {
  const t = useT();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!locationSupported) return;
    let cancelled = false;
    api
      .get<NearbyOverview>('/friends/nearby')
      .then((next) => !cancelled && setEnabled(next.enabled))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!locationSupported || enabled === null) return null;

  async function change(action: () => Promise<NearbyOverview>) {
    setBusy(true);
    setError(null);
    try {
      setEnabled((await action()).enabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.locationCard.couldnTDoIt);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <ThemedText type="smallBold">{t.locationCard.location}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {enabled
          ? t.locationCard.onYouSeeWho
          : t.locationCard.offNobodySeesYou}
      </ThemedText>
      <ErrorText message={error} />
      {enabled ? (
        <Button title={t.locationCard.turnOffLocation} variant="secondary" loading={busy} onPress={() => void change(() => api.delete<NearbyOverview>('/friends/nearby/location'))} />
      ) : (
        <Button
          title={t.locationCard.turnOnLocation}
          loading={busy}
          onPress={() => void change(async () => api.put<NearbyOverview>('/friends/nearby/location', await getPosition()))}
        />
      )}
    </Card>
  );
}
