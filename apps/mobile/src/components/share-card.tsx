import { StyleSheet } from 'react-native';

import { Card } from '@/components/card';
import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useFriends } from '@/lib/friends';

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
  const { overview } = useFriends();
  const username = overview?.username;
  return (
    <Card tone="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">Compartir con mis amigos</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {!username
          ? 'Para compartir, elige primero tu nombre de usuario en Amigos.'
          : shared
            ? `Compartido. Tus amigos ven ${seen} y pueden guardar una copia. Si lo cambias, ven la versión nueva. Si dejas de compartirlo, las copias que ya hayan guardado se quedan.`
            : `Tus amigos verán ${seen} y podrán guardar una copia.`}
      </ThemedText>
      {username ? (
        <Button title={shared ? 'Dejar de compartir' : 'Compartir'} variant={shared ? 'secondary' : 'primary'} onPress={() => onToggle(!shared)} loading={sharing} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
});
