import { makeMutable } from 'react-native-reanimated';

/**
 * Por qué pestaña va el paginador, con decimales (1,5 = a medio camino entre la segunda y la tercera). La escribe el
 * paginador mientras se desliza y la lee la barra: así la marca de la pestaña se mueve a la vez que las páginas.
 */
export const tabPosition = makeMutable(0);
