'use no memo';

import {
  legacyTechnique,
  REST_SECONDS_OPTIONS,
  TECHNIQUES,
  type Exercise,
  type Routine,
  type Technique,
  type UpdateRoutine,
} from '@trainer/shared';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { COACH_EDGE, COACH_ICON } from '@/components/coach/coach-layout';
import { ExercisePicker } from '@/components/exercise-picker';
import { Chip, NumberInput } from '@/components/form';
import { useScrollControl } from '@/components/scroll-control';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SupersetMark } from '@/components/superset-mark';
import { useExercises } from '@/lib/exercises';
import { chainLabels, chainPosition } from '@/lib/superset';
import { tr, useT } from '@/i18n';

// El editor trabaja con texto en los campos numéricos y lo convierte al guardar.
interface EditorSet {
  reps: string;
  weightKg: string;
}
interface EditorSlot {
  key: string;
  /** Nulo: hueco libre donde escribir el siguiente ejercicio (nunca se guarda). */
  exerciseId: string | null;
  sets: EditorSet[];
  /** Técnica especial; sin ella, serie normal. */
  technique?: Technique;
  /** Descanso propio del ejercicio; sin él, el de la rutina. */
  restSeconds?: number;
  notes?: string;
}

const DEFAULT_SETS = 4;
const SAVE_DELAY_MS = 700;
/** Cuánto tiempo se puede deshacer el quitar un ejercicio. */
const UNDO_MS = 8000;

/** Un ejercicio recién quitado: con su sitio y si dejó suelta la superserie del anterior. */
interface RemovedSlot {
  id: string;
  slot: EditorSlot;
  at: number;
  unlinked: boolean;
}

let keyCounter = 0;
const newKey = () => `slot-${keyCounter++}`;

const emptySlot = (): EditorSlot => ({
  key: newKey(),
  exerciseId: null,
  sets: Array.from({ length: DEFAULT_SETS }, () => ({ reps: '', weightKg: '' })),
});

const toText = (n?: number) => (n === undefined ? '' : String(n));

