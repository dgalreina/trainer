'use no memo';

import {
  type AdminOverview,
  type AdminReport,
  type AdminUser,
  type AiPlan,
  type AppSuggestion,
  type FriendsOverview,
  type PendingPhoto,
  type PromoCode,
  REPORT_REASON_LABEL,
  type SuggestionStatus,
} from '@trainer/shared';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { Card } from '@/components/card';
import { Button, Chip, Field } from '@/components/form';
import { HoldButton } from '@/components/hold-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { getLocale } from '@/lib/language';

const PLAN_LABEL: Record<AiPlan, string> = { gratis: 'Sin IA', prueba: 'Prueba', pro: 'Pro', legacy: 'Legacy' };
/** Los que se ofrecen en el selector: «Prueba» ya no, salvo a quien lo tenga (para que se vea cuál es). */
const OFFERED_PLANS: AiPlan[] = ['gratis', 'pro', 'legacy'];
/** Usuarios por página. */
const PAGE_SIZE = 20;
const number = (n: number) => n.toLocaleString(getLocale());
const euros = (n: number) => `${n.toLocaleString(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 3 })} €`;

/** «noviembre de 2026» a partir de «2026-11». */
function monthLabel(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' });
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Una flecha para pasar de mes; apagada si no hay más por ese lado. */
function MonthArrow({ label, direction, onPress }: { label: string; direction: 'left' | 'right'; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={8}
      style={[styles.arrow, { backgroundColor: theme.backgroundSelected }, !onPress && styles.off]}>
      {/* Un chevrón dibujado, grande y marcado: el carácter «‹» salía diminuto. */}
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} stroke={theme.text} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );
}

/** El gasto de cada mes, para compararlos de un vistazo; tocar uno lo abre. */
function MonthHistory({ data, onSelect }: { data: AdminOverview; onSelect: (month: string) => void }) {
  const theme = useTheme();
  return (
    <Card>
      <ThemedText type="smallBold">Por meses</ThemedText>
      {data.months.map((m) => (
        <Pressable
          key={m.month}
          accessibilityRole="button"
          accessibilityState={{ selected: m.month === data.month }}
          onPress={() => onSelect(m.month)}
          style={[styles.monthRow, m.month === data.month && { backgroundColor: theme.backgroundSelected }]}>
          <View style={styles.header}>
            <ThemedText type="small">{capitalize(monthLabel(m.month))}</ThemedText>
            <ThemedText type="smallBold">{euros(m.costEur)}</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {number(m.totalTokens)} tokens · {number(m.calls)} {m.calls === 1 ? 'llamada' : 'llamadas'}
          </ThemedText>
        </Pressable>
      ))}
    </Card>
  );
}

/**
 * Suspender una cuenta o levantar la suspensión. Suspender pide el motivo (solo lo ve el administrador) y se confirma
 * manteniendo pulsado; no borra nada, solo deja a la persona sin acceso hasta que se levante.
 */
function SuspendControl({
  userId,
  suspended,
  initialReason,
  onDone,
}: {
  userId: string;
  suspended: boolean;
  initialReason?: string;
  onDone: () => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(initialReason ?? '');
  const [error, setError] = useState(false);

  async function change(action: () => Promise<unknown>) {
    setError(false);
    try {
      await action();
      setOpen(false);
      onDone();
    } catch {
      setError(true);
    }
  }

  if (suspended) {
    return (
      <>
        <HoldButton
          tone="quiet"
          compact
          title="Quitar suspensión"
          hint="Mantén pulsado"
          onConfirm={() => void change(() => api.delete(`/admin/users/${userId}/suspend`))}
        />
        {error ? <ThemedText type="small" themeColor="textSecondary">No se ha podido. Inténtalo de nuevo.</ThemedText> : null}
      </>
    );
  }
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: Spacing.one }}>
        <ThemedText type="small" style={{ color: theme.danger }}>
          Suspender cuenta
        </ThemedText>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: Spacing.two }}>
      <Field label="Motivo (solo lo ves tú)" value={reason} onChangeText={setReason} maxLength={200} />
      {error ? <ThemedText type="small" themeColor="textSecondary">No se ha podido (¿es un administrador?). Inténtalo de nuevo.</ThemedText> : null}
      <HoldButton
        tone="danger"
        title="Suspender cuenta"
        hint="Mantén pulsado para suspender"
        disabled={reason.trim().length === 0}
        onConfirm={() => void change(() => api.post(`/admin/users/${userId}/suspend`, { reason: reason.trim() }))}
      />
      <Pressable onPress={() => setOpen(false)} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: Spacing.one }}>
        <ThemedText type="small" themeColor="textSecondary">
          Cancelar
        </ThemedText>
      </Pressable>
    </View>
  );
}

