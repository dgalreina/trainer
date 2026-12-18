import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AccountSection } from '@/components/account-section';
import { AdminSection } from '@/components/admin-section';
import { MetricsSection } from '@/components/metrics-section';
import { PlanSection } from '@/components/plan-section';
import { ProfileForm } from '@/components/profile-form';
import { Screen } from '@/components/screen';
import { SectionTabs } from '@/components/section-tabs';
import { StudySection } from '@/components/study-section';
import { Spacing } from '@/constants/theme';
import { useCoach } from '@/lib/coach';
import { clearMeSectionRequest, useRequestedMeSection } from '@/lib/me-section';
import { useT } from '@/i18n';

type Section = 'datos' | 'metricas' | 'estudio' | 'cuenta' | 'admin';

/** «Yo»: la ficha, las métricas (peso y ejercicios), el estudio y la cuenta. */
export function MeScreen() {
  const t = useT();
  const [section, setSection] = useState<Section>('datos');
  // Otra pantalla (el calendario) puede pedir abrir una sección, por ejemplo el Estudio.
  const requested = useRequestedMeSection();
  useEffect(() => {
    if (requested === 'estudio') {
      setSection('estudio');
      clearMeSectionRequest();
    }
  }, [requested]);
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
            { key: 'datos', label: t.me.profileSheet },
            { key: 'metricas', label: t.me.metrics },
            { key: 'estudio', label: t.me.study },
            { key: 'cuenta', label: t.me.myAccount },
          ]}
          extra={isAdmin ? [{ key: 'admin', label: t.me.admin }] : []}
          value={section}
          onChange={setSection}
        />
      }>
      {section === 'datos' ? (
        <View style={{ gap: Spacing.four }}>
          <PlanSection />
          <ProfileForm />
        </View>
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
