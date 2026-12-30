import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import type { DeckTheme } from '@softdeck/shared';

interface Props {
  theme: DeckTheme;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Glass panel. iOS and web use a real blur; on Android the panel is tinted and translucent
 * (a real blur needs a BlurTargetView around the content behind it).
 */
export function Glass({ theme, children, style }: Props) {
  const radius = Math.min(theme.radius, 28);
  const base: StyleProp<ViewStyle> = [
    styles.panel,
    {
      borderRadius: radius,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.glassTint,
    },
    style,
  ];
  if (Platform.OS === 'android') return <View style={base}>{children}</View>;
  return (
    <BlurView intensity={Math.max(10, theme.blur)} tint="dark" style={base}>
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1,
    padding: 14,
    overflow: 'hidden',
  },
});