/** `past`: un mes ya cerrado. No se guarda qué plan tenía cada uno entonces: ni tope ni botones de plan. */
function UserCard({ user, past, onPlan, onChanged }: { user: AdminUser; past: boolean; onPlan: (plan: AiPlan) => void; onChanged: () => void }) {
  const theme = useTheme();
  const cap = past ? 0 : user.capTokens;
  const share = cap > 0 ? Math.min(1, user.totalTokens / cap) : 0;
  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <ThemedText type="smallBold">{user.name || user.email || 'Sin cuenta'}</ThemedText>
          {user.name && user.email ? (
            <ThemedText type="small" themeColor="textSecondary">
              {user.email}
            </ThemedText>
          ) : null}
        </View>
        {user.isAdmin ? (
          <ThemedText type="small" themeColor="textSecondary">
            Admin
          </ThemedText>
        ) : null}
      </View>

      {user.suspended ? (
        <ThemedText type="smallBold" style={{ color: theme.danger }}>
          Suspendida desde el {new Date(user.suspended.at).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' })} · {user.suspended.reason}
        </ThemedText>
      ) : null}
      {user.pendingDeletionAt ? (
        <ThemedText type="smallBold" style={{ color: theme.danger }}>
          Borrará su cuenta el {new Date(user.pendingDeletionAt).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}
        </ThemedText>
      ) : null}

      {cap > 0 ? (
        <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
          <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: share >= 1 ? theme.amber : theme.teal }]} />
        </View>
      ) : null}
      {/* Cuánto se usa de cada modelo, para poder hacer el baremo de gasto a final de mes. */}
      <ThemedText type="small">
        Haiku · {number(user.haiku?.tokens ?? 0)} tokens · {euros(user.haiku?.costEur ?? 0)}
      </ThemedText>
      <ThemedText type="small">
        Sonnet · {number(user.sonnet?.tokens ?? 0)} tokens · {euros(user.sonnet?.costEur ?? 0)}
      </ThemedText>
      <ThemedText type="smallBold">
        Total · {number(user.totalTokens)}
        {cap > 0 ? ` de ${number(cap)}` : ''} tokens · {euros(user.costEur)}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {user.calls} {user.calls === 1 ? 'llamada' : 'llamadas'}
      </ThemedText>
      {user.voiceChars > 0 || (!past && (user.voiceCapChars ?? 0) > 0) ? (
        <ThemedText type="small">
          Voz: {number(user.voiceChars ?? 0)}
          {!past && user.voiceCapChars > 0 ? ` de ${number(user.voiceCapChars)}` : ''} caracteres
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {user.lastUsedAt
          ? `Última vez: ${new Date(user.lastUsedAt).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' })}`
          : 'Sin uso este mes'}
      </ThemedText>

      {/* A un administrador no se le cambia el plan: siempre es Pro. */}
      {user.isAdmin || past ? null : (
        <View style={styles.plans}>
          {(user.plan === 'prueba' ? [...OFFERED_PLANS, 'prueba' as const] : OFFERED_PLANS).map((plan) => (
            <Chip key={plan} compact label={PLAN_LABEL[plan]} active={user.plan === plan} onPress={() => onPlan(plan)} />
          ))}
        </View>
      )}
      {/* No se suspende a un administrador, ni a quien ya no tiene cuenta, ni en un mes pasado. */}
      {user.isAdmin || past || !user.email ? null : <SuspendControl userId={user.userId} suspended={Boolean(user.suspended)} onDone={onChanged} />}
    </Card>
  );
}

