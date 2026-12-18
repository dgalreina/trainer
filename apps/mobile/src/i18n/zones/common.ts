import { zone } from '../zone';

/** Lo que se repite en muchas pantallas y los errores del cliente de la API. */
export const common = zone(
  {
    sessionExpired: 'Sesión caducada',
    noServerConnection: 'Sin conexión con el servidor',
    serverError: 'Error del servidor',
    meals: (n: number) => `${n} ${n === 1 ? 'comida' : 'comidas'}`,
  },
  {
    sessionExpired: 'Session expired',
    noServerConnection: 'No connection to the server',
    serverError: 'Server error',
    meals: (n: number) => `${n} ${n === 1 ? 'meal' : 'meals'}`,
  },
);
