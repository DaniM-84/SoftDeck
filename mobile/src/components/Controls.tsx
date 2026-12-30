import type { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import type { DeckTheme, Language } from '@softdeck/shared';
import { hexAlpha } from '../theme';

export function isRtl(lang: Language): boolean {
  return lang === 'fa';
}

export function rowDir(lang: Language): 'row' | 'row-reverse' {
  return isRtl(lang) ? 'row-reverse' : 'row';
}

export function textAlign(lang: Language): 'left' | 'right' {
  return isRtl(lang) ? 'right' : 'left';
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  theme: DeckTheme;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Btn({ label, onPress, theme, primary, danger, disabled, small, style }: ButtonProps) {
  const background = primary ? theme.colors.accent : 'rgba(255,255,255,0.07)';
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        small && styles.btnSmall,
        {
          borderRadius: Math.min(14, theme.radius),
          backgroundColor: background,
          borderColor: danger ? theme.colors.danger ?? '#ff4d6d' : theme.colors.glassBorder,
          opacity: disabled ? 0.45 : 1,
        },
        primary && { shadowColor: theme.colors.accent, shadowOpacity: 0.5, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
        style,
      ]}
    >
      <Text
        style={[
          styles.btnText,
          small && styles.btnTextSmall,
          primary ? { color: '#fff' } : { color: danger ? theme.colors.danger ?? '#ff4d6d' : theme.colors.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

interface InputProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  theme: DeckTheme;
  lang: Language;
  secure?: boolean;
  keyboard?: 'default' | 'email-address' | 'number-pad';
  autoCapitalize?: 'none' | 'sentences';
  onFocus?: () => void;
}

export function Input({ value, onChangeText, placeholder, theme, lang, secure, keyboard, autoCapitalize, onFocus }: InputProps) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onFocus={onFocus}
      placeholder={placeholder}
      placeholderTextColor={hexAlpha(theme.colors.muted, 0.75)}
      secureTextEntry={secure}
      keyboardType={keyboard ?? 'default'}
      autoCapitalize={autoCapitalize ?? 'none'}
      autoCorrect={false}
      style={[
        styles.input,
        {
          color: theme.colors.text,
          borderColor: theme.colors.glassBorder,
          backgroundColor: 'rgba(6,8,22,0.55)',
          borderRadius: Math.min(14, theme.radius),
          textAlign: textAlign(lang),
          writingDirection: isRtl(lang) ? 'rtl' : 'ltr',
        },
      ]}
    />
  );
}

export function Field({ label, theme, children }: { label: string; theme: DeckTheme; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: theme.colors.muted }]}>{label}</Text>
      {children}
    </View>
  );
}

export function Pill({ label, theme, tone }: { label: string; theme: DeckTheme; tone: 'ok' | 'warn' | 'bad' }) {
  const color = tone === 'ok' ? '#34d399' : tone === 'warn' ? '#fbbf24' : '#ff4d6d';
  return (
    <View style={[styles.pill, { borderColor: hexAlpha(color, 0.5), backgroundColor: hexAlpha(color, 0.12) }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.pillText, { color: theme.colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSmall: {
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  btnTextSmall: {
    fontSize: 12.5,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 44,
  },
  field: {
    marginBottom: 10,
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
