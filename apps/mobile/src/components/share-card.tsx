'use no memo';

import { StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useFriends } from '@/lib/friends';
import { tr, useT } from '@/i18n';

/**
 * «Compartir con mis amigos» de un entrenamiento o una dieta: el texto dice qué ven (sin ventana de aviso) y un botón
 * lo activa o lo quita. Hace falta nombre de usuario.
 */
export function ShareCard({
  shared,
  sharing,
  onToggle,
  seen,
}: {
  shared: boolean;
  sharing: boolean;
  onToggle: (shared: boolean) => void;
  /** Qué ven los amigos, en una frase: «el nombre, las rutinas, las series…». */
  seen: string;
}) {
  const t = useT();
  const { overview } = useFriends();
  const username = overview?.username;
  return (
    <Card tone="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">{t.shareCard.shareWithMyFriends}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {!username
          ? t.shareCard.toShareFirstChoose
          : shared
            ? t.shareCard.sharedYourFriendsSee(seen)
            : t.shareCard.yourFriendsWillSee(seen)}
      </ThemedText>
      {username ? (
        <Button title={shared ? t.shareCard.stopSharing : tr().shareCard.share} variant={shared ? 'secondary' : 'primary'} onPress={() => onToggle(!shared)} loading={sharing} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
});
