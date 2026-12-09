import {
  STUDY_FRAME_RATIO,
  STUDY_MAX_SIDE,
  STUDY_MIN_AGE,
  STUDY_POSES,
  type StudyCrop,
  type StudyOverview,
  type StudyPhoto,
  type StudyPose,
  type UploadStudyPhoto,
} from '@trainer/shared';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { DateField } from '@/components/date-field';
import { DateTap } from '@/components/date-tap';
import { Button } from '@/components/form';
import { HOLD_CRITICAL_MS, HOLD_LIGHT_MS, HoldButton } from '@/components/hold-button';
import { Sheet } from '@/components/sheet';
import { StudyCompare } from '@/components/study-compare';
import { FramedPhoto, FrameEditor } from '@/components/study-frame';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api } from '@/lib/api';
import { formatDay, isValidISODate, todayISO } from '@/lib/dates';
import { useMe } from '@/lib/me';
import { chatPhoto, photoSupported, pickFile, type ChatPhoto } from '@/lib/photo';

const POSES: Record<StudyPose, { label: string; hint: string; example: number; exampleWoman: number }> = {
  espalda_manos: {
    label: 'Espalda · manos delante',
    hint: 'De espaldas, con las manos en la cintura por delante, abriendo bien los dorsales.',
    example: require('@/assets/study/espalda_manos.webp'), exampleWoman: require('@/assets/study/espalda_manos_mujer.webp'),
  },
  espalda_jarra: {
    label: 'Espalda · puños en la cintura',
    hint: 'De espaldas, con los puños en la cintura y los codos abiertos, abriendo bien los dorsales.',
    example: require('@/assets/study/espalda_jarra.webp'), exampleWoman: require('@/assets/study/espalda_jarra_mujer.webp'),
  },
  frente: { label: 'Frente', hint: 'De frente, sacando los dos bíceps.', example: require('@/assets/study/frente.webp'), exampleWoman: require('@/assets/study/frente_mujer.webp') },
  izquierdo: {
    label: 'Lado izquierdo',
    hint: 'Con tu lado izquierdo hacia la cámara y el brazo abajo.',
    example: require('@/assets/study/izquierdo.webp'), exampleWoman: require('@/assets/study/izquierdo_mujer.webp'),
  },
  derecho: {
    label: 'Lado derecho',
    hint: 'Con tu lado derecho hacia la cámara y el brazo abajo.',
    example: require('@/assets/study/derecho.webp'), exampleWoman: require('@/assets/study/derecho_mujer.webp'),
  },
};

const THUMB_WIDTH = 88;
const THUMB_HEIGHT = THUMB_WIDTH / STUDY_FRAME_RATIO;

/** Ancho de la vista previa al guardar (px). */
const PREVIEW_WIDTH = 144;

const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'No se ha podido. Inténtalo otra vez.');

const caption = (photo: StudyPhoto) =>
  photo.weightKg === null ? formatDay(photo.day) : `${formatDay(photo.day)} · ${photo.weightKg.toLocaleString('es-ES')} kg`;

/**
 * «Estudio»: las fotos del cuerpo, una tira por postura, de la más antigua a la más reciente. Solo las ve su dueño y
 * antes de la primera hay que aceptar que se guarden.
 */
