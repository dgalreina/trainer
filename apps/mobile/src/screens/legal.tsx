import { useRouter } from 'expo-router';

import { LegalDocument } from '@/components/legal-document';
import { Screen } from '@/components/screen';
import { LEGAL_DOCS, type LegalDocId } from '@/lib/legal-texts';

/** Página de las normas o de la privacidad; se puede abrir sin sesión. */
export function LegalScreen({ id }: { id: LegalDocId }) {
  const router = useRouter();
  return (
    <Screen title={LEGAL_DOCS[id].title} stacked fade onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      <LegalDocument id={id} />
    </Screen>
  );
}
