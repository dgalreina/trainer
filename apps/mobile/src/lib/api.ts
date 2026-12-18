import { config } from '@/config';
import { tr } from '@/i18n';
import { getLanguage } from '@/lib/language';

type TokenProvider = () => Promise<string | null>;

let getToken: TokenProvider = async () => null;

/** Lo registra AuthProvider: así la API no depende de React. */
export function setTokenProvider(provider: TokenProvider): void {
  getToken = provider;
}

let onAccountPending: (() => void) | null = null;

/** Lo registra AccountProvider: la API avisa cuando dice que la cuenta está pendiente de borrado. */
export function setAccountPendingListener(listener: (() => void) | null): void {
  onAccountPending = listener;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await getToken();
  if (!token) throw new ApiError(401, tr().common.sessionExpired);

  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        // El idioma de la app: el servidor traduce los errores y lo apunta para los avisos que manda sin la app abierta.
        'Accept-Language': getLanguage(),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, tr().common.noServerConnection);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && (data.code === 'account_pending_deletion' || data.code === 'account_suspended')) onAccountPending?.();
    const message = typeof data.message === 'string' ? data.message : tr().common.serverError;
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  // Un `null` del servidor llega como cuerpo vacío (p. ej. «último peso» sin ninguna pesada): no es un error.
  const raw = await res.text();
  return (raw ? JSON.parse(raw) : undefined) as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  /** Casi todos los borrados no devuelven nada (204); algunos devuelven el recurso padre actualizado. */
  delete: <T = void>(path: string) => request<T>('DELETE', path),
};
