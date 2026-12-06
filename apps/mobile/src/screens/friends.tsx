import { USERNAME_SEARCH_MIN, type FriendSearchResult, type FriendUser } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Card } from '@/components/card';
import { Button, ErrorText, Field } from '@/components/form';
import { HoldButton } from '@/components/hold-button';
import { PushCard } from '@/components/push-card';
import { Screen } from '@/components/screen';
import { SectionTabs, TemplatesPlaceholder } from '@/components/section-tabs';
import { TabIcon } from '@/components/tab-icon';
import { ThemedText } from '@/components/themed-text';
import { UsernameForm } from '@/components/username-form';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { confirmAction } from '@/lib/confirm';
import { useFriends } from '@/lib/friends';

type Section = 'chats' | 'amigos' | 'buscar' | 'entrenadores' | 'rankings';

/** Lo que se espera desde la última tecla antes de buscar. */
const SEARCH_WAIT_MS = 350;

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
function Person({ user, children, onPress, unread = 0 }: { user: FriendUser; children?: ReactNode; onPress?: () => void; unread?: number }) {
  const theme = useTheme();
  const who = (
    <>
      <View style={[styles.avatar, { backgroundColor: theme.background }]}>
        <ThemedText type="smallBold" style={{ color: theme.primaryText }}>
          {user.username.charAt(0).toUpperCase()}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
        @{user.username}
      </ThemedText>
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
  const talks = overview.friends
    .filter((f) => f.last)
    .sort((a, b) => b.last!.createdAt.localeCompare(a.last!.createdAt));
  if (talks.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        Aún no tienes conversaciones. Escribe a un amigo desde «Mis amigos»{overview.friends.length === 0 ? ', o búscalo en «Buscar»' : ''}.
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
            <View style={[styles.avatar, { backgroundColor: theme.background }]}>
              <ThemedText type="smallBold" style={{ color: theme.primaryText }}>
                {user.username.charAt(0).toUpperCase()}
              </ThemedText>
            </View>
            <View style={styles.chatText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                @{user.username}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={user.unread > 0 ? { color: theme.text } : undefined}>
                {user.last!.mine ? 'Tú: ' : ''}
                {user.last!.text}
              </ThemedText>
            </View>
            <View style={styles.chatMeta}>
              <ThemedText type="small" themeColor="textSecondary">
                {shortTime(user.last!.createdAt)}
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
      {!searching ? (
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
      {overview.friends.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Todavía ninguno. Búscalo en «Buscar» por su nombre de usuario, o dile que busque el tuyo: @{overview.username}.
        </ThemedText>
      ) : null}
      {overview.friends.map((user) => (
        <View key={user.id} style={styles.friend}>
          {/* Tocar al amigo abre el chat. */}
          <Person user={user} unread={user.unread} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: user.id } })}>
            <MoreButton active={open === user.id} onPress={() => setOpen(open === user.id ? null : user.id)} />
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
            tight
            options={[
              { key: 'chats', label: 'Chats' },
              { key: 'amigos', label: 'Mis amigos' },
              { key: 'buscar', label: 'Buscar' },
              { key: 'entrenadores', label: 'Entrenadores' },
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
          <MyFriends />
        </>
      ) : section === 'buscar' ? (
        <Search />
      ) : section === 'entrenadores' ? (
        <TemplatesPlaceholder text="Muy pronto: entrenadores personales a los que seguir y pedir entrenos." />
      ) : (
        <TemplatesPlaceholder text="Muy pronto: rankings entre tus amigos, con tus marcas frente a las suyas." />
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