/**
 * Códigos promocionales: quien canjea uno (en «Elige tu plan», solo en la web) pasa a Legacy, Pro gratis para siempre
 * con los topes de Pro. Aquí se crean, se ve cuántas veces se han usado y se desactivan.
 */
function CodesPanel() {
  const theme = useTheme();
  const [codes, setCodes] = useState<PromoCode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [maxUses, setMaxUses] = useState('10');
  const [expiresOn, setExpiresOn] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<PromoCode[]>('/admin/promo-codes')
      .then(setCodes)
      .catch(() => setError('No se han podido cargar los códigos.'));
  }, []);

  const uses = Number(maxUses);
  const validCode = /^[A-Z0-9-]{4,24}$/.test(code.trim().toUpperCase());
  const validDate = expiresOn.trim() === '' || /^\d{4}-\d{2}-\d{2}$/.test(expiresOn.trim());
  const canCreate = validCode && Number.isInteger(uses) && uses >= 1 && uses <= 1000 && validDate && !saving;

  async function create() {
    setSaving(true);
    setError(null);
    try {
      setCodes(
        await api.post<PromoCode[]>('/admin/promo-codes', {
          code: code.trim(),
          maxUses: uses,
          ...(expiresOn.trim() ? { expiresOn: expiresOn.trim() } : {}),
        }),
      );
      setCode('');
      setExpiresOn('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se ha podido crear.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(item: PromoCode) {
    try {
      setCodes(await api.patch<PromoCode[]>(`/admin/promo-codes/${item.id}`, { active: !item.active }));
    } catch {
      setError('No se ha podido cambiar.');
    }
  }

  return (
    <>
      <Card>
        <ThemedText type="smallBold">Nuevo código</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Quien lo canjee pasa a Legacy: Pro gratis para siempre, con los límites de Pro. Se canjea en «Elige tu plan» (solo en la web).
        </ThemedText>
        <Field label="Código" value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="AMIGOS2026" maxLength={24} autoCapitalize="characters" />
        <Field label="Cuántas personas lo pueden usar" value={maxUses} onChangeText={setMaxUses} keyboardType="number-pad" maxLength={4} />
        <Field label="Caduca (opcional, AAAA-MM-DD)" value={expiresOn} onChangeText={setExpiresOn} placeholder="2027-01-31" maxLength={10} />
        {error ? (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {error}
          </ThemedText>
        ) : null}
        <Button title="Crear código" onPress={() => void create()} disabled={!canCreate} loading={saving} />
      </Card>

      {codes === null ? (
        <ThemedText themeColor="textSecondary">Cargando…</ThemedText>
      ) : codes.length === 0 ? (
        <ThemedText themeColor="textSecondary">Todavía no hay ningún código.</ThemedText>
      ) : (
        codes.map((item) => {
          const full = item.uses >= item.maxUses;
          return (
            <Card key={item.id}>
              <View style={styles.header}>
                <ThemedText type="smallBold" style={[styles.headerText, !item.active && { color: theme.textSecondary }]}>
                  {item.code}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {item.uses} de {item.maxUses}
                </ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {!item.active
                  ? 'Desactivado'
                  : full
                    ? 'Agotado'
                    : item.expiresOn
                      ? `Válido hasta el ${new Date(`${item.expiresOn}T12:00:00`).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short', year: 'numeric' })}`
                      : 'Sin caducidad'}
              </ThemedText>
              <View style={styles.plans}>
                <Chip compact label={item.active ? 'Desactivar' : 'Activar'} active={false} onPress={() => void toggle(item)} />
              </View>
            </Card>
          );
        })
      )}
    </>
  );
}

/** «technique_partial_sets» → «technique partial sets». */
const codeLabel = (code: string) => code.replace(/[_:.-]+/g, ' ');

/**
 * Lo que la IA quiso hacer al diseñar entrenamientos y la app no pudo representar (una técnica solo en algunas series,
 * un tempo, un ejercicio que falta…), de más a menos frecuente. Sirve para decidir qué mejorar. No dice quién lo pidió.
 */
function SuggestionsPanel() {
  const [resolved, setResolved] = useState(false);
  // Las dos listas a la vez, para poder poner cuántas hay en cada pestaña.
  const [lists, setLists] = useState<{ open: AppSuggestion[]; resolved: AppSuggestion[] } | null>(null);
  const [error, setError] = useState(false);
  const items = lists ? (resolved ? lists.resolved : lists.open) : null;

  const load = useCallback(async () => {
    try {
      const [open, done] = await Promise.all([
        api.get<AppSuggestion[]>('/admin/suggestions'),
        api.get<AppSuggestion[]>('/admin/suggestions?resolved=1'),
      ]);
      setLists({ open, resolved: done });
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(item: AppSuggestion, status: SuggestionStatus) {
    try {
      await api.patch(`/admin/suggestions/${item.id}`, { status });
      await load();
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <View style={styles.plans}>
        <Chip compact label={`Pendientes ${lists?.open.length ?? ''}`.trim()} active={!resolved} onPress={() => setResolved(false)} />
        <Chip compact label={`Resueltas ${lists?.resolved.length ?? ''}`.trim()} active={resolved} onPress={() => setResolved(true)} />
      </View>
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          No se ha podido cargar.
        </ThemedText>
      ) : null}
      {items === null ? (
        <ThemedText themeColor="textSecondary">Cargando…</ThemedText>
      ) : items.length === 0 ? (
        <ThemedText themeColor="textSecondary">
          {resolved ? 'Todavía no has resuelto ninguna.' : 'Nada pendiente: la app ha podido con todo lo que ha pedido la IA.'}
        </ThemedText>
      ) : (
        items.map((item) => (
          <Card key={item.id}>
            <View style={styles.header}>
              <ThemedText type="smallBold" style={styles.headerText}>
                {codeLabel(item.code)}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                ×{item.count}
              </ThemedText>
            </View>
            {item.examples.length > 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                {item.examples[item.examples.length - 1]}
              </ThemedText>
            ) : null}
            <ThemedText type="small" themeColor="textSecondary">
              Última vez: {new Date(item.lastSeenAt).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' })}
            </ThemedText>
            <View style={styles.plans}>
              {item.status === 'open' ? (
                <>
                  <Chip compact label="Hecha" active={false} onPress={() => void setStatus(item, 'done')} />
                  <Chip compact label="Descartar" active={false} onPress={() => void setStatus(item, 'dismissed')} />
                </>
              ) : (
                <Chip compact label="Reabrir" active={false} onPress={() => void setStatus(item, 'open')} />
              )}
            </View>
          </Card>
        ))
      )}
    </>
  );
}

/**
 * «Admin» (solo administradores): quién usa la app y cuánta IA gasta cada uno, este mes o uno anterior, y el plan de
 * cada uno. Solo números: nunca se ven conversaciones ni datos de salud de nadie.
 */
function UsersPanel() {
  const theme = useTheme();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  // Lo que se pide (mes null = el actual). Es un objeto nuevo cada vez para que volver a tocar un mes que falló lo
  // reintente. Mientras llega el nuevo se sigue viendo el anterior.
  const [wanted, setWanted] = useState<{ month: string | null }>({ month: null });
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const next = await api.get<AdminOverview>(`/admin/users${wanted.month ? `?month=${wanted.month}` : ''}`);
      // Si ya se ha pedido otro mes, esta respuesta llega tarde.
      if (request !== latest.current) return;
      setData(next);
      setError(false);
    } catch {
      if (request === latest.current) setError(true);
    }
  }, [wanted]);
  useEffect(() => {
    void load();
  }, [load]);

  function selectMonth(next: string) {
    setWanted({ month: next === data?.months[0]?.month ? null : next });
    setPage(0);
  }

  async function setPlan(user: AdminUser, plan: AiPlan) {
    if (plan === user.plan) return;
    try {
      await api.patch(`/admin/users/${user.userId}/plan`, { plan });
      // Recarga el mes elegido AHORA (puede haber cambiado mientras se guardaba).
      setWanted((current) => ({ ...current }));
    } catch {
      setError(true);
    }
  }

  // Búsqueda por nombre o email (sin distinguir mayúsculas ni acentos) y páginas de PAGE_SIZE. El resumen de arriba cuenta a todos.
  const visible = useMemo(() => {
    const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const q = fold(query.trim());
    const all = data?.users ?? [];
    return q ? all.filter((u) => fold(`${u.name ?? ''} ${u.email ?? ''}`).includes(q)) : all;
  }, [data, query]);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);

  if (!data) {
    return (
      <ThemedText themeColor="textSecondary">{error ? 'No se ha podido cargar el panel.' : 'Cargando…'}</ThemedText>
    );
  }

  // Los meses vienen del más reciente al más antiguo.
  const index = data.months.findIndex((m) => m.month === data.month);
  const past = index > 0;
  const older = data.months[index + 1]?.month;
  const newer = past ? data.months[index - 1]?.month : undefined;

  return (
    <>
      {data.aiCreditSince ? (
        <Card>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            Sin saldo en Anthropic
          </ThemedText>
          <ThemedText type="small">
            Desde {new Date(data.aiCreditSince).toLocaleString(getLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} rechaza las llamadas y el entrenador no responde a nadie. Añade crédito en console.anthropic.com (Plans & Billing); este aviso se quita solo cuando vuelva a funcionar.
          </ThemedText>
        </Card>
      ) : null}
      <Card>
        <View style={styles.header}>
          <MonthArrow label="Mes anterior" direction="left" onPress={older ? () => selectMonth(older) : undefined} />
          <ThemedText type="smallBold">{capitalize(monthLabel(data.month))}</ThemedText>
          <MonthArrow label="Mes siguiente" direction="right" onPress={newer ? () => selectMonth(newer) : undefined} />
        </View>
        <ThemedText type="subtitle">{euros(data.totals.costEur)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {number(data.totals.totalTokens)} tokens · {number(data.totals.calls)} llamadas · {data.totals.users}{' '}
          {data.totals.users === 1 ? 'usuario' : 'usuarios'}
          {past ? ' con uso' : ''}. Coste estimado: el real está en la factura de Anthropic.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Haiku: {number(data.totals.haiku?.tokens ?? 0)} tokens · {euros(data.totals.haiku?.costEur ?? 0)} · Sonnet:{' '}
          {number(data.totals.sonnet?.tokens ?? 0)} tokens · {euros(data.totals.sonnet?.costEur ?? 0)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Voz: {number(data.totals.voiceChars ?? 0)} de {number(data.voiceCapChars ?? 0)} caracteres gratis.
        </ThemedText>
      </Card>
      {data.months.length > 1 ? <MonthHistory data={data} onSelect={selectMonth} /> : null}
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          No se ha podido actualizar. Inténtalo de nuevo.
        </ThemedText>
      ) : null}
      <Field
        placeholder="Buscar por nombre o email"
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setPage(0);
        }}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {visible.length === 0 ? (
        <ThemedText themeColor="textSecondary">Ningún usuario coincide.</ThemedText>
      ) : (
        visible
          .slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
          .map((user) => (
            <UserCard
              key={user.userId}
              user={user}
              past={past}
              onPlan={(plan) => void setPlan(user, plan)}
              onChanged={() => setWanted((current) => ({ ...current }))}
            />
          ))
      )}
      {pages > 1 ? (
        <View style={styles.pager}>
          <View style={current === 0 ? styles.off : undefined} pointerEvents={current === 0 ? 'none' : 'auto'}>
            <Chip label="‹ Anterior" active={false} onPress={() => setPage(current - 1)} />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {current + 1} de {pages} · {visible.length} usuarios
          </ThemedText>
          <View style={current >= pages - 1 ? styles.off : undefined} pointerEvents={current >= pages - 1 ? 'none' : 'auto'}>
            <Chip label="Siguiente ›" active={false} onPress={() => setPage(current + 1)} />
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  broadcast: { minHeight: 80, textAlignVertical: 'top' },
  talk: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  talkText: { flex: 1 },
  talkUnread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  headerText: { flex: 1, gap: Spacing.half },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  off: { opacity: 0.35 },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  monthRow: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.two, borderRadius: Spacing.two, gap: Spacing.half },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  plans: { flexDirection: 'row', gap: Spacing.two },
  // Las pestañas de Admin pasan a la línea de abajo si no caben.
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  photo: { width: '100%', aspectRatio: 1, maxWidth: 320, alignSelf: 'center', borderRadius: Spacing.three },
});

