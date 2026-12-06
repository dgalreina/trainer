import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Field({ label, style, ...props }: TextInputProps & { label?: string }) {
  const theme = useTheme();
  return (
    <>
      {label ? (
        <ThemedText type="smallBold" themeColor="textSecondary">
          {label}
        </ThemedText>
      ) : null}
      <TextInput
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={label}
        // Sin esto el navegador ofrece autocompletar (tarjetas de crédito, direcciones…) en cualquier campo; el login lo pisa con lo suyo.
        autoComplete="off"
        autoCorrect={false}
        {...props}
        style={[
          styles.input,
          { backgroundColor: theme.backgroundElement, color: theme.text },
          style,
        ]}
      />
    </>
  );
}

/** Campo numérico compacto para pesos y repeticiones. Trabaja con texto: el padre decide cómo interpretarlo. */
export function NumberInput({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  compact,
  field,
  highlight,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel: string;
  /** Estrecho (una columna de serie): varias caben en una fila. */
  compact?: boolean;
  /** Con el aspecto de un campo de formulario (como el nombre o la hora), no el de una celda de serie. */
  field?: boolean;
  /** Con un filo más oscuro (por ejemplo, un peso distinto al de la última vez). */
  highlight?: boolean;
}) {
  const theme = useTheme();
  // El texto de ayuda («kg», «reps») se quita en cuanto se pincha el campo.
  const [focused, setFocused] = useState(false);
  // Al pinchar, el campo se vacía para escribir de cero (sin el azul de «texto seleccionado»); si se sale sin escribir, vuelve el valor de antes.
  const before = useRef('');
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      autoComplete="off"
      value={value}
      onChangeText={onChangeText}
      onFocus={() => {
        setFocused(true);
        before.current = value;
        if (value !== '') onChangeText('');
      }}
      onBlur={() => {
        setFocused(false);
        if (value === '' && before.current !== '') onChangeText(before.current);
      }}
      placeholder={focused ? '' : placeholder}
      placeholderTextColor={theme.textSecondary}
      keyboardType="decimal-pad"
      style={[
        styles.number,
        compact && styles.numberCompact,
        field && styles.numberField,
        { backgroundColor: field ? theme.backgroundElement : theme.backgroundSelected, color: theme.text },
        { borderColor: highlight ? theme.primaryText : 'transparent' },
      ]}
    />
  );
}

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const theme = useTheme();
  const background =
    variant === 'primary' ? theme.primary : variant === 'danger' ? theme.dangerSoft : theme.backgroundElement;
  const foreground =
    variant === 'primary' ? theme.onPrimary : variant === 'danger' ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background },
        (pressed || disabled) && styles.dim,
      ]}>
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        // Cifras de ancho fijo: el tiempo de «Finalizar · 12:34» no hace bailar el texto cada segundo.
        <ThemedText type="smallBold" style={{ color: foreground, fontVariant: ['tabular-nums'] }}>
          {title}
        </ThemedText>
      )}
    </Pressable>
  );
}

export function LinkButton({
  title,
  onPress,
  centered,
}: {
  title: string;
  onPress: () => void;
  /** Centrado en su fila; por defecto va a la izquierda. */
  centered?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={centered ? { alignSelf: 'center' } : undefined}>
      <ThemedText type="linkPrimary">{title}</ThemedText>
    </Pressable>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <ThemedText type="small" style={{ color: theme.danger }}>
      {message}
    </ThemedText>
  );
}

/** Pastilla pulsable: filtros y opciones activables. */
export function Chip({
  label,
  active,
  onPress,
  compact,
  tight,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  /** Más estrecho, para meter varios en una sola línea. */
  compact?: boolean;
  /** Más estrecho aún y con letra más pequeña, para cinco en una línea. */
  tight?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, compact && styles.chipCompact, tight && styles.chipTight, { backgroundColor: active ? theme.primary : theme.backgroundSelected }]}>
      <ThemedText type="small" numberOfLines={1} style={[{ color: active ? theme.onPrimary : theme.text }, tight && { fontSize: 12.5 }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: {
    borderRadius: Radius.control,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three - 2,
    fontSize: 16,
  },
  numberCompact: { width: 56, minWidth: 0 },
  numberField: { minHeight: 48, paddingHorizontal: Spacing.three, paddingVertical: Spacing.three - 2, textAlign: 'left' },
  number: {
    borderRadius: Radius.control,
    minWidth: 64,
    // El filo (transparente salvo en `highlight`) ocupa sitio: se resta del relleno para que el campo mida lo mismo.
    borderWidth: 1.5,
    paddingHorizontal: Spacing.two - 1.5,
    paddingVertical: Spacing.two + 0.5,
    fontSize: 16,
    textAlign: 'center',
  },
  button: {
    borderRadius: Radius.control,
    paddingVertical: Spacing.three - 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  dim: { opacity: 0.6 },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  chipCompact: { paddingHorizontal: 10 },
  chipTight: { paddingHorizontal: 5 },
});
