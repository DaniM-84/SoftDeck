import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BUILTIN_THEMES, allThemes, type DeckConfig, type DeckTheme, type Language } from '@softdeck/shared';
import { Btn, rowDir, textAlign } from '../components/Controls';
import { hexAlpha } from '../theme';
import type { T } from '../text';

interface Props {
  config: DeckConfig;
  theme: DeckTheme;
  lang: Language;
  t: T;
  onApply: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

export function ThemesScreen({ config, theme, lang, t, onApply, onNew, onDelete, onBack }: Props) {
  const themes = allThemes(config);
  const align = { textAlign: textAlign(lang), writingDirection: lang === 'fa' ? ('rtl' as const) : ('ltr' as const) };

  return (
    <View style={styles.flex}>
      <View style={[styles.top, { flexDirection: rowDir(lang) }]}>
        <Btn label="←" onPress={onBack} theme={theme} small />
        <Text style={[styles.h1, { color: theme.colors.text }, align]}>{t('themes')}</Text>
        <Btn label={t('newTheme')} onPress={onNew} theme={theme} small primary />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {themes.map((item) => {
          const active = item.id === config.themeId;
          const builtin = BUILTIN_THEMES.some((entry) => entry.id === item.id);
          return (
            <View
              key={item.id}
              style={[
                styles.card,
                {
                  borderColor: active ? theme.colors.accent : item.colors.glassBorder,
                  backgroundColor: item.colors.bgTo,
                  borderRadius: Math.min(item.radius, 26),
                },
              ]}
            >
              <View style={styles.swatchRow}>
                {[item.colors.accent, item.colors.accent2, item.colors.glowA, item.colors.glowB].map((color, index) => (
                  <View
                    key={index}
                    style={[styles.swatch, { backgroundColor: color, borderColor: item.colors.glassBorder, shadowColor: color }]}
                  />
                ))}
              </View>
              <View style={[styles.cardRow, { flexDirection: rowDir(lang) }]}>
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: item.colors.text }, align]}>{item.name}</Text>
                  <Text style={[styles.meta, { color: item.colors.muted }, align]}>
                    {builtin ? t('builtin') : t('custom')} · {item.sound.pack} · blur {item.blur}
                  </Text>
                </View>
                {!active && <Btn label={t('apply')} onPress={() => onApply(item.id)} theme={theme} small primary />}
                {active && (
                  <View style={[styles.activeBadge, { borderColor: theme.colors.accent, backgroundColor: hexAlpha(theme.colors.accent, 0.2) }]}>
                    <Text style={[styles.activeText, { color: theme.colors.text }]}>✓ {t('active')}</Text>
                  </View>
                )}
                {!builtin && <Btn label="✕" onPress={() => onDelete(item.id)} theme={theme} small danger />}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  h1: { flex: 1, fontSize: 20, fontWeight: '700' },
  scroll: { padding: 16, paddingBottom: 30, gap: 12 },
  card: { borderWidth: 1, padding: 12, gap: 10 },
  swatchRow: { flexDirection: 'row', gap: 8 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    shadowOpacity: 0.6,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  cardRow: { alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 11.5, marginTop: 2 },
  activeBadge: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  activeText: { fontSize: 12, fontWeight: '700' },
});