/** Fotos de perfil por validar: aprobar la deja a la vista de los amigos; rechazarla avisa a la persona. */
function PhotosPanel({ photos, reload }: { photos: PendingPhoto[] | null; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);

  async function decide(photo: PendingPhoto, action: 'approve' | 'reject') {
    setBusy(photo.id);
    setError(false);
    try {
      await api.post(`/admin/photos/${photo.id}/${action}`, { key: photo.key });
      await reload();
    } catch {
      setError(true);
      await reload();
    } finally {
      setBusy(null);
    }
  }

  if (photos === null) return <ThemedText themeColor="textSecondary">Cargando…</ThemedText>;
  return (
    <>
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          No se ha podido. Puede que esa foto ya no estuviera pendiente.
        </ThemedText>
      ) : null}
      {photos.length === 0 ? <ThemedText themeColor="textSecondary">No hay fotos por validar.</ThemedText> : null}
      {photos.map((photo) => (
        <Card key={photo.id}>
          <ThemedText type="smallBold">@{photo.username}</ThemedText>
          <Image accessibilityLabel={`Foto de ${photo.username}`} source={{ uri: photo.url }} style={styles.photo} resizeMode="cover" />
          <ThemedText type="small" themeColor="textSecondary">
            Subida el {new Date(photo.uploadedAt).toLocaleString(getLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </ThemedText>
          <View style={styles.plans}>
            <Chip compact label="Aprobar" active onPress={() => (busy ? undefined : void decide(photo, 'approve'))} />
            <Chip compact label="Rechazar" active={false} onPress={() => (busy ? undefined : void decide(photo, 'reject'))} />
          </View>
        </Card>
      ))}
    </>
  );
}

