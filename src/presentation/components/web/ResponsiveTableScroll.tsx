import React from 'react';
import { Platform, ScrollView, StyleProp, View, ViewStyle } from 'react-native';

interface ResponsiveTableScrollProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Renders a native horizontal scroll container on mobile and a CSS overflow-x
 * wrapper on web so `width: '100%'` children expand to the card edge without
 * inflating to intrinsic max-content width on desktop.
 */
export const ResponsiveTableScroll: React.FC<ResponsiveTableScrollProps> = ({
  children,
  style,
}) => {
  if (Platform.OS === 'web') {
    return (
      <View style={[{ width: '100%', overflowX: 'auto' } as unknown as ViewStyle, style]}>
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator
      style={style}
      contentContainerStyle={{ flexGrow: 1 }}
    >
      {children}
    </ScrollView>
  );
};
