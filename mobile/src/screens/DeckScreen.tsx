import { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Action, ActionSlot, DeckConfig, DeckTheme, Language } from '@softdeck/shared';
import { DeckKey } from '../components/DeckKey';
import { Glass } from '../components/Glass';
import { Pill, rowDir, textAlign } from '../components/Controls';
import type { LinkStatus } from '../lib/link';
import type { T } from '../text';
import { hexAlpha } from '../theme';
import logoMark from '../../assets/logo-mark.png';

interface Props {
  config: DeckConfig;
  theme: DeckTheme;
  lang: Language;
  t: T;
  status: LinkStatus;
  onAction: (slot: ActionSlot, action: Action) => void;
  onPage: (pageId: string) => void;
  onOpen: (screen: 'plugins' | 'themes' | 'settings') => void;
}

export function DeckScreen({ config, theme, lang, t, status, onAction, onPage, onOpen }: Props) {
  const { width, height } = useWindowDimensions();
  const page = config.pages.find((item) => item.id === config.activePageId) ?? config.pages[0];
  const slide = useRef(new Animated.Value(0)).current;
  const pageId = page?.id ?? '';

  useEffect(() => {
    if (!theme.animations.pageSlide) return;
    slide.setValue(lang === 'fa' ? -1 : 1);
    Animated.timing(slide, { toValue: 0, duration: 240, useNativeDriver: true }).start();
  }, [pageId, theme.animations.pageSlide, lang, slide]);

  const translateX = slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [-38, 0, 38] });
  const landscape = width > height;
  const cols = page?.columns && page.columns > 0 ? page.columns : landscape ? 6 : 4;
  const gap = 10;
  const padding = 16;
  const usable = width - padding * 2;
  const size = Math.max(66, Math.min(landscape ? 132 : 118, Math.floor((usable - gap * (cols - 1)) / cols)));

  const tone = status.state === 'connected' ? (status.desktopOnline ? 'ok' : 'warn') : status.state === 'connecting' ? 'warn' : 'bad';
  const statusLabel = status.state !== 'connected' ? t('offline') : status.desktopOnline ? t('online') : t('waiting');
  const align = { textAlign: textAlign(lang), writingDirection: lang === 'fa' ? ('rtl' as const) : ('ltr' as const) };

  return (
    <View style={styles.flex}>
      <View style={[styles.header, { flexDirection: rowDir(lang) }]}>
        <View style={[styles.flex, styles.brandRow, { flexDirection: rowDir(lang) }]}>
          <Image source={logoMark} style={styles.brandLogo} />
          <Text style={[styles.brandText, { color: theme.colors.text }, align]}>SoftDeck</Text>
        </View>
        <Pill label={statusLabel} theme={theme} tone={tone} />
        {(['plugins', 'themes', 'settings'] as const).map((screen) => (
          <TouchableOpacity
            key={screen}
            onPress={() => onOpen(screen)}
            style={[styles.iconBtn, { borderColor: theme.colors.glassBorder, backgroundColor: theme.colors.glassTint }]}
          >
            <Text style={styles.iconText}>{screen === 'plugins' ? '🧩' : screen === 'themes' ? '🎨' : '⚙️'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.pageScroll}
        contentContainerStyle={[styles.pageRow, { flexDirection: rowDir(lang) }]}
      >
        {config.pages.map((item) => {
          const active = page && item.id === page.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => onPage(item.id)}
              style={[
                styles.pageChip,
                {
                  borderColor: active ? theme.colors.accent : theme.colors.glassBorder,
                  backgroundColor: active ? hexAlpha(theme.colors.accent, 0.22) : theme.colors.glassTint,
                },
              ]}
            >
              <Text style={[styles.pageChipText, { color: active ? theme.colors.text : theme.colors.muted }]}>{item.name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {!page || page.buttons.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Glass theme={theme}>
            <Text style={[styles.emptyText, { color: theme.colors.muted }, align]}>{t('noButtons')}</Text>
          </Glass>
        </View>
      ) : (
        <Animated.View style={[styles.flex, { opacity: slide.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.4, 1, 0.4] }), transform: [{ translateX }] }]}>
          <ScrollView contentContainerStyle={[styles.grid, { padding, gap }]}>
            {page.buttons.map((button) => (
              <DeckKey key={button.id} button={button} theme={theme} size={size} onAction={onAction} />
            ))}
          </ScrollView>
        </Animated.View>
      )}

      <Text style={[styles.footer, { color: theme.colors.muted }, align]}>
        {status.state === 'connected' && !status.desktopOnline ? t('waitingForPc') : t('gestureHint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  brandRow: { alignItems: 'center', gap: 8 },
  brandLogo: { width: 28, height: 28, borderRadius: 8 },
  brandText: { fontSize: 17, fontWeight: '700' },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 18 },
  pageScroll: { flexGrow: 0, flexShrink: 0 },
  pageRow: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: 'center' },
  pageChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  pageChipText: { fontSize: 12.5, fontWeight: '600' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignContent: 'flex-start',
  },
  emptyWrap: { flex: 1, justifyContent: 'center', padding: 24 },
  emptyText: { fontSize: 14, lineHeight: 22 },
  footer: { fontSize: 11.5, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4 },
});
