import type { MyPhoto } from '@trainer/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { PhotoCropper } from '@/components/photo-cropper';
import { Card } from '@/components/card';
import { Button, ErrorText } from '@/components/form';
import { UsernameForm } from '@/components/username-form';
import { useFriends } from '@/lib/friends';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { cropPhoto, openPhoto, photoSupported, pickFile, type PickedPhoto } from '@/lib/photo';

/**
 * Quién eres, en «Mi cuenta»: la foto (se cambia aquí mismo, tocándola o con el botón), el nombre de usuario (editable
 * aquí) y el email. La foto que subes la revisa el administrador antes de que la vean tus amigos: mientras tanto la ves tú
 * con la etiqueta «Pendiente de validación» y ellos siguen viendo la anterior (o tu inicial).
 */
export function IdentityCard({ email }: { email: string | null }) {
  const { overview } = useFriends();
  const name = overview?.username ?? null;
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
    if (!photoSupported || !name) return;
    let cancelled = false;
    api
      .get<MyPhoto>('/me/photo')
      .then((next) => !cancelled && setPhoto(next))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);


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

  const shown = photo ? (photo.pendingUrl ?? photo.approvedUrl) : null;
  const has = Boolean(shown);
  const canPhoto = photoSupported && Boolean(name);
  return (
    <Card>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cambiar la foto" disabled={!canPhoto || busy} onPress={() => void choose()} style={styles.photo}>
          <Avatar name={name ?? email ?? '?'} photoUrl={shown} size={PHOTO_SIZE} mine />
          {/* Mientras se revisa: la foto se ve «blanquecina» y con un rótulo delante. */}
          {photo?.pendingUrl ? (
            <View pointerEvents="none" style={[styles.veil, { backgroundColor: 'rgba(255,255,255,0.7)' }]}>
              <ThemedText type="smallBold" style={styles.pending}>
                Pendiente de validación
              </ThemedText>
            </View>
          ) : null}
        </Pressable>
        <View style={styles.text}>
          {name ? <ThemedText type="smallBold">@{name}</ThemedText> : <ThemedText type="small" themeColor="textSecondary">Aún sin nombre de usuario</ThemedText>}
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {email}
          </ThemedText>
          {canPhoto ? (
            <ThemedText type="small" themeColor="textSecondary">
              {photo?.pendingUrl
                ? 'En revisión: la comprobamos antes de que la vean tus amigos.'
                : photo?.rejected
                  ? 'No hemos podido aprobar tu última foto. Prueba con otra.'
                  : photo?.approvedUrl
                    ? 'Tus amigos ven esta foto.'
                    : 'Toca el círculo para poner una foto.'}
            </ThemedText>
          ) : null}
        </View>
      </View>
      <ErrorText message={error} />
      {done && photo?.pendingUrl ? (
        <ThemedText type="small" style={{ color: theme.aiText }}>
          Foto subida. En cuanto la revisemos, la verán tus amigos.
        </ThemedText>
      ) : null}
      {canPhoto ? (
        <View style={styles.actions}>
          <View style={styles.action}>
            <Button title={has ? 'Cambiar foto' : 'Subir foto'} variant="secondary" loading={busy} onPress={() => void choose()} />
          </View>
          {has ? (
            <View style={styles.action}>
              <Button title="Borrar foto" variant="secondary" disabled={busy} onPress={() => void remove()} />
            </View>
          ) : null}
        </View>
      ) : null}
      {/* El nombre de usuario: se cambia aquí (la primera vez, se elige). */}
      <UsernameForm label={name ? 'Nombre de usuario' : 'Elige tu nombre de usuario'} button={name ? 'Cambiar nombre' : 'Guardar mi nombre'} />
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
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1 },
});
