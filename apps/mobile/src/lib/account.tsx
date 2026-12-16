import { ACCOUNT_PENDING_CODE, type AccountStatus, LEGAL_VERSION } from '@trainer/shared';
import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { AccountPending, AccountSuspended } from '@/components/account-pending';
import { LegalGate } from '@/components/legal-gate';
import { appReady } from '@/lib/splash';
import { api, setAccountPendingListener } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface AccountValue {
  /** Pide borrar la cuenta (se borra a los 30 días; hasta entonces se puede recuperar). */
  requestDeletion: () => Promise<void>;
}

const AccountContext = createContext<AccountValue | null>(null);

/**
 * El estado de la cuenta. Si ha pedido borrarse, en vez de la app sale la pantalla de «Tu cuenta se borrará el…» (recuperarla,
 * borrarla ya o cerrar sesión). Al recuperarla, la app se monta de cero (`epoch`) y todos los datos se piden otra vez.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const { status: auth } = useAuth();
  const signedIn = auth === 'signedIn';
  const [status, setStatus] = useState<AccountStatus | null>(null);
  // Se sabe ya si la cuenta está pendiente (o no se ha podido saber: entonces se deja pasar y la API decide).
  const [checked, setChecked] = useState(false);
  const [epoch, setEpoch] = useState(0);

  const refresh = useCallback(async () => {
    try {
      setStatus(await api.get<AccountStatus>('/me/account'));
    } catch {
      // Sin conexión o error: no se bloquea la app por esto.
    } finally {
      setChecked(true);
    }
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setStatus(null);
      setChecked(false);
      return;
    }
    void refresh();
  }, [signedIn, refresh]);

  // Si el servidor dice que la cuenta está pendiente (se pidió desde otro dispositivo), se vuelve a mirar.
  useEffect(() => {
    setAccountPendingListener(() => void refresh());
    return () => setAccountPendingListener(null);
  }, [refresh]);

  const requestDeletion = useCallback(async () => {
    setStatus(await api.post<AccountStatus>('/me/account/deletion', {}));
  }, []);

  const recover = useCallback(async () => {
    setStatus(await api.delete<AccountStatus>('/me/account/deletion'));
    setEpoch((n) => n + 1);
  }, []);

  const acceptLegal = useCallback(async () => {
    setStatus(await api.post<AccountStatus>('/me/account/consent', { version: LEGAL_VERSION }));
  }, []);

  const value = useMemo(() => ({ requestDeletion }), [requestDeletion]);

  // Las pantallas que sustituyen a la app (suspendida, pendiente de borrado, normas) también quitan la de arranque.
  const blocked =
    signedIn &&
    checked &&
    Boolean(status?.suspended || status?.pendingDeletion || (status?.legalVersion ?? LEGAL_VERSION) < LEGAL_VERSION);
  useEffect(() => {
    if (blocked) appReady();
  }, [blocked]);

  if (signedIn && !checked) return null;
  if (signedIn && status?.suspended) return <AccountSuspended />;
  if (signedIn && status?.pendingDeletion) {
    return <AccountPending deleteAt={status.pendingDeletion.deleteAt} onRecover={recover} />;
  }
  // Sin `legalVersion` (servidor anterior o sin conexión) no se pide nada.
  if (signedIn && status?.legalVersion !== undefined && status.legalVersion < LEGAL_VERSION) {
    return <LegalGate updated={status.legalVersion > 0} onAccept={acceptLegal} onDelete={requestDeletion} />;
  }
  return (
    <AccountContext.Provider value={value}>
      {/* Cambiar la clave desmonta y vuelve a montar todo lo de dentro: los datos se piden de nuevo. */}
      <Fragment key={epoch}>{children}</Fragment>
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount debe usarse dentro de AccountProvider');
  return value;
}
