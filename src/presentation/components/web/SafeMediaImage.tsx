import React, { useState } from 'react';
import { Image, ImageResizeMode, ImageStyle, StyleProp } from 'react-native';

interface SafeMediaImageProps {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  fallback: React.ReactNode;
}

/**
 * Renders a remote/local media image with automatic fallback UI when the asset
 * fails to load (e.g., 404 local upload or ERR_BLOCKED_BY_ORB external host).
 */
export const SafeMediaImage: React.FC<SafeMediaImageProps> = ({
  uri,
  style,
  resizeMode = 'cover',
  fallback,
}) => {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const trimmedUri = typeof uri === 'string' ? uri.trim() : '';

  if (!trimmedUri || failedUri === trimmedUri) {
    return <>{fallback}</>;
  }

  return (
    <Image
      source={{ uri: trimmedUri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailedUri(trimmedUri)}
    />
  );
};
