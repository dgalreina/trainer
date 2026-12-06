import type { MyPhoto } from '@trainer/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { PhotoCropper } from '@/components/photo-cropper';
import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { cropPhoto, openPhoto, photoSupported, pickFile, type PickedPhoto } from '@/lib/photo';

/**
 * Mi foto de perfil (Mi cuenta). Lo que subes lo revisa el administrador antes de que la vean tus amigos; mientras
 * tanto la ves tú con la etiqueta «en revisión» y ellos siguen viendo la anterior (o tu inicial).
 */
export function PhotoCard({ name }: { name: string }) {
  const theme = useTheme();
  const [photo, setPhoto] = useState<MyPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Recién subida: un aviso claro, para saber que ha llegado.
  const [done, setDone] = useState(false);
  // La foto elegida mientras se encuadra.
  const [framing, setFraming] = useState<PickedPhoto | null>(null);
  const [framingId, setFramingId] = useState(0);

  useEffect(() => {
    if (!photoSupported) return;
    let cancelled = false;
    api
      .get<MyPhoto>('/me/photo')
      .then((next) => !cancelled && setPhoto(next))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!photoSupported || !photo) return null;

  /** Elegir la foto: se abre para encuadrarla antes de subirla. */
  async function choose() {
    setError(null);
    try {
      const file = await pickFile();
      if (!file) return;
      setBusy(true);
      setFraming(await openPhoto(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido abrir la foto');
    } finally {
      setBusy(false);
    }
  }

  /** «Elegir otra foto» dentro del encuadre: si se elige, sustituye a la actual; si se cancela, se queda como estaba. */
  async function another() {
    setError(null);
    try {
      const file = await pickFile();
      if (!file) return;
      setBusy(true);
      setFraming(await openPhoto(file));
      // Otro encuadre desde cero: el componente se vuelve a crear con la foto nueva.
      setFramingId((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido abrir la foto');
      setFraming(null);
    } finally {
      setBusy(false);
    }
  }

  /** «Usar esta foto»: se recorta lo encuadrado y se sube. */
  async function upload(crop: { x: number; y: number; side: number }) {
    if (!framing) return;
    setBusy(true);
    setError(null);
    try {
      const image = await cropPhoto(framing, crop.x, crop.y, crop.side);
      setPhoto(await api.put<MyPhoto>('/me/photo', { image }));
      setDone(true);
      setFraming(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido subir la foto');
      setFraming(null);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      setPhoto(await api.delete<MyPhoto>('/me/photo'));
    } catch {
      setError('No se ha podido borrar. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  const shown = photo.pendingUrl ?? photo.approvedUrl;
  const has = Boolean(shown);
  return (
    <Card>
      <ThemedText type="smallBold">Foto de perfil</ThemedText>
      <View style={styles.row}>
        <View style={styles.photo}>
          <Avatar name={name} photoUrl={shown} size={PHOTO_SIZE} mine />
          {/* Mientras se revisa: la foto se ve «blanquecina» y con un rótulo delante. */}
          {photo.pendingUrl ? (
            <View pointerEvents="none" style={[styles.veil, { backgroundColor: 'rgba(255,255,255,0.7)' }]}>
              <ThemedText type="smallBold" style={styles.pending}>
                Pendiente de validación
              </ThemedText>
            </View>
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
          {photo.pendingUrl
            ? 'En revisión: la comprobamos antes de que la vean tus amigos.'
            : photo.rejected
              ? 'No hemos podido aprobar tu última foto. Prueba con otra.'
              : photo.approvedUrl
                ? 'Tus amigos ven esta foto. Nadie más.'
                : 'Añade una foto para que tus amigos te reconozcan. La revisamos antes de que la vean.'}
        </ThemedText>
      </View>
      <ErrorText message={error} />
      {done && photo.pendingUrl ? (
        <ThemedText type="small" style={{ color: theme.aiText }}>
          Foto subida. En cuanto la revisemos, la verán tus amigos.
        </ThemedText>
      ) : null}
      <Button title={has ? 'Cambiar foto' : 'Subir foto'} loading={busy} onPress={() => void choose()} />
      {has ? <Button title="Borrar foto" variant="secondary" disabled={busy} onPress={() => void remove()} /> : null}
      {framing ? <PhotoCropper key={framingId} photo={framing} busy={busy} onCancel={() => setFraming(null)} onAnother={() => void another()} onConfirm={(crop) => void upload(crop)} /> : null}
    </Card>
  );
}

const PHOTO_SIZE = 96;

const styles = StyleSheet.create({
  photo: { width: PHOTO_SIZE, height: PHOTO_SIZE },
  veil: { position: 'absolute', top: 0, left: 0, width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: PHOTO_SIZE / 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  pending: { fontSize: 12, lineHeight: 15, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
});
