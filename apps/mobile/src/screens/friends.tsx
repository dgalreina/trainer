import { USERNAME_SEARCH_MIN, type FriendSearchResult, type FriendUser } from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Button, ErrorText, Field } from '@/components/form';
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

type Section = 'amigos' | 'entrenos' | 'comparar';

/** Lo que se espera desde la última tecla antes de buscar. */
const SEARCH_WAIT_MS = 350;

function SmallButton({ label, onPress, primary, disabled }: { label: string; onPress?: () => void; primary?: boolean; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || !onPress}
      hitSlop={6}
      style={[styles.small, { backgroundColor: primary ? theme.primary : theme.background }, disabled && styles.faded]}>
      <ThemedText type="small" style={{ color: primary ? theme.onPrimary : theme.text }} themeColor={onPress ? undefined : 'textSecondary'}>
        {label}
      </ThemedText>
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

function MyFriends() {
  const { overview, add, accept, remove, block, unblock } = useFriends();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FriendSearchResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const router = useRouter();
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
  }, [text, searching, overview]);

  if (!overview) return null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setOpen(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido completar');
    } finally {
      setBusy(false);
    }
  }

  async function confirmThen(title: string, message: string, label: string, action: () => Promise<void>) {
    if (await confirmAction(title, message, label)) await run(action);
  }

  const askBlock = (user: FriendUser) =>
    void confirmThen('Bloquear', `@${user.username} no podrá encontrarte ni enviarte solicitudes.`, 'Bloquear', () => block(user.id));

  return (
    <>
      <Field
        accessibilityLabel="Buscar por nombre de usuario"
        placeholder="Buscar por nombre de usuario…"
        value={query}
        onChangeText={(value) => {
          setError(null);
          setQuery(value.toLowerCase());
        }}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <ErrorText message={error} />

      {searching ? (
        <>
          {results?.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
              No hay nadie cuyo nombre empiece por «{text}».
            </ThemedText>
          ) : null}
          {results?.map((user) => (
            <Person key={user.id} user={user}>
              {user.relation === 'none' ? (
                <SmallButton primary label="Añadir" disabled={busy} onPress={() => void run(() => add(user.id))} />
              ) : user.relation === 'incoming' ? (
                <SmallButton primary label="Aceptar" disabled={busy} onPress={() => void run(() => accept(user.id))} />
              ) : (
                <SmallButton label={user.relation === 'friend' ? 'Ya sois amigos' : user.relation === 'blocked' ? 'Bloqueado' : 'Enviada'} />
              )}
            </Person>
          ))}
        </>
      ) : null}

      {overview.incoming.length > 0 ? <Heading text="Quieren ser tus amigos" /> : null}
      {overview.incoming.map((user) => (
        <View key={user.id} style={styles.friend}>
          <Person user={user}>
            <SmallButton primary label="Aceptar" disabled={busy} onPress={() => void run(() => accept(user.id))} />
            <SmallButton label="Rechazar" disabled={busy} onPress={() => void run(() => remove(user.id))} />
          </Person>
          {/* Sin tener que aceptarle: si insiste, se le bloquea aquí mismo. */}
          <View style={styles.menu}>
            <SmallButton label="Bloquear" disabled={busy} onPress={() => askBlock(user)} />
          </View>
        </View>
      ))}

      <Heading text="Tus amigos" />
      {overview.friends.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Todavía ninguno. Busca a alguien por su nombre de usuario, o dile que busque el tuyo: @{overview.username}.
        </ThemedText>
      ) : null}
      {overview.friends.map((user) => (
        <View key={user.id} style={styles.friend}>
          {/* Tocar al amigo abre el chat. */}
          <Person user={user} unread={user.unread} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: user.id } })}>
            <SmallButton label={open === user.id ? 'Cerrar' : 'Opciones'} onPress={() => setOpen(open === user.id ? null : user.id)} />
          </Person>
          {open === user.id ? (
            <View style={styles.menu}>
              <SmallButton
                label="Eliminar amigo"
                disabled={busy}
                onPress={() =>
                  void confirmThen('Eliminar amigo', `¿Dejar de ser amigo de @${user.username}? Se borrará vuestra conversación.`, 'Eliminar', () => remove(user.id))
                }
              />
              <SmallButton label="Bloquear" disabled={busy} onPress={() => askBlock(user)} />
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

/** Amigos: buscarse por nombre de usuario. Compartir entrenamientos y comparar marcas están por hacer. */
export function FriendsScreen() {
  const theme = useTheme();
  const { overview, error, reload } = useFriends();
  const [section, setSection] = useState<Section>('amigos');
  const named = Boolean(overview?.username);

  return (
    <Screen
      fade
      fixedTop={
        named ? (
          <SectionTabs
            options={[
              { key: 'amigos', label: 'Mis amigos' },
              { key: 'entrenos', label: 'Entrenos' },
              { key: 'comparar', label: 'Comparar' },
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
      ) : section === 'amigos' ? (
        <>
          <PushCard />
          <MyFriends />
        </>
      ) : section === 'entrenos' ? (
        <TemplatesPlaceholder text="Muy pronto: los entrenamientos que publiquen tus amigos, para guardarlos como tuyos." />
      ) : (
        <TemplatesPlaceholder text="Muy pronto: tus marcas frente a las de tus amigos." />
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
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.one },
  friend: { gap: Spacing.one },
  menu: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.two },
  small: { borderRadius: Radius.pill, paddingVertical: Spacing.one + 2, paddingHorizontal: Spacing.three },
  faded: { opacity: 0.55 },
});
