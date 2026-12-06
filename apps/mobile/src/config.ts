// Valores públicos (no son secretos): identifican el backend y el user pool.
// Se pueden sobrescribir con variables EXPO_PUBLIC_* para otro entorno.
export const config = {
  apiUrl:
    process.env.EXPO_PUBLIC_API_URL ??
    'https://2owxvluye6.execute-api.eu-west-1.amazonaws.com',
  /** Clave pública de los avisos al móvil: la privada solo la tiene el servidor. */
  vapidPublicKey: process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? 'BHFTnUht0XcuXecZ9zY8Ep-jOmTsMEL5qN5_DaAK5gnVG_EMNuPeW8WriWZ81I4dPE189A0Rtqtq75BiL3HWOY0',
  cognito: {
    region: process.env.EXPO_PUBLIC_COGNITO_REGION ?? 'eu-west-1',
    clientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID ?? '29oe7bgkhb9bo5b0i3b91fbl6d',
  },
};
