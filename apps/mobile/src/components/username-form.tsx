import { USERNAME_MAX, usernameSchema } from '@trainer/shared';
import { useState } from 'react';

import { Button, ErrorText, Field } from '@/components/form';
import { useTheme } from '@/hooks/use-theme';
import { useFriends } from '@/lib/friends';
import { useT } from '@/i18n';

/** Ponerse o cambiar el nombre de usuario (en Amigos la primera vez; después, en Mi cuenta). */
export function UsernameForm({ label, button }: { label?: string; button: string }) {
  const t = useT();
  const { overview, setUsername } = useFriends();
  const theme = useTheme();
  const [text, setText] = useState(overview?.username ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cambiar solo las mayúsculas sí cuenta como cambio.
  const unchanged = text.trim() === (overview?.username ?? '');

  async function save() {
    const parsed = usernameSchema.safeParse(text);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setSaving(true);
    setError(null);
    try {
      await setUsername(parsed.data);
      setText(parsed.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.usernameForm.couldnTSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Field
        label={label}
        accessibilityLabel={t.usernameForm.username}
        placeholder={t.usernameForm.username2}
        value={text}
        onChangeText={setText}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={USERNAME_MAX}
        // Va dentro de una tarjeta: en blanco, para que se vea el campo.
        style={{ backgroundColor: theme.background }}
        onSubmitEditing={() => void save()}
      />
      <ErrorText message={error} />
      <Button title={button} onPress={() => void save()} loading={saving} disabled={!text.trim() || unchanged} />
    </>
  );
}
