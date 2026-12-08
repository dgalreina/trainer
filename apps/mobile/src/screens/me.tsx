import { useState } from 'react';

import { AccountSection } from '@/components/account-section';
import { AdminSection } from '@/components/admin-section';
import { MetricsSection } from '@/components/metrics-section';
import { ProfileForm } from '@/components/profile-form';
import { Screen } from '@/components/screen';
import { SectionTabs } from '@/components/section-tabs';
import { StudySection } from '@/components/study-section';
import { useCoach } from '@/lib/coach';

type Section = 'datos' | 'metricas' | 'estudio' | 'cuenta' | 'admin';

/** «Yo»: la ficha, las métricas (peso y ejercicios), el estudio y la cuenta. */
export function MeScreen() {
  const [section, setSection] = useState<Section>('datos');
  // El botón «Admin» solo existe para los administradores (el servidor lo comprueba además en cada petición).
  const { usage } = useCoach();
  const isAdmin = usage?.isAdmin === true;

  return (
    // Los botones quedan fijos arriba; solo se desplaza lo de debajo, con difuminado en los bordes.
    <Screen
      fade
      fixedTop={
        <SectionTabs
          options={[
            { key: 'datos', label: 'Ficha técnica' },
            { key: 'metricas', label: 'Métricas' },
            { key: 'estudio', label: 'Estudio' },
            { key: 'cuenta', label: 'Mi cuenta' },
          ]}
          extra={isAdmin ? [{ key: 'admin', label: 'Admin' }] : []}
          value={section}
          onChange={setSection}
        />
      }>
      {section === 'datos' ? (
        <ProfileForm />
      ) : section === 'metricas' ? (
        <MetricsSection />
      ) : section === 'estudio' ? (
        <StudySection />
      ) : section === 'admin' && isAdmin ? (
        <AdminSection />
      ) : (
        <AccountSection />
      )}
    </Screen>
  );
}
