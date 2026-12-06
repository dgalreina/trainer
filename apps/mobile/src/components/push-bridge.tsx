import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { refreshPush } from '@/lib/push';

/**
 * Con sesión: mantiene al día la suscripción de avisos de este dispositivo y, al tocar un aviso con la app abierta,
 * lleva a donde toca. No pinta nada.
 */
export function PushBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useRef(pathname);
  current.current = pathname;
  useEffect(() => {
    void refreshPush();
    if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent<{ type?: string; path?: string }>) => {
      const path = event.data?.type === 'open' ? event.data.path : undefined;
      if (path !== '/amigos' && !path?.startsWith('/chat/')) return;
      if (path === current.current) return;
      // Desde otro chat se sustituye: si se apilara, el de debajo seguiría abierto por detrás.
      if (current.current.startsWith('/chat/')) router.replace(path as Href);
      else router.push(path as Href);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [router]);
  return null;
}
