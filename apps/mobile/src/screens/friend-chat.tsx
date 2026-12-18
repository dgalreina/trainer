'use no memo';

import { MAX_FRIEND_MESSAGE, type FriendEntry, type FriendsOverview, type FriendMessage, type FriendReceipts, type OpenedOnce, type ReportReason } from '@trainer/shared';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { FadingScroll } from '@/components/fading-scroll';
import { GLASS } from '@/components/glass';
import { BACK_BUTTON_SIZE } from '@/components/back-button';
import { useKeyboardInset } from '@/components/coach/coach-layout';
import { LongPressView } from '@/components/long-press-view';
import { Button } from '@/components/form';
import { MessageMenu } from '@/components/message-menu';
import { Sheet } from '@/components/sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useKeepKeyboard } from '@/hooks/use-keep-keyboard';
import { useVisualViewport } from '@/hooks/use-visual-viewport';
import { useTheme } from '@/hooks/use-theme';
import { ApiError, api } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { chatPhoto, photoSupported, pickFile, type ChatPhoto } from '@/lib/photo';
import { useFriends } from '@/lib/friends';
import { getLocale } from '@/lib/language';
import { tr, useT } from '@/i18n';

/** Con el chat abierto, cada cuánto se mira si hay mensajes nuevos (ms). */
const POLL_MS = 3000;
/** A menos de esto (px) del final se considera que se está abajo: los mensajes nuevos bajan solos. */
const AT_END_PX = 80;
const INPUT_MIN_HEIGHT = 44;
/** Lo que ocupa la cabecera flotante, para que los primeros mensajes no queden debajo. */
const HEADER_SPACE = 60;
const OVERLAP_MS = 5000;
/** Los que manda el servidor de una vez. */
const PAGE_MESSAGES = 100;
const INPUT_MAX_HEIGHT = 130;

/** enviado (1 tick), recibido (2 grises) o leído (2 de color). */
type TickStatus = 'sent' | 'delivered' | 'read';

function statusOf(message: FriendMessage, receipts: FriendReceipts | null): TickStatus {
  const at = Date.parse(message.createdAt);
  if (receipts?.readAt && Date.parse(receipts.readAt) >= at) return 'read';
  if (receipts?.deliveredAt && Date.parse(receipts.deliveredAt) >= at) return 'delivered';
  return 'sent';
}

/** Tras el último movimiento de la pantalla, lo que se espera para volver a enseñar la cabecera (ms). */
const SETTLE_MS = 350;

/**
 * Safari avisa tarde de cuánto ha desplazado la página al salir o esconderse el teclado: si la cabecera intentara seguirlo,
 * se la vería subir y saltar. Así que mientras se mueve se esconde, y vuelve cuando la pantalla se queda quieta.
 */
function useHiddenWhileMoving(): Animated.Value {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    // Solo donde hay teclado en pantalla: en el ordenador no se mueve nada.
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const moved = () => {
      opacity.stopAnimation();
      opacity.setValue(0);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: false }).start(), SETTLE_MS);
    };
    // El foco avisa antes de que la pantalla empiece a moverse; `visualViewport`, mientras se mueve.
    const focus = (e: FocusEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) moved();
    };
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', focus);
    window.visualViewport?.addEventListener('resize', moved);
    window.visualViewport?.addEventListener('scroll', moved);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', focus);
      window.visualViewport?.removeEventListener('resize', moved);
      window.visualViewport?.removeEventListener('scroll', moved);
    };
  }, [opacity]);
  return opacity;
}

