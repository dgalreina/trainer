/**
 * Avisos al móvil en la web (Web Push). En iPhone solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4+)
 * y el permiso hay que pedirlo desde un toque. En la app nativa irá con `expo-notifications`.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { config } from '@/config';
import { api } from '@/lib/api';
import { deleteItem, getItem, setItem } from '@/lib/storage';

export type PushState = 'loading' | 'unsupported' | 'needs-install' | 'off' | 'on' | 'denied';

/** Guardado en el dispositivo cuando el usuario los apaga: el permiso sigue dado, pero no se vuelven a activar solos. */
const OFF_KEY = 'trainer.push-off';

let state: PushState = 'loading';
const listeners = new Set<() => void>();
function set(next: PushState) {
  state = next;
  listeners.forEach((listener) => listener());
}

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const supported = () => web && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** iPhone o iPad abierto en el navegador: allí no hay avisos hasta añadir la app a la pantalla de inicio. */
const iosBrowser = () =>
  web &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)) &&
  !window.matchMedia('(display-mode: standalone)').matches &&
  !(navigator as { standalone?: boolean }).standalone;

function register(): Promise<ServiceWorkerRegistration> {
  const base = process.env.EXPO_BASE_URL ?? '';
  return navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` });
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** Suscribe el dispositivo (o recupera la suscripción) y se lo dice al servidor. */
async function subscribe(): Promise<void> {
  const registration = await register();
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.vapidPublicKey) }));
  await api.post('/push/subscribe', subscription.toJSON());
}

/** Al abrir la app con sesión: cómo están los avisos en este dispositivo. */
export async function refreshPush(): Promise<void> {
  if (!supported()) return set(iosBrowser() ? 'needs-install' : 'unsupported');
  if (Notification.permission === 'denied') return set('denied');
  if (Notification.permission !== 'granted' || (await getItem(OFF_KEY))) return set('off');
  try {
    await subscribe();
    set('on');
  } catch {
    set('off');
  }
}

/** Hay que llamarla desde un toque. */
export async function enablePush(): Promise<void> {
  if (!supported()) return;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return set(permission === 'denied' ? 'denied' : 'off');
  await deleteItem(OFF_KEY);
  await subscribe();
  set('on');
}

/**
 * Deja de recibir avisos en este dispositivo y se lo dice al servidor. Va con el token que se le pase: al cerrar sesión
 * ya no hay sesión de la que sacarlo.
 */
async function dropSubscription(token: string | null): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration(`${process.env.EXPO_BASE_URL ?? ''}/`);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  // Primero en el dispositivo: aunque el servidor no se entere ahora, lo hará al intentar mandar el siguiente aviso.
  await subscription.unsubscribe();
  if (!token) return;
  await fetch(`${config.apiUrl}/push/unsubscribe`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
    keepalive: true,
  });
}

export async function disablePush(token: string | null): Promise<void> {
  if (!supported()) return;
  await setItem(OFF_KEY, '1');
  await dropSubscription(token);
  set('off');
}

/** Al cerrar sesión: en este dispositivo no deben seguir llegando avisos de esa cuenta. */
export function forgetPush(token: string | null): void {
  if (!supported()) return;
  void dropSubscription(token).catch(() => {});
  set('loading');
}

export function usePush(): PushState {
  useEffect(() => {
    if (state === 'loading') void refreshPush();
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => 'loading' as const,
  );
}
