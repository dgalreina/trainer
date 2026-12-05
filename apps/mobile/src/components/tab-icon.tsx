import Svg, { Path } from 'react-native-svg';

/** Los dibujos de las pestañas: trazos sencillos en una rejilla de 24 × 24, por clave de `TABS`. */
const PATHS: Record<string, string> = {
  // Hoy: un rayo.
  index: 'M13 3L5 13.5h6L10 21l9-11h-6.5z',
  calendario: 'M7 5.5h10a3 3 0 013 3v9a3 3 0 01-3 3H7a3 3 0 01-3-3v-9a3 3 0 013-3zM4 10h16M9 3.5v4M15 3.5v4',
  // Entrenos: una mancuerna.
  entrenamientos: 'M7 6v12M17 6v12M4 9v6M20 9v6M7 12h10',
  // Dietas: una manzana.
  dieta: 'M12 8c-1.5-1.6-7-2-7 3.8C5 16.5 8 21 10 21c.9 0 1.2-.5 2-.5s1.1.5 2 .5c2 0 5-4.5 5-9.2C19 6 13.5 6.4 12 8zM12 8c0-3 1.5-4.5 3.5-5',
  amigos: 'M9 4.6a3.4 3.4 0 110 6.8 3.4 3.4 0 010-6.8zM2.8 20c.6-4 3-5.8 6.2-5.8s5.6 1.8 6.2 5.8M15.5 4.9a3.2 3.2 0 010 6.2M17.5 14.5c2.2.6 3.4 2.5 3.8 5.5',
  yo: 'M12 4.2a3.8 3.8 0 110 7.6 3.8 3.8 0 010-7.6zM5 20.5c.7-4.5 3.5-6.3 7-6.3s6.3 1.8 7 6.3',
};

export function TabIcon({ name, color, size = 21 }: { name: string; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