/** La cabecera del chat: tres piezas de cristal que flotan sobre la conversación (atrás, quién es y, si toca, silenciar). */
function FloatingHeader({ top, name, photoUrl, official, onBack, right }: { top: number; name?: string; photoUrl?: string | null; official?: boolean; onBack: () => void; right?: ReactNode }) {
  const t = useT();
  const theme = useTheme();
  const opacity = useHiddenWhileMoving();
  const glass = [styles.floatingChip, GLASS, { backgroundColor: theme.chatGlass, borderColor: theme.chatGlassEdge }];
  return (
    <Animated.View pointerEvents="box-none" style={[styles.floating, { top, opacity }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.friendChat.back} onPress={onBack} hitSlop={6} style={[glass, styles.floatingBack]}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
          <Path d="M14.5 5.5L8 12l6.5 6.5" stroke={theme.primaryText} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      {/* La foto (o la inicial) va suelta, sin fondo, y a su derecha el nombre. */}
      <View style={styles.floatingWho}>
        {/* La foto o la inicial, en un círculo con el mismo filo y relieve que los demás chips (y con fondo, para que el texto no se cuele). */}
        <View style={[glass, styles.floatingBack, { backgroundColor: theme.background }]}>
          <Avatar name={name ?? '?'} photoUrl={photoUrl} official={official} size={40} plain />
        </View>
        <View style={[glass, styles.floatingName]}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {name ? (official ? name : `@${name}`) : 'Chat'}
          </ThemedText>
        </View>
      </View>
      {right ? <View style={[glass, styles.floatingBack]}>{right}</View> : <View style={styles.floatingSpace} />}
    </Animated.View>
  );
}

/** La foto de un solo vistazo en el chat: tapada hasta abrirla; después, «abierta». */
function OnceCard({ mine, opened, onOpen }: { mine: boolean; opened: boolean; onOpen: () => void }) {
  const t = useT();
  const theme = useTheme();
  const tappable = !mine && !opened;
  return (
    <Pressable
      accessibilityRole={tappable ? 'button' : undefined}
      accessibilityLabel={tappable ? t.friendChat.openTheViewOnce : t.friendChat.viewOncePhoto}
      disabled={!tappable}
      onPress={onOpen}
      style={[styles.onceCard, { backgroundColor: 'rgba(255,255,255,0.5)' }]}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Path d="M12 4a8 8 0 100 16 8 8 0 000-16z" stroke={theme.text} strokeWidth={1.8} strokeDasharray="3 3" />
        <Path d="M11 9.5l1.5-1v7" stroke={theme.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <View style={styles.onceCardText}>
        <ThemedText type="smallBold">{opened ? t.friendChat.photoOpened : t.friendChat.viewOncePhoto}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {opened ? t.friendChat.itHasAlreadyBeen : mine ? t.friendChat.notOpened : t.friendChat.tapToViewIt}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function Ticks({ status }: { status: TickStatus }) {
  const t = useT();
  const theme = useTheme();
  // Leído: blanco, sin meter otro color sobre el salmón; enviado y recibido: el tono oscuro de la hora, suave.
  const read = status === 'read';
  const color = read ? theme.light : theme.onPrimary;
  const opacity = read ? 1 : 0.45;
  return (
    <Svg width={status === 'sent' ? 13 : 18} height={12} viewBox={status === 'sent' ? '0 0 13 12' : '0 0 18 12'} fill="none" accessibilityLabel={read ? t.friendChat.read : status === 'delivered' ? tr().friendChat.delivered : tr().friendChat.sent}>
      {status === 'sent' ? (
        <Path d="M2 6.5l3 3L11 2.5" stroke={color} strokeOpacity={opacity} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <>
          <Path d="M1.5 6.5l3 3L10.5 2.5" stroke={color} strokeOpacity={opacity} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M7.5 8.5l1 1L16 2.5" stroke={color} strokeOpacity={opacity} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });

function dayOf(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return tr().friendChat.today;
  today.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return tr().friendChat.yesterday;
  return date.toLocaleDateString(getLocale(), { day: 'numeric', month: 'long' });
}

const merge = (old: FriendMessage[], next: FriendMessage[]) => {
  const known = new Set(old.map((m) => m.id));
  const fresh = next.filter((m) => !known.has(m.id));
  // Sin novedades se deja la misma lista: no se repinta.
  return fresh.length === 0 ? old : [...old, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

/** El chat con un amigo: solo texto. En salmón, para no confundirlo con el del entrenador. */
export function FriendChatScreen() {
  const t = useT();
  // Con `inbox`, es el administrador contestando como la cuenta oficial.
  const { id, inbox } = useLocalSearchParams<{ id: string; inbox?: string }>();
  const base = inbox ? `/admin/inbox/${id}` : `/friends/${id}`;
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset(true);
  // En iPhone, al salir el teclado lo visible se desplaza hacia arriba y la cabecera (flecha, foto y nombre) se perdía:
  // el chat se coloca exactamente en la parte visible, así la cabecera siempre está arriba del todo.
  const viewport = useVisualViewport();
  const viewportTop = viewport?.top ?? 0;
  // El cuadro de texto flota sobre la conversación (que acaba donde empieza el teclado): se mide para dejarle sitio.
  const [dockHeight, setDockHeight] = useState(60);
  const dockGap = keyboard > 0 ? Spacing.two : insets.bottom + Spacing.three;
  const { overview: mine, reload, block, setMuted } = useFriends();
  const [inboxOverview, setInboxOverview] = useState<FriendsOverview | null>(null);
  useEffect(() => {
    if (inbox) api.get<FriendsOverview>('/admin/inbox').then(setInboxOverview).catch(() => undefined);
  }, [inbox]);
  const overview = inbox ? inboxOverview : mine;
  const friend = overview?.friends.find((f) => f.id === id);
  const friendName = friend ? (friend.official ? friend.username : `@${friend.username}`) : null;

  const [messages, setMessages] = useState<FriendMessage[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // El cuadro crece con lo escrito hasta unas cinco líneas; al vaciarlo vuelve a una.
  const [inputHeight, setInputHeight] = useState(INPUT_MIN_HEIGHT);
  useEffect(() => {
    if (draft === '') setInputHeight(INPUT_MIN_HEIGHT);
  }, [draft]);
  const [error, setError] = useState<string | null>(null);
  /** Ya no son amigos (le ha eliminado o bloqueado): no se puede ver ni escribir. */
  const [closed, setClosed] = useState(false);
  /** Hasta cuándo ha recibido y leído mis mensajes la otra persona (los ticks). */
  const [receipts, setReceipts] = useState<FriendReceipts | null>(null);
  /** La foto elegida, enseñada antes de enviarla; y la que se está viendo a pantalla completa. */
  const [picked, setPicked] = useState<ChatPhoto | null>(null);
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  // Mantener pulsado una foto abre el menú: el toque que sigue no debe abrir además la foto a pantalla completa.
  const menuOpenedAt = useRef(0);
  /** Foto de un solo vistazo: marcarla al enviar, y la que se está viendo ahora (una sola vez). */
  const [viewOnce, setViewOnce] = useState(false);
  const [once, setOnce] = useState<{ message: FriendMessage; photo: OpenedOnce } | null>(null);
  const [reported, setReported] = useState(false);
  /** El mensaje sobre el que se ha abierto el menú (mantener pulsado). */
  const [menuFor, setMenuFor] = useState<FriendMessage | null>(null);
  /** El mensaje al que se está respondiendo: sale citado sobre el cuadro de texto y al enviar. */
  const [replyingTo, setReplyingTo] = useState<FriendMessage | null>(null);
  /** Un aviso breve («Copiado», «Enviado a @…»). */
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = (text: string, undo?: () => void) => {
    setNotice({ text, undo });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    // Con «Deshacer» se deja más tiempo.
    noticeTimer.current = setTimeout(() => setNotice(null), undo ? 6000 : 2500);
  };
  useEffect(() => () => void (noticeTimer.current && clearTimeout(noticeTimer.current)), []);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const newest = useRef<string | null>(null);
  const loading = useRef(false);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      for (;;) {
        // Se pide con unos segundos de solape: un mensaje que se guarde un instante tarde no se pierde (los repetidos
        // los quita `merge`).
        const after = newest.current ? `?after=${encodeURIComponent(new Date(Date.parse(newest.current) - OVERLAP_MS).toISOString())}` : '';
        const next = await api.get<FriendMessage[]>(`${base}/messages${after}`);
        const last = next[next.length - 1]?.createdAt;
        const advanced = Boolean(last) && last !== newest.current;
        if (last) newest.current = last;
        setMessages((old) => merge(old ?? [], next));
        // Una página llena: quedan más (por ejemplo, al volver tras un buen rato).
        if (!after || next.length < PAGE_MESSAGES || !advanced) break;
      }
      setClosed(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setClosed(true);
    } finally {
      loading.current = false;
    }
  }, [base]);

  // Solo con esta pantalla delante: tapada por otra, daría por leído lo que no se está viendo.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    void load();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) void load();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [load, focused]);

  // Los ticks se miran a la vez que los mensajes nuevos.
  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    const look = () =>
      api
        .get<FriendReceipts>(`${base}/receipts`)
        .then((next) => !cancelled && setReceipts((old) => (old && old.deliveredAt === next.deliveredAt && old.readAt === next.readAt && (old.opened ?? []).join() === (next.opened ?? []).join() ? old : next)))
        .catch(() => undefined);
    void look();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) void look();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [base, focused]);

  // Al salir, la lista de amigos ya no debe enseñar como nuevo lo que se ha leído.
  useEffect(() => () => void reload(), [reload]);

  const keepKeyboard = useKeepKeyboard();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const atEnd = useRef(true);
  const shown = useRef(false);

  /** El envío en curso o fallido: reintentar el mismo texto usa el mismo identificador y no se publica dos veces. */
  const pending = useRef<{ text: string; clientId: string; replyTo?: string } | null>(null);

  /** Elegir una foto (o hacerla): se reduce y se enseña antes de enviarla. */
  async function choosePhoto() {
    setError(null);
    try {
      const file = await pickFile();
      if (!file) return;
      setPicked(await chatPhoto(file));
    } catch (e) {
      flash(e instanceof Error ? e.message : t.friendChat.couldnTOpenThe);
    }
  }

  async function sendPhoto() {
    if (!picked || sendingPhoto) return;
    setSendingPhoto(true);
    try {
      // La foto va sola, sin texto: lo que haya escrito en el cuadro no se toca.
      const message = await api.post<FriendMessage>(`${base}/images`, {
        image: picked.image,
        clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        ...(replyingTo ? { replyTo: replyingTo.id } : {}),
        ...(viewOnce ? { viewOnce: true } : {}),
      });
      atEnd.current = true;
      setMessages((old) => merge(old ?? [], [message]));
      setPicked(null);
      setViewOnce(false);
      setReplyingTo(null);
    } catch (e) {
      setPicked(null);
      flash(e instanceof Error ? e.message : t.friendChat.couldnTSendThe);
    } finally {
      setSendingPhoto(false);
    }
  }

  /** Abrir una foto de un solo vistazo: se ve a pantalla completa y, al cerrarla, desaparece. */
  async function openOnce(message: FriendMessage) {
    try {
      const photo = await api.post<OpenedOnce>(`${base}/messages/${message.id}/open`, {});
      setReported(false);
      setOnce({ message, photo });
      // Ya figura como abierta.
      setMessages((old) => (old ?? []).map((m) => (m.id === message.id && m.image ? { ...m, image: { ...m.image, opened: true } } : m)));
    } catch (e) {
      flash(e instanceof ApiError && e.status === 404 ? t.friendChat.thatPhotoHasAlready : t.friendChat.couldnTOpenThe);
      setMessages((old) => (old ?? []).map((m) => (m.id === message.id && m.image ? { ...m, image: { ...m.image, opened: true } } : m)));
    }
  }

  /** «Eliminar para mí»: deja de verse aquí (la otra persona lo sigue viendo) y se puede deshacer unos segundos. */
  async function removeMessage(message: FriendMessage) {
    setMenuFor(null);
    setReplyingTo((current) => (current?.id === message.id ? null : current));
    try {
      await api.delete(`${base}/messages/${message.id}`);
      setMessages((old) => (old ?? []).filter((m) => m.id !== message.id));
      flash(t.friendChat.messageDeleted, () => {
        setNotice(null);
        api
          .post(`${base}/messages/${message.id}/restore`, {})
          .then(() => setMessages((old) => merge(old ?? [], [message])))
          .catch(() => flash(t.friendChat.couldnTUndoIt));
      });
    } catch (e) {
      flash(e instanceof Error ? e.message : t.friendChat.couldnTDeleteIt);
    }
  }

  /** «Reportar»: se lo manda al administrador con un poco de contexto. Devuelve si se ha podido. */
  async function reportMessage(message: FriendMessage, reason: ReportReason): Promise<boolean> {
    try {
      await api.post(`${base}/messages/${message.id}/report`, { reason });
      return true;
    } catch (e) {
      setMenuFor(null);
      flash(e instanceof Error ? e.message : t.friendChat.couldnTSendThe2);
      return false;
    }
  }

  /** Tras reportar: bloquear a esa persona (se rompe la amistad y el chat se cierra). */
  async function blockFriend() {
    setMenuFor(null);
    try {
      await block(id);
      router.replace('/amigos');
    } catch (e) {
      flash(e instanceof Error ? e.message : t.friendChat.couldnTBlock);
    }
  }

  /** «Reenviar»: el mismo texto, como mensaje nuevo, a otro amigo. */
  async function forward(message: FriendMessage, to: FriendEntry) {
    setMenuFor(null);
    try {
      await api.post<FriendMessage>(`/friends/${to.id}/messages`, {
        text: message.text,
        clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      });
      flash(t.friendChat.sentTo(to.official ? to.username : `@${to.username}`));
    } catch (e) {
      flash(e instanceof Error ? e.message : t.friendChat.couldnTForwardIt);
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      if (pending.current?.text !== text || pending.current?.replyTo !== replyingTo?.id) {
        pending.current = { text, clientId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, ...(replyingTo ? { replyTo: replyingTo.id } : {}) };
      }
      const message = await api.post<FriendMessage>(`${base}/messages`, pending.current);
      pending.current = null;
      atEnd.current = true;
      // Si mientras tanto ha empezado a escribir otro, no se le borra.
      setDraft((current) => (current.trim() === text ? '' : current));
      setReplyingTo(null);
      setMessages((old) => merge(old ?? [], [message]));
    } catch (e) {
      // Lo escrito se queda en el cuadro para volver a intentarlo.
      setError(e instanceof Error ? e.message : t.friendChat.couldnTSendIt);
    } finally {
      setSending(false);
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace(inbox ? '/yo' : '/amigos'));

  return (
    <ThemedView style={styles.root}>
      <FloatingHeader
        top={viewportTop + insets.top + Spacing.one}
        name={friend?.username}
        photoUrl={friend?.photoUrl}
        official={friend?.official}
        onBack={back}
        // La conversación del equipo no se bloquea, pero sí se silencia.
        right={
          friend?.official ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={friend.muted ? t.friendChat.turnOnNotifications : tr().friendChat.mute}
            onPress={() => void setMuted(id, !friend.muted).then(() => flash(friend.muted ? t.friendChat.notificationsOn : t.friendChat.mutedYouWonT))}
            hitSlop={6}
            style={styles.bell}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <Path d="M6 17V11a6 6 0 1112 0v6l1.5 1.5h-15L6 17zM10 21h4" stroke={theme.textSecondary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
              {friend.muted ? <Path d="M4 4l16 16" stroke={theme.textSecondary} strokeWidth={1.8} strokeLinecap="round" /> : null}
            </Svg>
          </Pressable>
          ) : undefined
        }
      />
      <View style={styles.column}>
        {/* Como en el chat con el entrenador: el texto se desvanece suavemente arriba y queda un margen antes del cuadro de texto. */}
        <FadingScroll
          mask
          fadeBottom={false}
          fadeTop={insets.top + HEADER_SPACE + Spacing.four}
          scrollRef={scroller}
          containerStyle={[styles.messagesBox, { marginTop: viewportTop, marginBottom: keyboard }]}
          style={styles.list}
          contentContainerStyle={[styles.messages, { paddingTop: insets.top + HEADER_SPACE, paddingBottom: dockHeight + dockGap + Spacing.three }]}
          underlay={dockHeight + dockGap}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={100}
          onScroll={({ nativeEvent: e }) => {
            atEnd.current = e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < AT_END_PX;
          }}
          onLayout={() => atEnd.current && scroller.current?.scrollToEnd({ animated: false })}
          onContentSizeChange={() => {
            if (!atEnd.current) return;
            // La primera vez sale ya abajo; después, los nuevos bajan con animación.
            scroller.current?.scrollToEnd({ animated: shown.current });
            shown.current = Boolean(messages?.length);
          }}>
          {messages?.length === 0 && !closed ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
              {t.friendChat.youHavenTWritten}
            </ThemedText>
          ) : null}
          {(closed ? [] : (messages ?? [])).map((message, i, all) => (
            <View key={message.id} style={styles.item}>
              {i === 0 || dayOf(all[i - 1].createdAt) !== dayOf(message.createdAt) ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                  {dayOf(message.createdAt)}
                </ThemedText>
              ) : null}
              <LongPressView
                accessibilityLabel={t.friendChat.holdToSeeThe}
                onLongPress={() => {
                  menuOpenedAt.current = Date.now();
                  setMenuFor(message);
                }}
                style={message.mine ? styles.wrapMine : styles.wrapTheirs}>
                <View
                  style={[
                    styles.bubble,
                    message.mine
                      ? { backgroundColor: theme.primary, borderBottomRightRadius: Spacing.one }
                      : { backgroundColor: theme.butter, borderBottomLeftRadius: Spacing.one },
                  ]}>
                  {message.replyTo ? (
                    <View style={[styles.quote, { borderLeftColor: message.replyTo.mine ? theme.primary : theme.butterEdge, backgroundColor: message.mine ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.6)' }]}>
                      <ThemedText type="smallBold" numberOfLines={1} style={message.mine ? { color: theme.onPrimary } : undefined}>
                        {message.replyTo.mine ? t.friendChat.you : (friendName ?? tr().friendChat.messageLabel)}
                      </ThemedText>
                      <ThemedText type="small" numberOfLines={2} style={message.mine ? { color: theme.onPrimary } : undefined} themeColor={message.replyTo.text ? undefined : 'textSecondary'}>
                        {message.replyTo.text ?? t.friendChat.messageNotAvailable}
                      </ThemedText>
                    </View>
                  ) : null}
                  {message.image?.viewOnce ? (
                    <OnceCard
                      mine={message.mine}
                      opened={Boolean(message.image.opened) || Boolean(receipts?.opened?.includes(message.id))}
                      onOpen={() => {
                        if (Date.now() - menuOpenedAt.current < 900) return;
                        void openOnce(message);
                      }}
                    />
                  ) : message.image ? (
                    message.image.expired || !message.image.url ? (
                      <View style={[styles.expired, { backgroundColor: 'rgba(255,255,255,0.5)' }]}>
                        <ThemedText type="small" themeColor="textSecondary">
                          {t.friendChat.photoExpired}
                        </ThemedText>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="imagebutton"
                        accessibilityLabel={t.friendChat.viewThePhoto}
                        onPress={() => {
                          if (Date.now() - menuOpenedAt.current < 900) return;
                          setViewing(message.image?.url ?? null);
                        }}>
                        <Image
                          source={{ uri: message.image.url }}
                          resizeMode="cover"
                          style={[styles.photo, { aspectRatio: message.image.width && message.image.height ? message.image.width / message.image.height : 1 }]}
                        />
                      </Pressable>
                    )
                  ) : null}
                  {message.text ? <ThemedText style={message.mine ? { color: theme.onPrimary } : undefined}>{message.text}</ThemedText> : null}
                  <View style={styles.timeRow}>
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={[styles.time, message.mine ? { color: theme.onPrimary, opacity: 0.6 } : null]}>
                      {timeOf(message.createdAt)}
                    </ThemedText>
                    {message.mine ? <Ticks status={statusOf(message, receipts)} /> : null}
                  </View>
                </View>
              </LongPressView>
            </View>
          ))}
          {closed ? (
            <ThemedText themeColor="textSecondary" style={styles.centered}>
              {t.friendChat.youCanNoLonger}
            </ThemedText>
          ) : null}
        </FadingScroll>

        {/* Lo de abajo flota sobre la conversación, que pasa por detrás del cristal. */}
        <View pointerEvents="box-none" style={[styles.dock, { bottom: keyboard + dockGap }]} onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}>
        {error ? (
          <ThemedText type="small" style={[styles.centered, styles.pill, { color: theme.danger, backgroundColor: theme.background }]}>
            {error}
          </ThemedText>
        ) : null}
        {notice ? (
          <Pressable accessibilityRole={notice.undo ? 'button' : undefined} disabled={!notice.undo} onPress={notice.undo} style={[styles.noticeRow, styles.pill, { backgroundColor: theme.background }]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
              {notice.text}
            </ThemedText>
            {notice.undo ? (
              <ThemedText type="smallBold" style={{ color: theme.primaryText }}>
                {t.friendChat.undo}
              </ThemedText>
            ) : null}
          </Pressable>
        ) : null}
        {replyingTo && !closed ? (
          <View style={[styles.replyBar, GLASS, { borderColor: theme.chatGlassEdge, backgroundColor: theme.chatGlass, borderLeftColor: replyingTo.mine ? theme.primary : theme.butterEdge }]}>
            <View style={styles.replyText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {t.friendChat.replyingTo(replyingTo.mine ? t.friendChat.youLower : (friendName ?? t.friendChat.theirMessage))}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {replyingTo.text || (replyingTo.image ? (replyingTo.image.viewOnce ? t.friendChat.viewOncePhoto2 : tr().messageMenu.photoLabel) : '')}
              </ThemedText>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t.friendChat.cancelTheReply} ref={keepKeyboard} onPress={() => setReplyingTo(null)} hitSlop={8} style={styles.replyClose}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M6 6l12 12M18 6L6 18" stroke={theme.textSecondary} strokeWidth={2.4} strokeLinecap="round" />
              </Svg>
            </Pressable>
          </View>
        ) : null}
        {closed ? null : (
          <View style={[styles.inputBox, GLASS, { backgroundColor: theme.chatGlass, borderColor: theme.chatGlassEdge }]}>
            {/* Mandar una foto (de la galería o hecha en el momento). */}
            {photoSupported ? (
              <Pressable ref={keepKeyboard} accessibilityRole="button" accessibilityLabel={t.friendChat.sendAPhoto} onPress={() => void choosePhoto()} hitSlop={6} style={styles.attach}>
                <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                  <Path d="M4 8.5A2.5 2.5 0 016.5 6h1.2l1.3-2h6l1.3 2h1.2A2.5 2.5 0 0120 8.5v8a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 16.5v-8zM12 9.5a3.4 3.4 0 110 6.8 3.4 3.4 0 010-6.8z" stroke={theme.textSecondary} strokeWidth={1.8} strokeLinejoin="round" />
                </Svg>
              </Pressable>
            ) : null}
            <TextInput
              ref={inputRef}
              accessibilityLabel={t.friendChat.writeAMessage}
              value={draft}
              onChangeText={setDraft}
              placeholder={t.friendChat.message}
              placeholderTextColor={theme.textSecondary}
              maxLength={MAX_FRIEND_MESSAGE}
              autoComplete="off"
              multiline
              onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
              style={[
                styles.input,
                { color: theme.text, height: Math.min(INPUT_MAX_HEIGHT, Math.max(INPUT_MIN_HEIGHT, inputHeight)) },
                { outlineStyle: 'none' } as object,
              ]}
            />
            <Pressable
              accessibilityRole="button"
              ref={keepKeyboard}
              accessibilityLabel={t.friendChat.send}
              disabled={!draft.trim() || sending}
              onPress={() => void send()}
              style={[styles.send, { backgroundColor: theme.primary, opacity: !draft.trim() || sending ? 0.4 : 1 }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" stroke={theme.onPrimary} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </Pressable>
          </View>
        )}
        </View>
      </View>
      {/* La foto elegida, antes de enviarla. */}
      {picked ? (
        <Sheet visible onClose={() => (sendingPhoto ? undefined : setPicked(null))}>
          <Image source={{ uri: picked.url }} resizeMode="contain" style={styles.preview} />
          <View style={styles.onceRow}>
            <View style={styles.onceText}>
              <ThemedText type="smallBold">{t.friendChat.viewOncePhoto}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.friendChat.itOpensOnlyOnce}
              </ThemedText>
            </View>
            <Switch
              accessibilityLabel={t.friendChat.viewOncePhoto}
              value={viewOnce}
              onValueChange={setViewOnce}
              trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF' } as object)}
            />
          </View>
          <Button title={t.friendChat.sendPhoto} onPress={() => void sendPhoto()} loading={sendingPhoto} />
          <Button title={t.friendChat.cancel} variant="secondary" disabled={sendingPhoto} onPress={() => setPicked(null)} />
        </Sheet>
      ) : null}
      {/* La foto de un solo vistazo: se ve una vez; al cerrar desaparece. Se puede reportar mientras se ve. */}
      {once ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOnce(null)}>
          <View style={styles.viewer}>
            <Image source={{ uri: once.photo.url }} resizeMode="contain" style={styles.viewerImage} />
            <View style={styles.onceBar}>
              <ThemedText type="small" style={{ color: '#FFFFFF' }}>
                {t.friendChat.itCanOnlyBe}
              </ThemedText>
              <View style={styles.onceButtons}>
                {friend?.official ? null : reported ? (
                  <ThemedText type="small" style={{ color: '#FFFFFF' }}>
                    {t.friendChat.reportSentThankYou}
                  </ThemedText>
                ) : (
                  <Button
                    title={t.friendChat.report}
                    variant="secondary"
                    onPress={() => {
                      void reportMessage(once.message, 'inapropiado').then((ok) => ok && setReported(true));
                    }}
                  />
                )}
                <Button title={t.friendChat.close} onPress={() => setOnce(null)} />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
      {/* La foto a pantalla completa: tocar para cerrar. */}
      {viewing ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setViewing(null)}>
          <Pressable accessibilityLabel={t.friendChat.closeThePhoto} style={styles.viewer} onPress={() => setViewing(null)}>
            <Image source={{ uri: viewing }} resizeMode="contain" style={styles.viewerImage} />
          </Pressable>
        </Modal>
      ) : null}
      {menuFor ? (
        <MessageMenu
          message={menuFor}
          others={inbox ? [] : (overview?.friends ?? []).filter((f) => f.id !== id)}
          reportable={!friend?.official}
          blockable={!inbox}
          forwardable={!inbox}
          onClose={() => setMenuFor(null)}
          onReply={() => {
            setReplyingTo(menuFor);
            setMenuFor(null);
            setTimeout(() => inputRef.current?.focus(), 50);
          }}
          onCopy={() => {
            const text = menuFor.text;
            setMenuFor(null);
            void copyText(text).then((ok) => flash(ok ? t.friendChat.copied : t.friendChat.couldnTCopy));
          }}
          onForward={(to) => void forward(menuFor, to)}
          friendName={friend?.username ?? t.friendChat.thisPerson}
          onReport={(reason) => reportMessage(menuFor, reason)}
          onBlock={() => void blockFriend()}
          onDelete={() => void removeMessage(menuFor)}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 720 },
  messagesBox: { flex: 1 },
  dock: { position: 'absolute', left: 0, right: 0 },
  list: { flex: 1 },
  // Los primeros mensajes quedan abajo, junto al cuadro de texto.
  messages: { flexGrow: 1, justifyContent: 'flex-end', padding: Spacing.three, gap: Spacing.two },
  item: { gap: Spacing.two },
  centered: { textAlign: 'center' },
  pill: { alignSelf: 'center', borderRadius: Radius.pill, paddingHorizontal: Spacing.three, marginBottom: Spacing.one },
  wrapMine: { alignSelf: 'flex-end', maxWidth: '82%' },
  wrapTheirs: { alignSelf: 'flex-start', maxWidth: '82%' },
  bubble: { borderRadius: Radius.card, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  quote: { borderLeftWidth: 3, borderRadius: Spacing.two, paddingVertical: Spacing.one, paddingHorizontal: Spacing.two, marginBottom: Spacing.one + 2 },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginHorizontal: Spacing.three, marginBottom: Spacing.one, paddingVertical: Spacing.one + 2, paddingHorizontal: Spacing.three, borderLeftWidth: 3, borderRadius: Spacing.two },
  replyText: { flex: 1 },
  photo: { width: 240, maxWidth: '100%', borderRadius: Spacing.two, marginBottom: Spacing.one },
  expired: { width: 200, height: 90, borderRadius: Spacing.two, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.one },
  onceRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  onceText: { flex: 1 },
  onceBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: Spacing.three, gap: Spacing.two },
  onceButtons: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', justifyContent: 'flex-end' },
  onceCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Spacing.two, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, marginBottom: Spacing.one },
  onceCardText: { flexShrink: 1 },
  floating: { position: 'absolute', left: Spacing.two, right: Spacing.two, zIndex: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  floatingChip: { borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  floatingBack: { width: 44, height: 44 },
  floatingSpace: { width: 44 },
  floatingWho: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  floatingName: { paddingVertical: 8, paddingHorizontal: Spacing.three, flexShrink: 1 },
  attach: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  preview: { width: '100%', height: 320, borderRadius: Spacing.two },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  noticeRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.one },
  replyClose: { padding: Spacing.one },
  bell: { width: BACK_BUTTON_SIZE, height: BACK_BUTTON_SIZE, alignItems: 'center', justifyContent: 'center' },
  timeRow: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4 },
  time: { fontSize: 11, lineHeight: 14 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: 26,
  },
  input: { flex: 1, fontSize: 16, lineHeight: 22, paddingVertical: 11 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
