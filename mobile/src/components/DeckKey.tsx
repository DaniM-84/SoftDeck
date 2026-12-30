import { useEffect, useRef } from 'react';
import { Animated, Image, PanResponder, StyleSheet, Text, View } from 'react-native';
import type { Action, ActionSlot, DeckButton, DeckTheme } from '@softdeck/shared';
import { dragDirection, resolveRelease } from '../lib/gesture';
import { hexAlpha } from '../theme';

interface Props {
  button: DeckButton;
  theme: DeckTheme;
  size: number;
  onAction: (slot: ActionSlot, action: Action) => void;
}

/**
 * One deck key with three gestures:
 * tap -> press action, long press -> hold action, drag up/down -> dragUp/dragDown action.
 */
export function DeckKey({ button, theme, size, onAction }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(1)).current;
  const fired = useRef(false);
  const startedAt = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const buttonRef = useRef(button);
  buttonRef.current = button;
  const animRef = useRef(theme.animations);
  animRef.current = theme.animations;

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );

  const animateScale = (to: number) => {
    Animated.timing(scale, {
      toValue: to,
      duration: animRef.current.pressMs,
      useNativeDriver: true,
    }).start();
  };

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };

  const fire = (slot: ActionSlot, action: Action) => {
    fired.current = true;
    animateScale(1);
    onActionRef.current(slot, action);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const current = buttonRef.current;
        fired.current = false;
        startedAt.current = Date.now();
        animateScale(0.92);
        if (animRef.current.ripple) {
          ripple.setValue(0);
          Animated.timing(ripple, { toValue: 1, duration: 420, useNativeDriver: true }).start();
        }
        if (current.hold) {
          holdTimer.current = setTimeout(() => {
            const latest = buttonRef.current;
            if (fired.current || !latest.hold) return;
            fire('hold', latest.hold);
          }, 450);
        }
      },
      onPanResponderMove: (_event, gesture) => {
        const dir = dragDirection(gesture.dx, gesture.dy);
        if (!dir || fired.current) return;
        const current = buttonRef.current;
        const action = current[dir];
        if (!action) return;
        clearHold();
        fire(dir, action);
      },
      onPanResponderRelease: () => {
        clearHold();
        animateScale(1);
        if (fired.current) return;
        const current = buttonRef.current;
        const result = resolveRelease(current, Date.now() - startedAt.current);
        if (result) fire(result.slot, result.action);
      },
      onPanResponderTerminate: () => {
        clearHold();
        animateScale(1);
      },
    }),
  ).current;

  const tint = button.color || theme.colors.accent;
  const radius = Math.max(12, theme.radius * 0.85);

  return (
    <Animated.View
      {...responder.panHandlers}
      style={[
        styles.key,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderColor: theme.colors.glassBorder,
          backgroundColor: hexAlpha(tint, 0.2),
          shadowColor: tint,
          transform: [{ scale }],
        },
      ]}
    >
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: theme.colors.glassTint }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ripple,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: theme.colors.accent,
            opacity: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1.15] }) }],
          },
        ]}
      />
      {button.icon ? (
        <Image
          source={{ uri: button.icon }}
          resizeMode="contain"
          style={{ width: Math.min(54, size * 0.44), height: Math.min(54, size * 0.44), marginBottom: 6 }}
        />
      ) : (
        <Text style={[styles.emoji, { fontSize: Math.min(40, size * 0.3) }]}>{button.emoji || '✨'}</Text>
      )}
      <Text numberOfLines={2} style={[styles.label, { color: theme.colors.text }]}>
        {button.label || '—'}
      </Text>
      {button.hold ? <Text style={[styles.badge, { color: theme.colors.muted }]}>hold</Text> : null}
      {(button.dragUp || button.dragDown) && (
        <Text style={[styles.badge, styles.badgeBottom, { color: theme.colors.muted }]}>
          {button.dragUp ? '↑' : ''}
          {button.dragDown ? '↓' : ''}
        </Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  key: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    padding: 8,
    overflow: 'hidden',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  ripple: {
    position: 'absolute',
    borderWidth: 2,
  },
  emoji: {
    lineHeight: undefined,
    marginBottom: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: 7,
    right: 8,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  badgeBottom: {
    top: undefined,
    bottom: 6,
    right: undefined,
    fontSize: 11,
  },
});
