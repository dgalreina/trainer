import { zone } from '../zone';

/** Los nombres de la barra de pestañas (por clave de `TABS`). */
export const tabs = zone(
  { index: 'Hoy', calendario: 'Calendario', entrenamientos: 'Entrenos', dieta: 'Dietas', amigos: 'Amigos', yo: 'Yo' },
  { index: 'Today', calendario: 'Calendar', entrenamientos: 'Training', dieta: 'Diets', amigos: 'Friends', yo: 'Me' },
);