export function StudySection() {
  const theme = useTheme();
  // Los dibujos de ejemplo son de mujer si así lo dice su ficha; si no, de hombre.
  const woman = useMe().profile.sex === 'mujer';
  const noNudes = woman
    ? 'Nada de desnudos: como mínimo, top y braguita o bikini.'
    : 'Nada de desnudos: como mínimo, calzoncillo o bañador corto.';
  const shapeOf = (pose: StudyPose) => (woman ? `${pose}_mujer` : pose);
  const [data, setData] = useState<StudyOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<StudyPose | null>(STUDY_POSES[0]);
  const [draft, setDraft] = useState<{ pose: StudyPose; photo: ChatPhoto; day: string; crop: StudyCrop | null; framing: boolean } | null>(null);
  /** La foto ya guardada que se está volviendo a encuadrar. */
  const [reframing, setReframing] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ pose: StudyPose; id: string } | null>(null);

  const [comparing, setComparing] = useState<StudyPose | null>(null);

  const load = useCallback(() => {
    setError(null);
    api
      .get<StudyOverview>('/me/study')
      .then(setData)
      .catch((e) => setError(messageOf(e)));
  }, []);
  useEffect(load, [load]);
  // Los enlaces de las fotos caducan: al volver a la app se piden de nuevo.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  /** Una petición que devuelve cómo queda todo. */
  async function run(request: Promise<StudyOverview>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      setData(await request);
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function choose(pose: StudyPose) {
    const file = await pickFile();
    if (!file) return;
    setError(null);
    try {
      // Algo más grande que en un chat: al encuadrar se amplía una parte.
      setDraft({ pose, photo: await chatPhoto(file, { maxSide: STUDY_MAX_SIDE }), day: todayISO(), crop: null, framing: true });
    } catch {
      setError('No se ha podido abrir la foto.');
    }
  }

  async function save() {
    if (!draft) return;
    const body: UploadStudyPhoto = { pose: draft.pose, day: draft.day, image: draft.photo.image, crop: draft.crop ?? undefined };
    if (await run(api.post<StudyOverview>('/me/study/photos', body))) setDraft(null);
  }

  if (!data) {
    return error ? (
      <Card>
        <ThemedText>{error}</ThemedText>
        <Button title="Reintentar" onPress={load} />
      </Card>
    ) : (
      <ActivityIndicator color={theme.primary} />
    );
  }

  const blocked =
    data.eligibility === 'no_birthdate'
      ? 'Para usar el estudio, pon antes tu fecha de nacimiento en Yo > Ficha técnica.'
      : data.eligibility === 'underage'
        ? `El estudio es solo para mayores de ${STUDY_MIN_AGE} años.`
        : null;

  // Sin consentimiento se ofrece aceptarlo siempre, aunque hayan quedado fotos de un borrado a medias.
  const consentCard = !data.consented ? (
      <Card>
        <ThemedText type="smallBold">Tus fotos, solo para ti</ThemedText>
        <ThemedText type="small">
          Aquí puedes guardar fotos de tu cuerpo para ver cómo cambia con el tiempo.
        </ThemedText>
        <ThemedText type="small">
          • Se guardan cifradas en un almacenamiento privado, en la Unión Europea.{'\n'}• Solo las ves tú: ni tus amigos ni
          el administrador.{'\n'}• Puedes borrarlas cuando quieras, una a una o todas.{'\n'}• Si tu plan incluye el
          entrenador de IA, podrás pedirle que compare dos de tus fotos. Solo entonces, y solo cuando tú se lo pidas,
          esas dos fotos se envían a Anthropic, el proveedor de la IA, para generar el análisis. El texto que sale se
          guarda solo para ti y se borra con tus fotos. Si no tienes IA o no lo pides, nadie las mira.
        </ThemedText>
        {data.photos.length > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            Hemos actualizado este texto. Tus fotos siguen aquí; para seguir subiendo, acéptalo de nuevo.
          </ThemedText>
        ) : null}
        <ThemedText type="smallBold">{noNudes}</ThemedText>
        {blocked ? (
          <ThemedText type="small" themeColor="textSecondary">
            {blocked}
          </ThemedText>
        ) : (
          <HoldButton
            title="Acepto que se guarden mis fotos"
            caption="Mantén pulsado"
            hint="Mantén pulsado para aceptar"
            duration={HOLD_LIGHT_MS}
            loading={busy}
            onConfirm={() => void run(api.post('/me/study/consent', {}))}
          />
        )}
        {error ? <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText> : null}
      </Card>
  ) : null;
  if (consentCard && data.photos.length === 0) return consentCard;

  const canAdd = !blocked && data.consented && photoSupported;
  const viewed = viewing ? data.photos.filter((p) => p.pose === viewing.pose) : [];
  const reframed = data.photos.find((p) => p.id === reframing);

  return (
    <View style={styles.section}>
      <Tips />
      {consentCard ?? (blocked ? <ThemedText type="small">{blocked}</ThemedText> : null)}
      {error && !draft ? <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText> : null}

      {STUDY_POSES.map((pose) => {
        const photos = data.photos.filter((p) => p.pose === pose);
        const expanded = open === pose;
        return (
          <Card key={pose}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setOpen(expanded ? null : pose)}
              style={styles.header}>
              <ThemedText type="smallBold">{POSES[pose].label}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {photos.length === 1 ? '1 foto' : `${photos.length} fotos`} {expanded ? '▴' : '▾'}
              </ThemedText>
            </Pressable>
            {expanded ? (
              <>
                <View style={styles.example}>
                  <Image source={woman ? POSES[pose].exampleWoman : POSES[pose].example} resizeMode="contain" style={styles.exampleImage} />
                  <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                    {POSES[pose].hint}
                  </ThemedText>
                </View>
                <Strip count={photos.length}>
                  {photos.map((photo) => (
                    <Pressable
                      key={photo.id}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`Ver la foto del ${caption(photo)}`}
                      onPress={() => setViewing({ pose, id: photo.id })}
                      style={styles.item}>
                      <View style={[styles.thumbClip, { backgroundColor: theme.background }]}>
                        <FramedPhoto photo={photo} crop={photo.crop} width={THUMB_WIDTH} />
                      </View>
                      {/* Tocar la fecha abre el calendario del móvil y, al aceptar, la foto se recoloca por fecha. */}
                      <DateTap
                        value={photo.day}
                        label="Cambiar la fecha de la foto"
                        onPick={(day) => void run(api.patch<StudyOverview>(`/me/study/photos/${photo.id}`, { day }))}>
                        <ThemedText type="small">{formatDay(photo.day)}</ThemedText>
                      </DateTap>
                      {photo.weightKg !== null ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          {photo.weightKg.toLocaleString('es-ES')} kg
                        </ThemedText>
                      ) : null}
                    </Pressable>
                  ))}
                  {canAdd ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Añadir una foto de ${POSES[pose].label.toLowerCase()}`}
                      onPress={() => void choose(pose)}
                      style={[styles.thumb, styles.add, { borderColor: theme.primary }]}>
                      <ThemedText type="subtitle" style={{ color: theme.primaryText }}>
                        +
                      </ThemedText>
                    </Pressable>
                  ) : null}
                </Strip>
                {photos.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setComparing(pose)}
                    style={({ pressed }) => [styles.compare, { backgroundColor: theme.amber }, pressed && styles.pressed]}>
                    <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                      Comparación
                    </ThemedText>
                  </Pressable>
                ) : null}
              </>
            ) : null}
          </Card>
        );
      })}

      {comparing ? (
        <StudyCompare
          pose={comparing}
          title={POSES[comparing].label}
          photos={data.photos.filter((p) => p.pose === comparing)}
          consented={data.consented}
          onChangeDay={(id, day) => run(api.patch<StudyOverview>(`/me/study/photos/${id}`, { day }))}
          onClose={() => setComparing(null)}
        />
      ) : null}

      <HoldButton
        tone="danger"
        title="Borrar todas mis fotos"
        caption="Mantén pulsado"
        hint="Mantén pulsado para borrarlas"
        // Se borran de verdad y no hay vuelta atrás: la barra va muy lenta y avisa mientras tanto.
        warning="Se borrarán todas tus fotos y no se puede deshacer."
        duration={HOLD_CRITICAL_MS}
        loading={busy && !draft && !viewing}
        onConfirm={() => void run(api.delete<StudyOverview>('/me/study'))}
      />

      {/* Mientras se sube no se puede cerrar: la foto se guardaría igual. */}
      {/* Primero se encuadra y después se pone la fecha. */}
      {draft?.framing ? (
        <FrameEditor
          photo={draft.photo}
          shape={shapeOf(draft.pose)}
          crop={draft.crop}
          // La primera vez, cancelar descarta la foto; al reajustar, vuelve a la fecha.
          onCancel={() => setDraft(draft.crop ? { ...draft, framing: false } : null)}
          onConfirm={(crop) => setDraft({ ...draft, crop, framing: false })}
        />
      ) : null}

      <Sheet visible={draft !== null && !draft.framing} onClose={() => (busy ? undefined : setDraft(null))}>
        {draft ? (
          <>
            <ThemedText type="smallBold">Foto de {POSES[draft.pose].label.toLowerCase()}</ThemedText>
            <View style={styles.preview}>
              <FramedPhoto photo={draft.photo} crop={draft.crop} width={PREVIEW_WIDTH} />
            </View>
            <Button title="Cambiar encuadre" variant="secondary" disabled={busy} onPress={() => setDraft({ ...draft, framing: true })} />
            <DateField label="Fecha de la foto" value={draft.day} onChange={(day) => setDraft({ ...draft, day })} />
            {error ? <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText> : null}
            <Button title="Guardar" loading={busy} disabled={!isValidISODate(draft.day) || draft.day > todayISO()} onPress={() => void save()} />
            <Button title="Cancelar" variant="secondary" disabled={busy} onPress={() => setDraft(null)} />
          </>
        ) : null}
      </Sheet>

      {viewing && viewed.length > 0 ? (
        <Viewer
          photos={viewed}
          startId={viewing.id}
          busy={busy}
          error={error}
          onClose={() => {
            setViewing(null);
            setError(null);
          }}
          onDelete={async (id) => {
            if (await run(api.delete<StudyOverview>(`/me/study/photos/${id}`))) setViewing(null);
          }}
          onFrame={setReframing}
        />
      ) : null}

      {reframed ? (
        <FrameEditor
          photo={reframed}
          shape={shapeOf(reframed.pose)}
          crop={reframed.crop}
          busy={busy}
          error={error}
          onCancel={() => {
            setReframing(null);
            setError(null);
          }}
          onConfirm={async (crop) => {
            if (await run(api.patch<StudyOverview>(`/me/study/photos/${reframed.id}`, { crop }))) setReframing(null);
          }}
        />
      ) : null}
    </View>
  );
}

/** Los consejos para hacer las fotos, plegados en una línea: se leen al tocarla. */
function Tips() {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.tips}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        hitSlop={8}
        style={styles.tipsRow}>
        <View style={[styles.info, { borderColor: theme.primaryText }]}>
          <ThemedText type="smallBold" style={[styles.infoLetter, { color: theme.primaryText }]}>
            i
          </ThemedText>
        </View>
        <ThemedText type="smallBold" themeColor="textSecondary">
          Consejos para las fotos {expanded ? '▴' : '▾'}
        </ThemedText>
      </Pressable>
      {expanded ? (
        <ThemedText type="small" themeColor="textSecondary">
          Procura que tus fotos se parezcan entre sí: una iluminación igual o parecida y más o menos el mismo encuadre.
          Ayuda hacerlas en el mismo sitio y con el mismo tipo de ropa.
        </ThemedText>
      ) : null}
    </View>
  );
}

/**
 * La tira de miniaturas, que se desplaza de lado y empieza por la más reciente. Se queda el gesto horizontal: si no,
 * al arrastrarla cambiaría de pestaña (ver `tabs-pager.tsx`).
 */
function Strip({ count, children }: { count: number; children: React.ReactNode }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const shown = useRef(-1);
  return (
    <View onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
        onContentSizeChange={() => {
          // Solo al abrir o al cambiar el número de fotos: no mientras se está mirando hacia atrás.
          if (shown.current === count) return;
          shown.current = count;
          ref.current?.scrollToEnd({ animated: false });
        }}>
        {children}
      </ScrollView>
    </View>
  );
}

/** Las fotos de una postura a pantalla completa; se pasa de una a otra con el dedo. */
function Viewer({
  photos,
  startId,
  busy,
  error,
  onClose,
  onDelete,
  onFrame,
}: {
  photos: StudyPhoto[];
  startId: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onDelete: (id: string) => void;
  onFrame: (id: string) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const start = Math.max(0, photos.findIndex((p) => p.id === startId));
  const [index, setIndex] = useState(start);
  const placed = useRef(false);
  const current = photos[Math.min(index, photos.length - 1)];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onContentSizeChange={() => {
            if (placed.current) return;
            placed.current = true;
            ref.current?.scrollTo({ x: start * width, animated: false });
          }}
          onScroll={(e) => {
            if (placed.current) setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
          }}>
          {photos.map((photo) => (
            <View key={photo.id} style={{ width, height }}>
              <Image source={{ uri: photo.url }} resizeMode="contain" style={styles.full} />
            </View>
          ))}
        </ScrollView>
        <View style={[styles.topBar, { top: insets.top + Spacing.two }]}>
          <ThemedText type="smallBold" style={styles.onDark}>
            {caption(current)} · {Math.min(index, photos.length - 1) + 1} de {photos.length}
          </ThemedText>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={styles.close} hitSlop={8}>
            <ThemedText style={[styles.onDark, styles.closeIcon]}>✕</ThemedText>
          </Pressable>
        </View>
        <View style={[styles.bottomBar, { bottom: insets.bottom + Spacing.three }]}>
          {error ? (
            <ThemedText type="small" style={[styles.onDark, styles.viewerError]}>
              {error}
            </ThemedText>
          ) : null}
          <Button title="Encuadrar" variant="secondary" disabled={busy} onPress={() => onFrame(current.id)} />
          {/* Con `key`: al pasar de foto, una pulsación a medias no borra la siguiente. */}
          <HoldButton key={current.id} tone="danger" title="Borrar foto" caption="Mantén pulsado" hint="Mantén pulsado para borrarla" loading={busy} onConfirm={() => onDelete(current.id)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.three },
  compare: { minHeight: 48, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  tips: { gap: Spacing.two, paddingHorizontal: Spacing.two },
  tipsRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  info: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  infoLetter: { fontSize: 12, lineHeight: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  example: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  exampleImage: { width: 72, height: 108 },
  hint: { flex: 1 },
  strip: { gap: Spacing.two, alignItems: 'flex-start' },
  item: { alignItems: 'center', width: THUMB_WIDTH },
  thumb: { width: THUMB_WIDTH, height: THUMB_HEIGHT, borderRadius: Radius.control },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  preview: { alignSelf: 'center' },
  thumbClip: { width: THUMB_WIDTH, height: THUMB_HEIGHT, borderRadius: Radius.control, overflow: 'hidden' },
  viewer: { flex: 1, backgroundColor: '#000000' },
  full: { width: '100%', height: '100%' },
  topBar: { position: 'absolute', left: Spacing.three, right: Spacing.three, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  onDark: { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 4 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeIcon: { fontSize: 28, lineHeight: 32 },
  bottomBar: { position: 'absolute', left: Spacing.four, right: Spacing.four, gap: Spacing.two },
  viewerError: { textAlign: 'center' },
});
