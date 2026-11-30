import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Cuánto se espera al volver a la app antes de reanudar las animaciones (ms). */
const WAKE_DELAY_MS = 1000;

/**
 * Falso mientras la app está en segundo plano y durante el primer segundo al volver. Las animaciones continuas (ondas,
 * icono del entrenador) deben pararse entonces: con ellas en marcha, la PWA del iPhone enseñaba una pantalla negra al
 * volver (comprobado el 2026-11-30 dejándolas quietas). Solo web; en nativo siempre es verdadero.
 */
export function useAppAwake(): boolean {
  const [awake, setAwake] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'hidden') setAwake(false);
      else timer = setTimeout(() => setAwake(true), WAKE_DELAY_MS);
    };
    // Por si se monta con la app ya escondida.
    if (document.visibilityState === 'hidden') onChange();
    document.addEventListener('visibilitychange', onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onChange);
    };
  }, []);

  return awake;
}
