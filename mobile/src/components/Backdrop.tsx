import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { DeckTheme } from '@softdeck/shared';
import { hexAlpha } from '../theme';

interface Props {
  theme: DeckTheme;
  animate: boolean;
}

/** Animated background: two drifting neon glows behind a dark glass gradient. */
export function Backdrop({ theme, animate }: Props) {
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!animate) {
      drift.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 7000, useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 7000, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animate, drift]);

  const shiftX = drift.interpolate({ inputRange: [0, 1], outputRange: [-36, 42] });
  const shiftY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 40] });
  const scale = drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bgFrom }]} />
      <Animated.View
        style={[
          styles.glow,
          {
            top: -110,
            left: -90,
            backgroundColor: theme.colors.glowA,
            opacity: 0.34,
            transform: [{ translateX: shiftX }, { translateY: shiftY }, { scale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.glow,
          {
            bottom: -140,
            right: -110,
            backgroundColor: theme.colors.glowB,
            opacity: 0.3,
            transform: [{ translateX: shiftY }, { translateY: shiftX }, { scale }],
          },
        ]}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: hexAlpha(theme.colors.bgTo, 0.62) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: {
    position: 'absolute',
    width: 400,
    height: 400,
    borderRadius: 200,
  },
});
