import { NEARBY_RADIUS_KM, USERNAME_SEARCH_MIN, type FriendSearchResult, type FriendUser, type NearbyOverview, type RankingEntry, type RankingsView, type SharedDietSummary, type SharedTrainingSummary } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { Card } from '@/components/card';
import { Button, ErrorText, Field } from '@/components/form';
import { HoldButton } from '@/components/hold-button';
import { PushCard } from '@/components/push-card';
import { Screen } from '@/components/screen';
import { SectionTabs } from '@/components/section-tabs';
import { TabIcon } from '@/components/tab-icon';
import { ThemedText } from '@/components/themed-text';
import { UsernameForm } from '@/components/username-form';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import { useFriends } from '@/lib/friends';
import { getPosition, locationSupported } from '@/lib/location';
import { getItem, setItem } from '@/lib/storage';
import { getLocale } from '@/lib/language';

type Section = 'chats' | 'amigos' | 'compartido' | 'rankings';

/** Lo que se espera desde la última tecla antes de buscar. */
const SEARCH_WAIT_MS = 350;

/** Su nombre para enseñar: con arroba el de usuario, tal cual el de la cuenta oficial. */
const nameOf = (user: FriendUser) => (user.official ? user.username : `@${user.username}`);

function SmallButton({ label, onPress, primary, danger, disabled }: { label: string; onPress?: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || !onPress}
      hitSlop={6}
      style={[styles.small, { backgroundColor: primary ? theme.primary : danger ? theme.dangerSoft : theme.background }, disabled && styles.faded]}>
      <ThemedText type="small" style={{ color: primary ? theme.onPrimary : danger ? theme.danger : theme.text }} themeColor={onPress ? undefined : 'textSecondary'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** Tres puntos en vertical: abre las opciones de esa persona. */
function MoreButton({ onPress, active }: { onPress: () => void; active: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Opciones"
      accessibilityState={{ expanded: active }}
      onPress={onPress}
      hitSlop={6}
      style={[styles.more, { backgroundColor: active ? theme.primary : theme.background }]}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        {[5, 12, 19].map((y) => (
          <Circle key={y} cx={12} cy={y} r={2} fill={active ? theme.light : theme.textSecondary} />
        ))}
      </Svg>
    </Pressable>
  );
}

/** Una persona: su inicial, su nombre de usuario y lo que se puede hacer con ella. */
function Person({ user, children, onPress, unread = 0, subtitle }: { user: FriendUser; children?: ReactNode; onPress?: () => void; unread?: number; subtitle?: string }) {
  const theme = useTheme();
  const who = (
    <>
      <Avatar name={user.username} photoUrl={user.photoUrl} official={user.official} />
      {subtitle ? (
        <View style={styles.name}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {nameOf(user)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {subtitle}
          </ThemedText>
        </View>
      ) : (
        <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
          {nameOf(user)}
        </ThemedText>
      )}
      {unread > 0 ? (
        <View style={[styles.unread, { backgroundColor: theme.primary }]}>
          <ThemedText type="small" style={{ color: theme.onPrimary }}>
            {unread > 99 ? '99+' : unread}
          </ThemedText>
        </View>
      ) : null}
    </>
  );
  return (
    <Card style={styles.person}>
      {onPress ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Hablar con ${user.username}`} onPress={onPress} style={styles.who}>
          {who}
        </Pressable>
      ) : (
        <View style={styles.who}>{who}</View>
      )}
      <View style={styles.actions}>{children}</View>
    </Card>
  );
}

function Heading({ text }: { text: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.heading}>
      {text}
    </ThemedText>
  );
}

/** Lo que hace falta para lanzar una acción desde un botón: ocupado, error y, si toca, confirmación. */
function useAction(after?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido completar');
    } finally {
      setBusy(false);
    }
  }

  async function confirmThen(title: string, message: string, label: string, action: () => Promise<void>) {
    if (await confirmAction(title, message, label)) await run(action);
  }

  return { busy, error, setError, run, confirmThen };
}

/** «14:05» si es de hoy, «Ayer», o el día y el mes. */
function shortTime(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000);
  if (days <= 0) return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (days === 1) return 'Ayer';
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

/** Las conversaciones, la más reciente arriba, con un trozo del último mensaje y los que quedan por leer. */
function Chats() {
  const { overview } = useFriends();
  const router = useRouter();
  const theme = useTheme();
  if (!overview) return null;
  // La del equipo sale siempre, aunque aún no se haya escrito nada.
  const talks = overview.friends
    .filter((f) => f.last || f.official)
    .sort((a, b) => (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? ''));
  if (talks.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        Aún no tienes conversaciones. Escribe a un amigo desde «Mis amigos»{overview.friends.length === 0 ? ', donde también puedes buscarlo por su nombre de usuario' : ''}.
      </ThemedText>
    );
  }
  return (
    <>
      {talks.map((user) => (
        <Pressable
          key={user.id}
          accessibilityRole="button"
          accessibilityLabel={`Chat con ${user.username}`}
          onPress={() => router.push({ pathname: '/chat/[id]', params: { id: user.id } })}>
          <Card style={styles.person}>
            <Avatar name={user.username} photoUrl={user.photoUrl} official={user.official} />
            <View style={styles.chatText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {nameOf(user)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={user.unread > 0 ? { color: theme.text } : undefined}>
                {user.last ? `${user.last.mine ? 'Tú: ' : ''}${user.last.text}` : 'Escríbenos si tienes dudas o algo falla.'}
              </ThemedText>
            </View>
            <View style={styles.chatMeta}>
              <ThemedText type="small" themeColor="textSecondary">
                {user.last ? shortTime(user.last.createdAt) : ''}
              </ThemedText>
              {user.unread > 0 ? (
                <View style={[styles.unread, { backgroundColor: theme.primary }]}>
                  <ThemedText type="small" style={{ color: theme.onPrimary }}>
                    {user.unread > 99 ? '99+' : user.unread}
                  </ThemedText>
                </View>
              ) : null}
            </View>
          </Card>
        </Pressable>
      ))}
    </>
  );
}

const OPEN_KEY = 'trainer.shared.open';
const RANKINGS_OPEN_KEY = 'trainer.rankings.open';
const kcal = (n: number) => n.toLocaleString(getLocale());

/** Un apartado que se abre y se cierra, con su cuenta y una flecha. */
function Collapsible({ title, count, open, onToggle, children }: { title: string; count: number | null; open: boolean; onToggle: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.collapsible}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}${count !== null ? ` (${count})` : ''}`} onPress={onToggle} style={styles.collapsibleHead}>
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.collapsibleTitle}>
          {title}
          {count !== null ? `  ${count}` : ''}
        </ThemedText>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Path d="M9 5l7 7-7 7" stroke={theme.textSecondary} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

/**
 * Lo que comparten mis amigos: entrenamientos (siempre abierto por defecto) y dietas, uno encima de otro, cada uno en su
 * desplegable con la cuenta. Se recuerda cómo se dejó cada uno. Tocar una tarjeta la abre entera y se puede guardar.
 */
function SharedSection() {
  const router = useRouter();
  const theme = useTheme();
  const { reload } = useFriends();
  const [trainings, setTrainings] = useState<SharedTrainingSummary[] | null>(null);
  const [diets, setDiets] = useState<SharedDietSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState({ trainings: true, diets: false });

  useEffect(() => {
    void getItem(OPEN_KEY).then((saved) => {
      try {
        if (saved) setOpen((current) => ({ ...current, ...JSON.parse(saved) }));
      } catch {
        // Sin lo guardado, los valores por defecto.
      }
    });
  }, []);
  const toggle = (key: 'trainings' | 'diets') =>
    setOpen((current) => {
      const next = { ...current, [key]: !current[key] };
      void setItem(OPEN_KEY, JSON.stringify(next));
      return next;
    });

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get<SharedTrainingSummary[]>('/shared-trainings'), api.get<SharedDietSummary[]>('/shared-diets')])
      .then(async ([t, d]) => {
        if (cancelled) return;
        setTrainings(t);
        setDiets(d);
        // Al abrir la pestaña, lo que había deja de ser novedad (y se quita el punto de la barra).
        if (t.some((x) => x.isNew) || d.some((x) => x.isNew)) {
          await api.post('/shared-trainings/seen', {}).catch(() => {});
          void reload();
        }
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [reload]);

  if (!trainings || !diets) {
    return error ? (
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        No se han podido cargar.
      </ThemedText>
    ) : (
      <ActivityIndicator color={theme.primary} />
    );
  }

  const newBadge = (
    <View style={[styles.unread, { backgroundColor: theme.primary }]}>
      <ThemedText type="small" style={{ color: theme.onPrimary }}>
        Nuevo
      </ThemedText>
    </View>
  );

  return (
    <>
      <Collapsible title="Entrenamientos" count={trainings.length} open={open.trainings} onToggle={() => toggle('trainings')}>
        {trainings.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
            Aún no hay entrenamientos compartidos. Tú puedes compartir los tuyos desde cada entrenamiento.
          </ThemedText>
        ) : null}
        {trainings.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Entrenamiento ${t.name} de ${t.owner.username}`} onPress={() => router.push({ pathname: '/entrenamiento-amigo/[id]', params: { id: t.id } })}>
            <Card style={styles.person}>
              <Avatar name={t.owner.username} photoUrl={t.owner.photoUrl} />
              <View style={styles.chatText}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {t.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  @{t.owner.username} · {t.routines} {t.routines === 1 ? 'rutina' : 'rutinas'} · {t.durationWeeks} sem.
                </ThemedText>
              </View>
              {t.isNew ? newBadge : null}
            </Card>
          </Pressable>
        ))}
      </Collapsible>

      <Collapsible title="Dietas" count={diets.length} open={open.diets} onToggle={() => toggle('diets')}>
        {diets.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
            Aún no hay dietas compartidas. Tú puedes compartir las tuyas desde cada dieta.
          </ThemedText>
        ) : null}
        {diets.map((d) => (
          <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`Dieta ${d.name} de ${d.owner.username}`} onPress={() => router.push({ pathname: '/dieta-amiga/[id]', params: { id: d.id } })}>
            <Card style={styles.person}>
              <Avatar name={d.owner.username} photoUrl={d.owner.photoUrl} />
              <View style={styles.chatText}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {d.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  @{d.owner.username} · {kcal(d.kcal)} kcal · {d.meals} {d.meals === 1 ? 'comida' : 'comidas'}
                </ThemedText>
              </View>
              {d.isNew ? newBadge : null}
            </Card>
          </Pressable>
        ))}
      </Collapsible>
    </>
  );
}

/** Rankings entre amigos (opt-in): fuerza en los básicos y constancia. Solo se enseña una cifra por persona. */
function Rankings() {
  const theme = useTheme();
  const { overview } = useFriends();
  const [view, setView] = useState<RankingsView | null>(null);
  // Cada ranking es un desplegable (como en «Compartido»): el de banca abierto por defecto; se recuerda cómo se dejó cada uno.
  const [open, setOpen] = useState<Record<string, boolean>>({ banca: true });
  useEffect(() => {
    void getItem(RANKINGS_OPEN_KEY).then((saved) => {
      try {
        if (saved) setOpen(JSON.parse(saved));
      } catch {
        // Sin lo guardado, los valores por defecto.
      }
    });
  }, []);
  const toggleOpen = (key: string) =>
    setOpen((current) => {
      const next = { ...current, [key]: !current[key] };
      void setItem(RANKINGS_OPEN_KEY, JSON.stringify(next));
      return next;
    });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<RankingsView>('/rankings')
      .then((next) => !cancelled && setView(next))
      .catch(() => !cancelled && setError('No se han podido cargar los rankings.'));
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api.put<RankingsView>('/rankings/enabled', { enabled });
      setView(await api.get<RankingsView>('/rankings'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido cambiar');
    } finally {
      setBusy(false);
    }
  }

  if (!view) return error ? <ErrorText message={error} /> : <ActivityIndicator color={theme.primary} />;

  if (!view.enabled) {
    return (
      <Card style={styles.nearby}>
        <ThemedText type="smallBold">Rankings entre amigos</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Actívalos para ver cómo vas frente a tus amigos y aparecer en los suyos. Solo se enseña UNA cifra por persona: los kilos de tu mejor serie en press de banca, sentadilla, peso muerto y press militar, y cuántos días has entrenado este mes. Nunca tu peso corporal ni tus entrenos. Solo ves a los amigos que también los activan, y puedes quitarlos cuando quieras.
        </ThemedText>
        {overview?.username ? <Button title="Activar los rankings" onPress={() => void toggle(true)} loading={busy} /> : <ThemedText type="small">Para participar, elige primero tu nombre de usuario en Mis amigos.</ThemedText>}
        <ErrorText message={error} />
      </Card>
    );
  }

  // Los tres primeros, con medalla de oro, plata y bronce; del cuarto en adelante, el número.
  const MEDALS = ['🥇', '🥈', '🥉'];

  const rows = (entries: RankingEntry[], unit: (n: number) => string) => (
    <>
      {entries.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Nadie tiene marcas aquí todavía.
        </ThemedText>
      ) : null}
      {entries.map((entry, i) => (
        <Card key={entry.user.id} tone={entry.mine ? 'primarySoft' : 'backgroundElement'} style={styles.person}>
          <View style={[styles.place, i >= 3 && { backgroundColor: theme.backgroundSelected }]} accessible accessibilityLabel={`Puesto ${i + 1}`}>
            {i < 3 ? (
              <ThemedText style={styles.medal}>{MEDALS[i]}</ThemedText>
            ) : (
              <ThemedText type="smallBold">{i + 1}</ThemedText>
            )}
          </View>
          <Avatar name={entry.user.username} photoUrl={entry.user.photoUrl} />
          <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
            {entry.mine ? 'Tú' : `@${entry.user.username}`}
          </ThemedText>
          <ThemedText type="smallBold">{unit(entry.value)}</ThemedText>
        </Card>
      ))}
    </>
  );

  return (
    <>
      {view.friends === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Ningún amigo participa todavía. Dile a un amigo que active los rankings.
        </ThemedText>
      ) : null}
      {view.lifts.map((l) => (
        <Collapsible key={l.key} title={l.label} count={l.entries.length} open={Boolean(open[l.key])} onToggle={() => toggleOpen(l.key)}>
          {rows(l.entries, (n) => `${n.toLocaleString(getLocale())} kg`)}
        </Collapsible>
      ))}
      <Collapsible title="Constancia (30 días)" count={view.consistency.length} open={Boolean(open.constancia)} onToggle={() => toggleOpen('constancia')}>
        {rows(view.consistency, (n) => `${n} ${n === 1 ? 'día' : 'días'}`)}
      </Collapsible>
      <ErrorText message={error} />
      <Button title="Dejar de aparecer en los rankings" variant="secondary" onPress={() => void toggle(false)} loading={busy} />
    </>
  );
}

/** Buscar a alguien por el principio de su nombre de usuario. */
function Search() {
  const { overview, add, accept } = useFriends();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FriendSearchResult[] | null>(null);
  const { busy, error, setError, run } = useAction();
  const text = query.trim().replace(/^@/, '');
  const searching = text.length >= USERNAME_SEARCH_MIN;

  // Al cambiar lo escrito, lo encontrado antes deja de valer.
  useEffect(() => setResults(null), [text]);

  // Se busca al dejar de escribir y otra vez cuando algo cambia (para que el botón de cada uno diga lo que toca).
  useEffect(() => {
    if (!searching) {
      setResults(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get<FriendSearchResult[]>(`/friends/search?q=${encodeURIComponent(text)}`)
        .then((found) => {
          if (!cancelled) setResults(found);
        })
        .catch((e) => {
          if (!cancelled) setError(e instanceof Error ? e.message : 'No se ha podido buscar');
        });
    }, SEARCH_WAIT_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, searching, overview, setError]);

  return (
    <>
      <Field
        accessibilityLabel="Buscar por nombre de usuario"
        placeholder="Buscar por nombre de usuario…"
        value={query}
        onChangeText={(value) => {
          setError(null);
          setQuery(value);
        }}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <ErrorText message={error} />
      {text.length > 0 && !searching ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Escribe al menos {USERNAME_SEARCH_MIN} letras del nombre de usuario.
        </ThemedText>
      ) : null}
      {searching && results?.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          No hay nadie cuyo nombre empiece por «{text}».
        </ThemedText>
      ) : null}
      {searching
        ? results?.map((user) => (
            <Person key={user.id} user={user}>
              {user.relation === 'none' ? (
                <SmallButton primary label="Añadir" disabled={busy} onPress={() => void run(() => add(user.id))} />
              ) : user.relation === 'incoming' ? (
                <SmallButton primary label="Aceptar" disabled={busy} onPress={() => void run(() => accept(user.id))} />
              ) : (
                <SmallButton label={user.relation === 'friend' ? 'Ya sois amigos' : user.relation === 'blocked' ? 'Bloqueado' : 'Enviada'} />
              )}
            </Person>
          ))
        : null}
    </>
  );
}

/** «hace 3 h», «ayer»… */
function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 10) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'ayer' : `hace ${days} días`;
}

/**
 * Personas cerca: opt-in. Activarlo guarda una zona aproximada (cuadrícula de ~1 km, nunca la posición exacta) y
 * permite ver a quien también lo haya activado, por tramos de distancia. Se actualiza al abrir esta pantalla: sin la
 * app abierta no hay forma de saber dónde estás.
 */
function Nearby() {
  const { overview, add, accept } = useFriends();
  const [data, setData] = useState<NearbyOverview | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const { busy, error, run } = useAction();
  const refreshed = useRef(false);

  // La lista, al entrar y cada vez que cambia algo con los amigos (para que los botones digan lo que toca).
  useEffect(() => {
    let cancelled = false;
    api
      .get<NearbyOverview>('/friends/nearby')
      .then(async (next) => {
        if (cancelled) return;
        setData(next);
        // Una vez por visita, si ya estaba activado: se pone al día dónde estás.
        if (next.enabled && !refreshed.current) {
          refreshed.current = true;
          try {
            const now = await api.put<NearbyOverview>('/friends/nearby/location', await getPosition());
            if (!cancelled) setData(now);
          } catch (e) {
            if (!cancelled) setNote(e instanceof Error ? e.message : null);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [overview]);

  async function turnOn() {
    setWorking(true);
    setNote(null);
    try {
      setData(await api.put<NearbyOverview>('/friends/nearby/location', await getPosition()));
      refreshed.current = true;
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'No se ha podido activar');
    } finally {
      setWorking(false);
    }
  }

  async function turnOff() {
    setWorking(true);
    try {
      setData(await api.delete<NearbyOverview>('/friends/nearby/location'));
      setNote(null);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'No se ha podido desactivar');
    } finally {
      setWorking(false);
    }
  }

  if (!data || !locationSupported) return null;
  return (
    <>
      <Heading text="Personas cerca" />
      {!data.enabled ? (
        <Card style={styles.nearby}>
          <ThemedText type="small" themeColor="textSecondary">
            Activa tu ubicación para ver a quien esté a menos de {NEARBY_RADIUS_KM} km y que te vean. Solo se comparte una zona aproximada,
            nunca dónde estás exactamente, y solo ves a quien también lo active.
          </ThemedText>
          <Button title="Activar ubicación" onPress={() => void turnOn()} loading={working} />
        </Card>
      ) : (
        <>
          {data.people.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
              Nadie a menos de {NEARBY_RADIUS_KM} km por ahora.
            </ThemedText>
          ) : null}
          {data.people.map((user) => (
            <Person key={user.id} user={user} subtitle={`menos de ${user.withinKm} km · ${ago(user.lastActive)}`}>
              {user.relation === 'none' ? (
                <SmallButton primary label="Añadir" disabled={busy} onPress={() => void run(() => add(user.id))} />
              ) : user.relation === 'incoming' ? (
                <SmallButton primary label="Aceptar" disabled={busy} onPress={() => void run(() => accept(user.id))} />
              ) : (
                <SmallButton label="Enviada" />
              )}
            </Person>
          ))}
          <View style={styles.menu}>
            <SmallButton label="Desactivar ubicación" disabled={working} onPress={() => void turnOff()} />
          </View>
        </>
      )}
      <ErrorText message={error ?? note} />
    </>
  );
}

function MyFriends() {
  const { overview, accept, remove, block, unblock } = useFriends();
  const [open, setOpen] = useState<string | null>(null);
  const { busy, error, run } = useAction(() => setOpen(null));
  const router = useRouter();

  if (!overview) return null;


  return (
    <>
      <ErrorText message={error} />

      {overview.incoming.length > 0 ? <Heading text="Quieren ser tus amigos" /> : null}
      {overview.incoming.map((user) => (
        <View key={user.id} style={styles.friend}>
          <Person user={user}>
            <SmallButton primary label="Aceptar" disabled={busy} onPress={() => void run(() => accept(user.id))} />
            <SmallButton label="Rechazar" disabled={busy} onPress={() => void run(() => remove(user.id))} />
          </Person>
          {/* Sin tener que aceptarle: si insiste, se le bloquea aquí mismo. */}
          <View style={styles.menu}>
            <HoldButton compact tone="danger" title="Bloquear" hint="Mantén pulsado" loading={busy} onConfirm={() => void run(() => block(user.id))} />
          </View>
        </View>
      ))}

      <Heading text="Tus amigos" />
      {overview.friends.every((f) => f.official) ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Todavía ninguno. Búscalo arriba por su nombre de usuario, o dile que busque el tuyo: @{overview.username}.
        </ThemedText>
      ) : null}
      {overview.friends.map((user) => (
        <View key={user.id} style={styles.friend}>
          {/* Tocar al amigo abre el chat. */}
          <Person user={user} unread={user.unread} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: user.id } })}>
            {/* La del equipo no se elimina ni se bloquea. */}
            {user.official ? null : <MoreButton active={open === user.id} onPress={() => setOpen(open === user.id ? null : user.id)} />}
          </Person>
          {open === user.id ? (
            <View style={styles.menu}>
              {/* Sin ventana de «¿Seguro?»: hay que mantener pulsado y una barra se va llenando. */}
              <HoldButton compact tone="danger" title="Eliminar amigo" hint="Mantén pulsado" loading={busy} onConfirm={() => void run(() => remove(user.id))} />
              <HoldButton compact tone="danger" title="Bloquear" hint="Mantén pulsado" loading={busy} onConfirm={() => void run(() => block(user.id))} />
            </View>
          ) : null}
        </View>
      ))}

      <Nearby />

      {overview.outgoing.length > 0 ? <Heading text="Esperando respuesta" /> : null}
      {overview.outgoing.map((user) => (
        <Person key={user.id} user={user}>
          <SmallButton label="Cancelar" disabled={busy} onPress={() => void run(() => remove(user.id))} />
        </Person>
      ))}

      {overview.blocked.length > 0 ? <Heading text="Bloqueados" /> : null}
      {overview.blocked.map((user) => (
        <Person key={user.id} user={user}>
          <SmallButton label="Desbloquear" disabled={busy} onPress={() => void run(() => unblock(user.id))} />
        </Person>
      ))}
    </>
  );
}

/** Amigos: chats, amigos y búsqueda. Compartir entrenamientos y comparar marcas están por hacer. */
export function FriendsScreen() {
  const theme = useTheme();
  const { overview, error, reload } = useFriends();
  const [section, setSection] = useState<Section>('chats');
  const named = Boolean(overview?.username);

  return (
    <Screen
      fade
      fixedTop={
        named ? (
          <SectionTabs
            options={[
              { key: 'chats', label: 'Chats' },
              { key: 'amigos', label: 'Mis amigos' },
              { key: 'compartido', label: 'Compartido' },
              { key: 'rankings', label: 'Rankings' },
            ]}
            value={section}
            onChange={setSection}
          />
        ) : undefined
      }>
      {!overview ? (
        error ? (
          <>
            <ThemedText themeColor="textSecondary" style={styles.centered}>
              No se han podido cargar tus amigos.
            </ThemedText>
            <Button title="Reintentar" variant="secondary" onPress={() => void reload()} />
          </>
        ) : (
          <ActivityIndicator color={theme.primary} />
        )
      ) : !named ? (
        <Card style={styles.welcome}>
          <View style={[styles.icon, { backgroundColor: theme.background }]}>
            <TabIcon name="amigos" size={34} color={theme.primaryText} />
          </View>
          <ThemedText type="smallBold">Elige tu nombre de usuario</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            Es lo único que verán los demás: ni tu nombre, ni tu email, ni tus datos. Hasta que lo pongas, nadie puede encontrarte.
          </ThemedText>
          <View style={styles.form}>
            <UsernameForm button="Guardar mi nombre" />
          </View>
        </Card>
      ) : section === 'chats' ? (
        <Chats />
      ) : section === 'amigos' ? (
        <>
          <PushCard />
          <Search />
          <MyFriends />
        </>
      ) : section === 'compartido' ? (
        <SharedSection />
      ) : (
        <Rankings />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  welcome: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.four },
  icon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  form: { alignSelf: 'stretch', gap: Spacing.two },
  centered: { textAlign: 'center' },
  heading: { marginTop: Spacing.two },
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  name: { flexShrink: 1 },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  nearby: { gap: Spacing.two },
  rankTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  place: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  medal: { fontSize: 24, lineHeight: 30 },
  collapsible: { gap: Spacing.two },
  collapsibleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: Spacing.one },
  collapsibleTitle: { flex: 1 },
  chatText: { flex: 1, gap: 2 },
  chatMeta: { alignItems: 'flex-end', gap: 4 },
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.one },
  friend: { gap: Spacing.one },
  menu: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.two, paddingTop: Spacing.one },
  small: { borderRadius: Radius.pill, paddingVertical: Spacing.one + 2, paddingHorizontal: Spacing.three },
  more: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.55 },
});