/** El panel de administración: usuarios y gasto de IA, las sugerencias de mejora de la app y las fotos por validar. */
/** Mensajes reportados por los usuarios: se ve quién, a quién, por qué, el mensaje y lo anterior. */
function ReportsPanel({ reports, reload }: { reports: AdminReport[] | null; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);

  async function decide(report: AdminReport, status: 'done' | 'dismissed') {
    setBusy(report.id);
    setError(false);
    try {
      await api.patch(`/admin/reports/${report.id}`, { status });
    } catch {
      setError(true);
    } finally {
      await reload();
      setBusy(null);
    }
  }

  if (reports === null) return <ThemedText themeColor="textSecondary">Cargando…</ThemedText>;
  return (
    <>
      {error ? (
        <ThemedText type="small" themeColor="textSecondary">
          No se ha podido. Inténtalo de nuevo.
        </ThemedText>
      ) : null}
      {reports.length === 0 ? <ThemedText themeColor="textSecondary">No hay reportes por revisar.</ThemedText> : null}
      {reports.map((report) => (
        <Card key={report.id}>
          <ThemedText type="smallBold">
            @{report.reporter} reporta a @{report.reported}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {REPORT_REASON_LABEL[report.reason]} · {new Date(report.createdAt).toLocaleString(getLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </ThemedText>
          {report.context.map((line, i) => (
            <ThemedText key={i} type="small" themeColor="textSecondary">
              {line.who === 'reporter' ? `@${report.reporter}` : `@${report.reported}`}: {line.text}
            </ThemedText>
          ))}
          {report.imageUrl ? <Image accessibilityLabel="Foto reportada" source={{ uri: report.imageUrl }} style={styles.photo} resizeMode="cover" /> : null}
          <ThemedText>
            <ThemedText type="smallBold">@{report.reported}: </ThemedText>
            {report.text || (report.imageUrl ? '(foto)' : '')}
          </ThemedText>
          <View style={styles.plans}>
            <Chip compact label="Revisada" active onPress={() => (busy ? undefined : void decide(report, 'done'))} />
            <Chip compact label="Descartar" active={false} onPress={() => (busy ? undefined : void decide(report, 'dismissed'))} />
          </View>
          <SuspendControl userId={report.reportedUserId} suspended={false} initialReason={`Reporte: ${REPORT_REASON_LABEL[report.reason]}`} onDone={() => void reload()} />
        </Card>
      ))}
    </>
  );
}

/** La bandeja de «Horyzon Admin»: escribir a todos y contestar a quien escribe. */
function InboxPanel({ inbox, reload }: { inbox: FriendsOverview | null; reload: () => Promise<void> }) {
  const theme = useTheme();
  const router = useRouter();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Reintentar el mismo texto usa el mismo identificador: a quien ya le llegó no le llega dos veces.
  const attempt = useRef<{ text: string; clientId: string } | null>(null);

  async function broadcast() {
    if (!text.trim() || sending) return;
    setSending(true);
    setNotice(null);
    try {
      if (attempt.current?.text !== text.trim()) {
        attempt.current = { text: text.trim(), clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` };
      }
      const { sent } = await api.post<{ sent: number }>('/admin/inbox/broadcast', attempt.current);
      attempt.current = null;
      setText('');
      setNotice(sent === 1 ? 'Enviándose a 1 persona.' : `Enviándose a ${sent} personas.`);
      await reload();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'No se ha podido enviar');
    } finally {
      setSending(false);
    }
  }

  if (!inbox) return <ThemedText themeColor="textSecondary">Cargando…</ThemedText>;
  // Primero las que tienen algo sin leer y las más recientes; las vacías, al final.
  const talks = [...inbox.friends].sort(
    (a, b) => b.unread - a.unread || (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? '') || a.username.localeCompare(b.username),
  );
  return (
    <>
      <Card>
        <ThemedText type="smallBold">Escribir a todos</ThemedText>
        <Field placeholder="Mensaje para todos…" value={text} onChangeText={setText} multiline maxLength={1000} style={styles.broadcast} />
        {/* Mantener pulsado: un mensaje a todos no se puede retirar. */}
        <HoldButton
          title="Mantén pulsado para enviar"
          hint="Mantén pulsado"
          disabled={!text.trim()}
          loading={sending}
          onConfirm={() => void broadcast()}
        />
        {notice ? <ThemedText type="small">{notice}</ThemedText> : null}
      </Card>
      {talks.length === 0 ? <ThemedText themeColor="textSecondary">Todavía no hay nadie con nombre de usuario.</ThemedText> : null}
      {talks.map((person) => (
        <Pressable
          key={person.id}
          accessibilityRole="button"
          accessibilityLabel={`Escribir a ${person.username}`}
          onPress={() => router.push({ pathname: '/chat/[id]', params: { id: person.id, inbox: '1' } })}>
          <Card style={styles.talk}>
            <Avatar name={person.username} />
            <View style={styles.talkText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                @{person.username}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {person.last ? `${person.last.mine ? 'Tú: ' : ''}${person.last.text}` : 'Sin mensajes'}
              </ThemedText>
            </View>
            {person.unread > 0 ? (
              <View style={[styles.talkUnread, { backgroundColor: theme.primary }]}>
                <ThemedText type="small" style={{ color: theme.onPrimary }}>
                  {person.unread}
                </ThemedText>
              </View>
            ) : null}
          </Card>
        </Pressable>
      ))}
    </>
  );
}

export function AdminSection() {
  const [view, setView] = useState<'usuarios' | 'codigos' | 'mensajes' | 'sugerencias' | 'fotos' | 'denuncias'>('usuarios');
  const [inbox, setInbox] = useState<FriendsOverview | null>(null);
  const loadInbox = useCallback(async () => {
    try {
      setInbox(await api.get<FriendsOverview>('/admin/inbox'));
    } catch {
      // Se vuelve a intentar en la siguiente vuelta.
    }
  }, []);
  const unread = inbox?.friends.reduce((total, f) => total + f.unread, 0) ?? 0;
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const loadReports = useCallback(async () => {
    try {
      setReports(await api.get<AdminReport[]>('/admin/reports'));
    } catch {
      setReports((current) => current ?? []);
    }
  }, []);
  // Las fotos se cargan desde el principio para poner cuántas hay por validar al lado de la pestaña.
  const [photos, setPhotos] = useState<PendingPhoto[] | null>(null);
  const loadPhotos = useCallback(async () => {
    try {
      setPhotos(await api.get<PendingPhoto[]>('/admin/photos'));
    } catch {
      setPhotos((current) => current ?? []);
    }
  }, []);
  // Mientras se tiene abierto Admin, se mira cada 30 s si hay fotos nuevas (sin avisos en directo; más adelante, si hace falta).
  useEffect(() => {
    void loadPhotos();
    void loadReports();
    void loadInbox();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void loadPhotos();
        void loadReports();
        void loadInbox();
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadPhotos, loadReports, loadInbox]);
  return (
    <>
      <View style={styles.tabs}>
        <Chip compact label="Usuarios" active={view === 'usuarios'} onPress={() => setView('usuarios')} />
        <Chip compact label="Códigos" active={view === 'codigos'} onPress={() => setView('codigos')} />
        <Chip compact label={`Mensajes${unread ? ` ${unread}` : ''}`} active={view === 'mensajes'} onPress={() => setView('mensajes')} />
        <Chip compact label="Sugerencias" active={view === 'sugerencias'} onPress={() => setView('sugerencias')} />
        <Chip compact label={`Fotos${photos ? ` ${photos.length}` : ''}`} active={view === 'fotos'} onPress={() => setView('fotos')} />
        <Chip compact label={`Reportes${reports ? ` ${reports.length}` : ''}`} active={view === 'denuncias'} onPress={() => setView('denuncias')} />
      </View>
      {view === 'usuarios' ? (
        <UsersPanel />
      ) : view === 'codigos' ? (
        <CodesPanel />
      ) : view === 'mensajes' ? (
        <InboxPanel inbox={inbox} reload={loadInbox} />
      ) : view === 'sugerencias' ? (
        <SuggestionsPanel />
      ) : view === 'fotos' ? (
        <PhotosPanel photos={photos} reload={loadPhotos} />
      ) : (
        <ReportsPanel reports={reports} reload={loadReports} />
      )}
    </>
  );
}