function toNumber(text: string): number | undefined {
  const value = Number.parseFloat(text.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

/**
 * Una rutina vacía enseña un hueco libre donde escribir el primer ejercicio. En cuanto hay alguno, el hueco desaparece y
 * abajo sale un «+» para añadir el siguiente (así la lista no acaba siempre con una tarjeta vacía).
 */
function withTrailingEmpty(slots: EditorSlot[]): EditorSlot[] {
  return slots.length === 0 ? [emptySlot()] : slots;
}

function fromRoutine(routine: Routine): EditorSlot[] {
  return withTrailingEmpty(
    routine.slots.map((slot) => ({
      key: newKey(),
      exerciseId: slot.exerciseId,
      sets: slot.sets.map((s) => ({ reps: toText(s.reps), weightKg: toText(s.weightKg) })),
      technique: slot.technique ?? legacyTechnique(slot as { linkedToNext?: boolean; restPause?: boolean }),
      restSeconds: slot.restSeconds,
      notes: slot.notes,
    })),
  );
}

function toPayload(name: string, restSeconds: number, slots: EditorSlot[]): UpdateRoutine {
  const filled = slots.filter((s) => s.exerciseId !== null);
  return {
    name: name.trim(),
    restSeconds,
    slots: filled.map((slot, index) => ({
      exerciseId: slot.exerciseId as string,
      sets: slot.sets.map((s) => {
        const reps = toNumber(s.reps);
        return { reps: reps === undefined ? undefined : Math.round(reps), weightKg: toNumber(s.weightKg) };
      }),
      // El último no puede ir encadenado con «el siguiente».
      technique: slot.technique === 'ss' && index === filled.length - 1 ? undefined : slot.technique,
      restSeconds: slot.restSeconds,
      notes: slot.notes?.trim() || undefined,
    })),
  };
}

/**
 * Formulario de una rutina, todo en la misma página: nombre, ejercicios con sus series y
 * descanso. Se guarda solo, sin botón.
 */
export function RoutineForm({
  routine,
  onSave,
  onUndoBar,
}: {
  routine: Routine;
  onSave: (changes: UpdateRoutine) => Promise<void>;
  /** La barra de «Deshacer» la dibuja la pantalla en su pie fijo (siempre a la vista, aunque la página esté scrolleada). */
  onUndoBar: (bar: ReactNode) => void;
}) {
  const t = useT();
  const theme = useTheme();
  const { byId } = useExercises();

  // El nombre de la rutina va siempre en mayúsculas (también el que ya tuviera guardado).
  const [name, setNameRaw] = useState(routine.name.toLocaleUpperCase('es'));
  const setName = (text: string) => setNameRaw(text.toLocaleUpperCase('es'));
  const [restSeconds, setRestSeconds] = useState<number>(routine.restSeconds);
  const [slots, setSlots] = useState<EditorSlot[]>(() => fromRoutine(routine));

  // Lo último que se envió (o llegó del servidor): solo se guarda cuando algo cambia de verdad.
  const saved = useRef(JSON.stringify(toPayload(routine.name, routine.restSeconds, fromRoutine(routine))));
  useEffect(() => {
    const payload = toPayload(name, restSeconds, slots);
    const serialized = JSON.stringify(payload);
    if (serialized === saved.current) return;
    const timer = setTimeout(() => {
      saved.current = serialized;
      onSave(payload).catch(() => {
        // Se reintenta con el siguiente cambio.
        saved.current = '';
      });
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [name, restSeconds, slots, onSave]);

  // Qué hueco acaba de crear el «+»: ese abre directamente el selector de ejercicios.
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const addSlot = () =>
    setSlots((prev) => {
      const slot = emptySlot();
      setFocusKey(slot.key);
      return [...prev, slot];
    });

  const updateSlot = (key: string, change: (slot: EditorSlot) => EditorSlot) =>
    setSlots((prev) => withTrailingEmpty(prev.map((s) => (s.key === key ? change(s) : s))));

  // Ejercicios quitados hace poco: durante unos segundos se pueden recuperar con «Deshacer».
  const [removed, setRemoved] = useState<RemovedSlot[]>([]);
  const undoTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(
    () => () => {
      undoTimers.current.forEach((timer) => clearTimeout(timer));
    },
    [],
  );
  const forgetRemoved = (id: string) => {
    clearTimeout(undoTimers.current.get(id));
    undoTimers.current.delete(id);
    setRemoved((prev) => prev.filter((r) => r.id !== id));
  };

  const removeSlot = (key: string) => {
    const prev = slotsRef.current;
    const at = prev.findIndex((s) => s.key === key);
    if (at < 0) return;
    const gone = prev[at];
    const next = prev.filter((s) => s.key !== key);
    // Si el anterior iba encadenado con el que se borra, se queda suelto.
    const unlinked = at > 0 && prev[at - 1].technique === 'ss' && Boolean(next[at - 1]);
    if (unlinked) next[at - 1] = { ...next[at - 1], technique: undefined };
    setSlots(withTrailingEmpty(next));
    // Un hueco libre (sin ejercicio) no tiene nada que recuperar.
    if (gone.exerciseId === null) return;
    const id = newKey();
    setRemoved((list) => [...list.slice(-4), { id, slot: gone, at, unlinked }]);
    undoTimers.current.set(id, setTimeout(() => forgetRemoved(id), UNDO_MS));
  };

  /** Devuelve el ejercicio quitado a su sitio (o al final, si la lista ya es más corta), con su cadena de superserie. */
  const restoreSlot = (item: RemovedSlot) => {
    forgetRemoved(item.id);
    setSlots((prev) => {
      // Si la rutina se quedó vacía solo hay un hueco libre: se sustituye. Si no, se respetan los huecos que haya.
      const next = prev.length === 1 && prev[0].exerciseId === null ? [] : [...prev];
      const at = Math.min(item.at, next.length);
      if (item.unlinked && next[at - 1]) next[at - 1] = { ...next[at - 1], technique: 'ss' };
      next.splice(at, 0, { ...item.slot, key: newKey() });
      return withTrailingEmpty(next);
    });
  };

  // Lo quitado hace unos segundos, con «Deshacer»: la pantalla lo pinta en su pie fijo, siempre a la vista.
  useEffect(() => {
    onUndoBar(
      removed.length === 0 ? null : (
        <>
          {removed.map((item) => {
            const name = byId.get(item.slot.exerciseId as string)?.name ?? t.routineForm.deletedExercise;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${t.routineForm.undo}: ${name}`}
                onPress={() => restoreSlot(item)}
                style={[styles.undoRow, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
                <ThemedText type="small" numberOfLines={1} style={[styles.undoText, { color: theme.text }]}>
                  {t.routineForm.removedExercise(name)}
                </ThemedText>
                <ThemedText type="smallBold" style={{ color: theme.primaryText }}>
                  {t.routineForm.undo.toLocaleUpperCase()}
                </ThemedText>
              </Pressable>
            );
          })}
        </>
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [removed, byId, t, theme]);
  // Al salir de la pantalla no se deja la barra colgada.
  useEffect(() => () => onUndoBar(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Arrastre para reordenar ──────────────────────────────────────────────────────────────────────────
  // Cómo funciona (lo básico de un arrastre bien hecho):
  //  · La tarjeta agarrada sigue al dedo exactamente, también cuando la página se desplaza sola.
  //  · Las demás se apartan con una animación corta en cuanto la tarjeta cruza la mitad de la vecina, y dejan
  //    el hueco justo (alto de la tarjeta + el espacio entre tarjetas), sea cual sea su tamaño.
  //  · Con el dedo cerca del borde de arriba o de abajo, la página se desplaza sola, más rápido cuanto más cerca.
  //  · Al soltar, la tarjeta se asienta en su hueco con una animación y entonces se reordena la lista.
  // Nada de esto pasa por el estado de React mientras se arrastra: son valores animados y refs.
  const scroll = useScrollControl();
  // Solo se guardan las alturas: onLayout avisa cuando cambia el tamaño de una tarjeta, pero no cuando solo
  // cambia su posición (por ejemplo, al crecer la de arriba), así que las posiciones se calculan sumando alturas.
  const heights = useRef(new Map<string, number>());
  const offsets = useRef(new Map<string, Animated.Value>());
  const offsetOf = (key: string) => {
    let value = offsets.current.get(key);
    if (!value) {
      value = new Animated.Value(0);
      offsets.current.set(key, value);
    }
    return value;
  };
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const dragRef = useRef<{
    key: string;
    from: number;
    target: number;
    gestureDy: number;
    fingerY: number | null;
    scrollY0: number;
    viewport: { top: number; bottom: number } | null;
    frame: number | null;
    dropping: boolean;
  } | null>(null);

  // Tras reordenar (o editar) cada tarjeta ya está en su sitio natural: se borran los desplazamientos.
  useLayoutEffect(() => {
    if (dragRef.current) return;
    offsets.current.forEach((value) => value.setValue(0));
  }, [slots]);
  useEffect(
    () => () => {
      const st = dragRef.current;
      if (st?.frame != null) cancelAnimationFrame(st.frame);
    },
    [],
  );

  /** Posición y alto de cada tarjeta en el orden actual, con el espacio fijo que las separa. */
  const boxes = () => {
    const out = new Map<string, { y: number; h: number }>();
    let y = 0;
    for (const slot of slotsRef.current) {
      const h = heights.current.get(slot.key) ?? 0;
      out.set(slot.key, { y, h });
      y += h + Spacing.three;
    }
    return out;
  };

  /** Posición a la que iría la tarjeta si se soltara ahora: solo entre los ejercicios rellenos. */
  const targetFor = (from: number, dyTotal: number): number => {
    const list = slotsRef.current;
    const all = boxes();
    const box = all.get(list[from].key);
    if (!box) return from;
    const top = box.y + dyTotal;
    const bottom = top + box.h;
    const lastFilled = list.reduce((last, s, i) => (s.exerciseId !== null ? i : last), 0);
    let target = from;
    // Hacia arriba: cuando el borde de arriba de la tarjeta pasa de la mitad de la vecina, se coloca delante.
    for (let i = from - 1; i >= 0; i--) {
      const other = all.get(list[i].key);
      if (other && top < other.y + other.h / 2) target = i;
      else break;
    }
    // Hacia abajo: lo mismo con el borde de abajo.
    if (target === from) {
      for (let i = from + 1; i <= lastFilled; i++) {
        const other = all.get(list[i].key);
        if (other && bottom > other.y + other.h / 2) target = i;
        else break;
      }
    }
    return target;
  };

  /** Aparta (con animación) las tarjetas que quedan entre el origen y el destino. */
  const makeRoom = (from: number, target: number) => {
    const list = slotsRef.current;
    const box = boxes().get(list[from].key);
    if (!box) return;
    const room = box.h + Spacing.three;
    list.forEach((slot, i) => {
      if (i === from) return;
      let shift = 0;
      if (from < target && i > from && i <= target) shift = -room;
      else if (from > target && i >= target && i < from) shift = room;
      Animated.timing(offsetOf(slot.key), { toValue: shift, duration: 140, useNativeDriver: false }).start();
    });
  };

  /** Coloca la tarjeta bajo el dedo y recalcula el destino. Se llama al mover el dedo y en cada fotograma. */
  const followFinger = () => {
    const st = dragRef.current;
    if (!st || st.dropping) return;
    const dyTotal = st.gestureDy + ((scroll?.getMetrics().y ?? 0) - st.scrollY0);
    offsetOf(st.key).setValue(dyTotal);
    const target = targetFor(st.from, dyTotal);
    if (target !== st.target) {
      st.target = target;
      makeRoom(st.from, target);
    }
  };

  /** Desplaza la página si el dedo está cerca del borde de arriba o de abajo del área visible. */
  const autoScroll = () => {
    const st = dragRef.current;
    if (!st || !scroll || !st.viewport || st.fingerY === null) return;
    const zone = 110;
    let speed = 0;
    if (st.fingerY < st.viewport.top + zone) speed = -(1 - Math.max(0, st.fingerY - st.viewport.top) / zone);
    else if (st.fingerY > st.viewport.bottom - zone) speed = 1 - Math.max(0, st.viewport.bottom - st.fingerY) / zone;
    if (speed === 0) return;
    const m = scroll.getMetrics();
    const next = Math.min(Math.max(m.y + speed * 18, 0), Math.max(0, m.content - m.view));
    if (next !== m.y) scroll.scrollTo(next);
  };

  const startDrag = (key: string, fingerY: number) => {
    if (dragRef.current) return;
    const from = slotsRef.current.findIndex((s) => s.key === key);
    if (from < 0) return;
    const st = {
      key,
      from,
      target: from,
      gestureDy: 0,
      fingerY,
      scrollY0: scroll?.getMetrics().y ?? 0,
      viewport: null as { top: number; bottom: number } | null,
      frame: null as number | null,
      dropping: false,
    };
    dragRef.current = st;
    setDraggingKey(key);
    scroll?.measureViewport().then((viewport) => {
      st.viewport = viewport;
    });
    const tick = () => {
      if (dragRef.current !== st || st.dropping) return;
      autoScroll();
      followFinger();
      st.frame = requestAnimationFrame(tick);
    };
    st.frame = requestAnimationFrame(tick);
  };

  const moveDrag = (dy: number, fingerY: number) => {
    const st = dragRef.current;
    if (!st) return;
    st.gestureDy = dy;
    st.fingerY = fingerY;
    followFinger();
  };

  const endDrag = (dy: number) => {
    const st = dragRef.current;
    if (!st || st.dropping) return;
    st.gestureDy = dy;
    followFinger();
    st.dropping = true;
    if (st.frame != null) cancelAnimationFrame(st.frame);

    // Asiento: la tarjeta va a su hueco (arriba del hueco si sube; abajo del hueco si baja).
    const list = slotsRef.current;
    const all = boxes();
    const box = all.get(st.key);
    const dest = all.get(list[st.target]?.key ?? '');
    let settle = 0;
    if (box && dest) settle = st.target < st.from ? dest.y - box.y : dest.y + dest.h - box.h - box.y;
    const { key, from, target } = st;
    Animated.timing(offsetOf(key), { toValue: settle, duration: 140, useNativeDriver: false }).start(() => {
      dragRef.current = null;
      setDraggingKey(null);
      if (from === target) {
        offsets.current.forEach((value) => value.setValue(0));
        return;
      }
      setSlots((prev) => {
        const at = prev.findIndex((s) => s.key === key);
        if (at < 0) return prev;
        const next = [...prev];
        const [moved] = next.splice(at, 1);
        next.splice(target, 0, moved);
        // Las superseries dependen de quién queda a continuación: se sueltan las que tocan el movimiento.
        const touched = new Set([key, prev[at - 1]?.key, next[target - 1]?.key]);
        return next.map((s) => (touched.has(s.key) && s.technique === 'ss' ? { ...s, technique: undefined } : s));
      });
    });
  };

  // «SS»: encadena con el siguiente y deja un hueco justo detrás para continuar la cadena.
  const toggleSuperset = (key: string) =>
    setSlots((prev) => {
      const at = prev.findIndex((s) => s.key === key);
      if (at < 0) return prev;
      const next = [...prev];
      if (next[at].technique === 'ss') {
        next[at] = { ...next[at], technique: undefined };
      } else {
        next[at] = { ...next[at], technique: 'ss' };
        if (next[at + 1]?.exerciseId == null) next.splice(at + 1, 0, emptySlot());
      }
      return withTrailingEmpty(next);
    });

  return (
    <View style={styles.form}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {t.routineForm.name}
      </ThemedText>
      <TextInput
        accessibilityLabel={t.routineForm.routineName}
        value={name}
        onChangeText={setName}
        autoCapitalize="characters"
        placeholder={t.routineForm.chestBackLegs}
        placeholderTextColor={theme.textSecondary}
        style={[styles.nameInput, { backgroundColor: theme.backgroundElement, color: theme.text }]}
      />

      {slots.map((slot, at) => {
        const labels = chainLabels(slots);
        const dragging = draggingKey === slot.key;
        const { inChain, hasNext } = chainPosition(slots, at);
        return (
          <Animated.View
            key={slot.key}
            onLayout={(e) => heights.current.set(slot.key, e.nativeEvent.layout.height)}
            style={[
              styles.slotWrap,
              inChain && [styles.chained, { borderLeftColor: theme.primary }],
              dragging && styles.slotDragging,
              { transform: [{ translateY: offsetOf(slot.key) }] },
            ]}>
            {/* Al arrastrar, la tarjeta lleva un fondo sólido y redondeado que tapa lo de debajo. */}
            {dragging && <View pointerEvents="none" style={[styles.dragCard, { backgroundColor: theme.background }]} />}
            <SlotRow
              slot={slot}
              label={labels[at]}
              onChange={(change) => updateSlot(slot.key, change)}
              onPick={(exercise) => updateSlot(slot.key, (s) => ({ ...s, exerciseId: exercise.id }))}
              onRemove={() => removeSlot(slot.key)}
              onDragStart={(fingerY) => startDrag(slot.key, fingerY)}
              onDragMove={moveDrag}
              onDragEnd={endDrag}
              onToggleSuperset={() => toggleSuperset(slot.key)}
              autoOpenPicker={slot.key === focusKey}
              routineRest={restSeconds}
              exerciseName={slot.exerciseId ? (byId.get(slot.exerciseId)?.name ?? t.routineForm.deletedExercise) : ''}
            />
            {hasNext ? <SupersetMark /> : null}
            {/* Une el filo con el del siguiente ejercicio por encima del espacio entre tarjetas. */}
            {hasNext ? <View pointerEvents="none" style={[styles.bridge, { backgroundColor: theme.primary }]} /> : null}
          </Animated.View>
        );
      })}

      {/* Con algún ejercicio ya puesto, el siguiente se añade con «+» (el hueco libre solo sale en una rutina vacía). */}
      {slots.length > 0 && slots[slots.length - 1].exerciseId !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.routineForm.addExercise}
          onPress={addSlot}
          style={[styles.addExercise, { backgroundColor: theme.backgroundSelected }]}>
          {/* Dos barras en vez del carácter «+»: así queda exactamente centrado en cualquier tipografía. */}
          <View style={[styles.plusBar, { backgroundColor: theme.primaryText }]} />
          <View style={[styles.plusBar, styles.plusBarVertical, { backgroundColor: theme.primaryText }]} />
        </Pressable>
      ) : null}

      <View style={styles.rest}>
        <ThemedText type="small" themeColor="textSecondary">
          {t.routineForm.restBetweenSets}
        </ThemedText>
        <View style={styles.restChips}>
          {REST_SECONDS_OPTIONS.map((seconds) => (
            <Chip
              key={seconds}
              label={seconds === 0 ? tr().routineForm.none : `${seconds} s`}
              active={restSeconds === seconds}
              onPress={() => setRestSeconds(seconds)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function SlotRow({
  slot,
  label,
  exerciseName,
  onChange,
  onPick,
  onRemove,
  onDragStart,
  onDragMove,
  onDragEnd,
  onToggleSuperset,
  autoOpenPicker,
  routineRest,
}: {
  slot: EditorSlot;
  label: string;
  exerciseName: string;
  onChange: (change: (slot: EditorSlot) => EditorSlot) => void;
  onPick: (exercise: Exercise) => void;
  onRemove: () => void;
  /** `fingerY`: posición vertical del dedo en la ventana; `dy`: lo que se ha movido desde que se agarró el asa. */
  onDragStart: (fingerY: number) => void;
  onDragMove: (dy: number, fingerY: number) => void;
  onDragEnd: (dy: number) => void;
  onToggleSuperset: () => void;
  /** Se abre el selector de ejercicios nada más aparecer (el hueco lo acaba de crear el «+»). */
  autoOpenPicker: boolean;
  /** Descanso de la rutina: el que se hereda si el ejercicio no tiene uno propio. */
  routineRest: number;
}) {
  const tt = useT();
  const theme = useTheme();
  const [noteOpen, setNoteOpen] = useState(Boolean(slot.notes));
  const [restOpen, setRestOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (autoOpenPicker) setPicking(true);
    // Solo al aparecer el hueco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Los callbacks cambian en cada render: el gesto usa siempre los últimos.
  const dragCallbacks = useRef({ onDragStart, onDragMove, onDragEnd });
  dragCallbacks.current = { onDragStart, onDragMove, onDragEnd };
  const handlePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Una vez agarrada el asa, el scroll de la página no se la puede quitar.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (_e, g) => dragCallbacks.current.onDragStart(g.y0),
        onPanResponderMove: (_e, g) => dragCallbacks.current.onDragMove(g.dy, g.moveY),
        onPanResponderRelease: (_e, g) => dragCallbacks.current.onDragEnd(g.dy),
        // Si el sistema interrumpe el gesto, la tarjeta se queda donde estaba el dedo (no vuelve de golpe).
        onPanResponderTerminate: (_e, g) => dragCallbacks.current.onDragEnd(g.dy),
      }),
    [],
  );

  const hasExercise = slot.exerciseId !== null;
  const setField = (i: number, field: keyof EditorSet, text: string) =>
    onChange((s) => ({ ...s, sets: s.sets.map((x, j) => (j === i ? { ...x, [field]: text } : x)) }));

  return (
    <View style={[styles.slot, { borderColor: theme.backgroundSelected }]}>
      <View style={styles.slotHeader}>
        <View style={[styles.number, { backgroundColor: theme.backgroundSelected }]}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {label}
          </ThemedText>
        </View>

        {hasExercise ? (
          <View style={[styles.chosen, { backgroundColor: theme.primarySoft }]}>
            <GridButton label={tt.routineForm.changeExercise} onPress={() => setPicking(true)} />
            <ThemedText type="smallBold" style={styles.chosenName} numberOfLines={2}>
              {exerciseName}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tt.routineForm.remove(exerciseName)}
              hitSlop={10}
              onPress={onRemove}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                ✕
              </ThemedText>
            </Pressable>
          </View>
        ) : (
          // Ya no se escribe aquí: tocar el campo abre el selector con las ilustraciones, y ahí se busca.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tt.routineForm.chooseExercise}
            onPress={() => setPicking(true)}
            style={[styles.searchBox, { backgroundColor: theme.backgroundSelected }]}>
            <GridButton label={tt.routineForm.seeAllExercisesBy} onPress={() => setPicking(true)} />
            <ThemedText themeColor="textSecondary" style={styles.search}>
              {tt.routineForm.chooseExercise2}
            </ThemedText>
          </Pressable>
        )}

        {hasExercise && (
          // Asa de tres rayas: se arrastra en vertical para cambiar el orden.
          <View
            accessibilityLabel={tt.routineForm.dragToReorder}
            {...handlePan.panHandlers}
            style={[styles.handle, { touchAction: 'none' } as object]}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.handleBar, { backgroundColor: theme.textSecondary }]} />
            ))}
          </View>
        )}
      </View>

      {hasExercise && (
        <>
          <View style={styles.gridRow}>
            {/* Las etiquetas quedan fijas; solo las series se desplazan en horizontal. */}
            <View style={styles.gridLabels}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.gridLabel}>
                {tt.routineForm.reps}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.gridLabel}>
                {tt.routineForm.kg}
              </ThemedText>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.gridScroll}
              contentContainerStyle={styles.grid}>
            {slot.sets.map((set, i) => (
              <View key={i} style={styles.gridCol}>
                <NumberInput
                  compact
                  accessibilityLabel={tt.routineForm.repsForSet(i + 1)}
                  placeholder={`S${i + 1}`}
                  value={set.reps}
                  onChangeText={(t) => setField(i, 'reps', t)}
                />
                <NumberInput
                  compact
                  accessibilityLabel={tt.routineForm.weightForSet(i + 1)}
                  placeholder="kg"
                  value={set.weightKg}
                  onChangeText={(t) => setField(i, 'weightKg', t)}
                />
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tt.routineForm.addSet}
              onPress={() =>
                // La serie nueva copia la anterior: casi siempre se repite el peso.
                onChange((s) => ({
                  ...s,
                  sets: [...s.sets, { ...(s.sets[s.sets.length - 1] ?? { reps: '', weightKg: '' }) }],
                }))
              }
              style={[styles.addSet, { borderColor: theme.textSecondary }]}>
              <ThemedText themeColor="textSecondary">+</ThemedText>
            </Pressable>
            {slot.sets.length > 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tt.routineForm.removeLastSet}
                hitSlop={6}
                onPress={() => onChange((s) => ({ ...s, sets: s.sets.slice(0, -1) }))}
                style={styles.removeSet}>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  −
                </ThemedText>
              </Pressable>
            )}
          </ScrollView>
          </View>

          <ChipRow>
            {/* Una sola técnica a la vez: elegir otra quita la anterior; pulsar la activa, la quita. */}
            {TECHNIQUES.map((technique) => (
              <Chip
                compact
                key={technique}
                label={tt.sharedLabels.techniqueShort[technique]}
                active={slot.technique === technique}
                onPress={() =>
                  technique === 'ss'
                    ? onToggleSuperset()
                    : onChange((s) => ({ ...s, technique: s.technique === technique ? undefined : technique }))
                }
              />
            ))}
            <Chip compact label={tt.routineForm.note} active={Boolean(slot.notes)} onPress={() => setNoteOpen((open) => !open)} />
            <Chip
              compact
              label={slot.restSeconds === undefined ? tr().routineForm.rest : slot.restSeconds === 0 ? tt.routineForm.noRest : `${slot.restSeconds} s`}
              active={slot.restSeconds !== undefined}
              onPress={() => setRestOpen((open) => !open)}
            />
          </ChipRow>
          {slot.technique && slot.technique !== 'ss' && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.techniqueHint}>
              {tr().sharedLabels.technique[slot.technique]}
            </ThemedText>
          )}
          {noteOpen && (
            <TextInput
              accessibilityLabel={tt.routineForm.exerciseNote}
              value={slot.notes ?? ''}
              onChangeText={(text) => onChange((s) => ({ ...s, notes: text }))}
              multiline
              maxLength={500}
              placeholder={tt.routineForm.noteToFailureTempo}
              placeholderTextColor={theme.textSecondary}
              style={[styles.noteInput, { backgroundColor: theme.backgroundElement, color: theme.text }]}
            />
          )}
          {restOpen && (
            <ChipRow>
              <Chip compact label={tt.routineForm.routine} active={slot.restSeconds === undefined} onPress={() => onChange((s) => ({ ...s, restSeconds: undefined }))} />
              {REST_SECONDS_OPTIONS.map((seconds) => (
                <Chip
                  compact
                  key={seconds}
                  label={seconds === 0 ? tr().routineForm.none : String(seconds)}
                  active={slot.restSeconds === seconds}
                  onPress={() => onChange((s) => ({ ...s, restSeconds: seconds }))}
                />
              ))}
            </ChipRow>
          )}
        </>
      )}
      <ExercisePicker
        visible={picking}
        onClose={() => setPicking(false)}
        onSelect={(exercise) => {
          setPicking(false);
          onPick(exercise);
        }}
      />
    </View>
  );
}

/** Una fila de chips siempre en una sola línea; si no caben, se desplaza en horizontal. */
function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/** Botón de cuatro cuadraditos: abre el selector con los ejercicios por grupo muscular. */
function GridButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={styles.gridButton}>
      {[0, 1, 2, 3].map((n) => (
        <View key={n} style={[styles.gridDot, { backgroundColor: theme.textSecondary }]} />
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.three },
  nameInput: { borderRadius: Radius.control, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  undoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, borderRadius: Radius.control, paddingVertical: Spacing.three, borderWidth: 1, paddingHorizontal: Spacing.three, marginRight: COACH_EDGE + COACH_ICON - Spacing.four + Spacing.two, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  undoText: { flexShrink: 1 },
  addExercise: { width: 52, height: 52, borderRadius: 26, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  plusBar: { position: 'absolute', width: 20, height: 3, borderRadius: 1.5 },
  plusBarVertical: { width: 3, height: 20 },
  slot: { gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three },
  slotHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Radius.control, paddingLeft: Spacing.three },
  search: { flex: 1, paddingRight: Spacing.three, paddingVertical: Spacing.two, fontSize: 16, paddingLeft: 0 },
  gridButton: { width: 21, height: 21, flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  gridDot: { width: 9, height: 9, borderRadius: 2.5 },
  chosen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Radius.control, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  chosenName: { flex: 1 },
  slotWrap: { zIndex: 0 },
  bridge: { position: 'absolute', left: -4, bottom: -Spacing.three, width: 4, height: Spacing.three },
  chained: { borderLeftWidth: 4, paddingLeft: Spacing.two },
  slotDragging: { zIndex: 10 },
  dragCard: { position: 'absolute', top: -8, bottom: -8, left: -12, right: -12, borderRadius: Radius.card, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  handle: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center', gap: 4 },
  handleBar: { width: 18, height: 2, borderRadius: 1 },
  gridRow: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 36 },
  gridScroll: { flex: 1 },
  // Aire alrededor: el scroll recorta lo que sobresale, y el borde del campo enfocado se cortaba.
  grid: { alignItems: 'flex-start', gap: Spacing.two, padding: 4 },
  gridLabels: { gap: Spacing.two, paddingVertical: 4, width: 52 },
  gridLabel: { height: 42, lineHeight: 42 },
  gridCol: { gap: Spacing.two },
  // Centrados en vertical con el campo de repeticiones (alto 42): (42 − 28) / 2.
  addSet: { width: 28, height: 28, marginTop: 7, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  removeSet: { height: 28, marginTop: 7, justifyContent: 'center', paddingHorizontal: Spacing.one },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, paddingLeft: 36 },
  chipScroll: { marginLeft: 36, flexGrow: 0 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  techniqueHint: { paddingLeft: 36 },
  noteInput: { marginLeft: 36, borderRadius: Radius.control, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 15, minHeight: 40 },
  rest: { gap: Spacing.two, borderTopWidth: 0 },
  restChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
