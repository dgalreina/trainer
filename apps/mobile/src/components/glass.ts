/** El cristal de la web: desenfoca lo que pasa por detrás y lo levanta un poco. En nativo queda solo el fondo translúcido. */
export const GLASS = {
  borderWidth: 1,
  backdropFilter: 'blur(14px) saturate(170%)',
  WebkitBackdropFilter: 'blur(14px) saturate(170%)',
  boxShadow: '0 4px 20px rgba(30, 30, 50, 0.09)',
} as object;
