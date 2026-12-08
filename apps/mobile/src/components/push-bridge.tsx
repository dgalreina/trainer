import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useCoach } from '@/lib/coach';
import { refreshPush } from '@/lib/push';

/**
 * Con sesión: mantiene al día la suscripción de avisos de este dispositivo y, al tocar un aviso con la app abierta,
 * lleva a donde toca. No pinta nada.
 */
export function PushBridge() {
  const router = useRouter();
  const { setOpen } = useCoach();
  const pathname = usePathname();
  const current = useRef(pathname);
  current.current = pathname;
  useEffect(() => {
    void refreshPush();
    // Se abrió la app desde un aviso del entrenador: se abre su chat y se limpia la dirección.
    if (Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('coach') === '1') {
      window.history.replaceState(null, '', window.location.pathname);
      setOpen(true);
    }
    if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent<{ type?: string; path?: string }>) => {
      const path = event.data?.type === 'open' ? event.data.path : undefined;
      if (path === '/?coach=1') {
        setOpen(true);
        return;
      }
      if (path !== '/amigos' && !path?.startsWith('/chat/')) return;
      // En la bandeja oficial la ruta es la misma que la del chat personal con esa persona: ahí sí hay que cambiar.
      const inInbox = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inbox') === '1';
      if (path === current.current && !inInbox) return;
      // Desde otro chat se sustituye: si se apilara, el de debajo seguiría abierto por detrás.
      if (current.current.startsWith('/chat/')) router.replace(path as Href);
      else router.push(path as Href);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [router, setOpen]);
  return null;
}
