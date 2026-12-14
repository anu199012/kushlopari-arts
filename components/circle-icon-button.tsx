import { Ionicons } from '@expo/vector-icons';
import React, { ComponentProps, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

const SIZE = 40; // tap target (kept at 40px for easy tapping)
const CIRCLE = 32; // visible circle
const useNativeDriver = Platform.OS !== 'web';

type Props = {
  icon: ComponentProps<typeof Ionicons>['name'];
  /** Used for the hover tooltip and the accessibility label. */
  label: string;
  onPress: () => void;
  /** Highlight the button, e.g. when its parent card is hovered. */
  highlighted?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Subtle circular icon button for the dark gallery theme.
 * Hover (web): background highlight, slight scale-up and a tooltip with `label`.
 * Press (all platforms): slight scale-down for tactile feedback.
 */
export function CircleIconButton({
  icon,
  label,
  onPress,
  highlighted = false,
  disabled = false,
  style,
}: Props) {
  const [hovered, setHovered] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) =>
    Animated.spring(scale, {
      toValue,
      speed: 40,
      bounciness: 6,
      useNativeDriver,
    }).start();

  const lit = !disabled && (hovered || highlighted);

  return (
    <View style={[styles.wrap, style]}>
      {hovered && !disabled ? (
        <View style={styles.tooltip} pointerEvents="none">
          <Text style={styles.tooltipText} numberOfLines={1}>
            {label}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={onPress}
        disabled={disabled}
        onHoverIn={() => {
          setHovered(true);
          if (!disabled) animateTo(1.08);
        }}
        onHoverOut={() => {
          setHovered(false);
          animateTo(1);
        }}
        onPressIn={() => animateTo(0.94)}
        onPressOut={() => animateTo(hovered ? 1.08 : 1)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        aria-label={label}
        style={[styles.hitArea, disabled && styles.disabled]}
      >
        <Animated.View
          style={[
            styles.circle,
            lit && styles.circleLit,
            { transform: [{ scale }] },
          ]}
        >
          <Ionicons name={icon} size={17} color="#fff" />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  hitArea: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  disabled: {
    opacity: 0.35,
    cursor: 'auto',
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  circleLit: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderColor: 'rgba(255, 255, 255, 0.6)',
  },
  tooltip: {
    position: 'absolute',
    bottom: SIZE + 2,
    right: 0,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(20, 20, 20, 0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    zIndex: 10,
  },
  tooltipText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
});
