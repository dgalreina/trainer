import { useRouter } from 'expo-router';

import { CoachUsageCard } from '@/components/coach-usage-card';
import { Button } from '@/components/form';
import { HoldButton } from '@/components/hold-button';
import { IdentityCard } from '@/components/identity-card';
import { useAuth } from '@/lib/auth';
import { useT } from '@/i18n';

/**
 * «Mi cuenta»: quién eres (foto, nombre de usuario y email, que se cambian aquí mismo) y lo que gastas de IA, con dos
 * botones: Ajustes y Cerrar sesión. Todo lo demás (avisos, privacidad, ayuda, catálogo…) está en Ajustes.
 */
export function AccountSection() {
  const t = useT();
  const router = useRouter();
  const { email, signOut } = useAuth();
  return (
    <>
      <IdentityCard email={email ?? null} />

      <CoachUsageCard />

      <Button title={t.accountSection.changePlan} variant="secondary" onPress={() => router.push('/plan')} />
      <Button title={t.accountSection.settings} onPress={() => router.push('/ajustes')} />
      {/* Sin ventana: se mantiene pulsado y una barra se llena. */}
      <HoldButton tone="quiet" title={t.accountSection.signOut} hint={t.accountSection.holdToSignOut} onConfirm={() => void signOut()} />
    </>
  );
}
