import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  MediaFolder,
  isStoredLocalPath,
  resolveMediaUri,
  uploadImageToPredefinedPath,
} from '../../../services/localMediaService';

interface ImageUploaderProps {
  label: string;
  imageUri?: string;
  onImageChange: (uri: string) => void;
  presetImages?: { label: string; uri: string }[];
  isDark?: boolean;
  folder?: MediaFolder;
  compressOnWeb?: boolean;
  uploadButtonLabel?: string;
  emptyLabel?: string;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({
  label,
  imageUri,
  onImageChange,
  presetImages = [],
  isDark = false,
  folder = 'general',
  compressOnWeb = true,
  uploadButtonLabel,
  emptyLabel,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const F = {
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const handleUploadDataUrl = async (rawDataUrl: string, fileName?: string) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const saved = await uploadImageToPredefinedPath(rawDataUrl, {
        folder,
        fileName,
        compressOnWeb,
      });
      onImageChange(saved.relativePath);
    } catch (err: any) {
      setUploadError(
        err?.message ||
          'No se pudo guardar la imagen en la ruta local /uploads. Verifica que el servidor de medios esté activo.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handlePickLocalImage = async () => {
    setUploadError(null);
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e: any) => {
          const file = e.target?.files?.[0];
          if (file) {
            const reader = new FileReader();
            reader.onload = async (event) => {
              const result = event.target?.result as string;
              if (result) {
                await handleUploadDataUrl(result, file.name);
              }
            };
            reader.readAsDataURL(file);
          }
        };
        input.click();
      }
    } else {
      try {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permission.granted) {
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [16, 9],
            quality: 0.8,
            base64: true,
          });
          if (!result.canceled && result.assets && result.assets[0]) {
            const asset = result.assets[0];
            if (asset.base64) {
              const mime = asset.mimeType || 'image/jpeg';
              await handleUploadDataUrl(`data:${mime};base64,${asset.base64}`, asset.fileName || undefined);
            } else {
              onImageChange(asset.uri);
            }
          }
        }
      } catch (err: any) {
        setUploadError(err?.message || 'Error seleccionando imagen.');
      }
    }
  };

  const cardBg = isDark ? '#18181D' : '#F8FAFC';
  const borderCol = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
  const textColor = isDark ? '#FAFAFA' : '#001136';
  const subtextColor = isDark ? '#A1A1AA' : '#4b5f84';
  const displayUri = resolveMediaUri(imageUri);

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { fontFamily: F.semibold, color: subtextColor }]}>
        {label}
      </Text>

      {/* Main Preview Box & Actions */}
      <View style={[styles.uploadBox, { backgroundColor: cardBg, borderColor: uploadError ? '#EF4444' : borderCol }]}>
        {isUploading ? (
          <View style={styles.placeholderContainer}>
            <ActivityIndicator size="small" color={isDark ? '#FAFAFA' : '#1F2E54'} />
            <Text style={{ fontFamily: F.semibold, color: subtextColor, fontSize: 10, marginTop: 4, textAlign: 'center' }}>
              Guardando...
            </Text>
          </View>
        ) : displayUri ? (
          <View style={styles.previewContainer}>
            <Image
              source={{ uri: displayUri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => {
                setUploadError(null);
                onImageChange('');
              }}
              activeOpacity={0.8}
            >
              <MaterialIcons name="close" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.placeholderContainer}>
            <MaterialIcons name="add-photo-alternate" size={32} color={subtextColor} />
            <Text style={{ fontFamily: F.medium, color: subtextColor, fontSize: 12, marginTop: 4, textAlign: 'center' }}>
              {emptyLabel || 'Ninguna imagen seleccionada'}
            </Text>
          </View>
        )}

        {/* Action Controls */}
        <View style={styles.controlsCol}>
          <TouchableOpacity
            style={[styles.uploadBtn, { backgroundColor: isDark ? '#FAFAFA' : '#001136', opacity: isUploading ? 0.65 : 1 }]}
            onPress={handlePickLocalImage}
            disabled={isUploading}
            activeOpacity={0.85}
          >
            <MaterialIcons
              name="file-upload"
              size={18}
              color={isDark ? '#09090B' : '#FFFFFF'}
            />
            <Text style={{ fontFamily: F.bold, color: isDark ? '#09090B' : '#FFFFFF', fontSize: 12 }}>
              {isUploading
                ? 'Guardando en /uploads...'
                : displayUri
                ? 'Cambiar Imagen'
                : (uploadButtonLabel || 'Subir Imagen del Equipo')}
            </Text>
          </TouchableOpacity>

          {/* Saved local path indicator */}
          {isStoredLocalPath(imageUri) ? (
            <View style={[styles.savedPathBadge, { borderColor: 'rgba(16, 185, 129, 0.35)', backgroundColor: 'rgba(16, 185, 129, 0.10)' }]}>
              <MaterialIcons name="folder" size={14} color="#10B981" />
              <Text style={{ fontFamily: F.semibold, color: '#10B981', fontSize: 10.5, flex: 1 }} numberOfLines={1}>
                Ruta local: {imageUri}
              </Text>
            </View>
          ) : (
            <View style={[styles.urlInputRow, { borderColor: borderCol }]}>
              <MaterialIcons name="link" size={16} color={subtextColor} />
              <TextInput
                style={[styles.urlInput, { color: textColor, fontFamily: F.medium }]}
                value={imageUri?.startsWith('http') ? imageUri : ''}
                onChangeText={(txt) => {
                  setUploadError(null);
                  onImageChange(txt);
                }}
                placeholder="O pegar URL externa de imagen..."
                placeholderTextColor={subtextColor}
                autoCapitalize="none"
              />
            </View>
          )}
        </View>
      </View>

      {uploadError && (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={15} color="#EF4444" />
          <Text style={{ fontFamily: F.semibold, color: '#EF4444', fontSize: 11, flex: 1 }}>
            {uploadError}
          </Text>
        </View>
      )}

      {/* Preset Suggestions (if available) */}
      {presetImages.length > 0 && (
        <View style={styles.presetsRow}>
          <Text style={{ fontFamily: F.medium, color: subtextColor, fontSize: 11 }}>
            Sugerencias corporativas:
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {presetImages.map((preset, idx) => (
              <TouchableOpacity
                key={idx}
                style={[
                  styles.presetChip,
                  { backgroundColor: cardBg, borderColor: borderCol },
                  imageUri === preset.uri && { borderColor: '#00ae78', borderWidth: 1.5 },
                ]}
                onPress={() => onImageChange(preset.uri)}
              >
                <Text style={{ fontFamily: F.semibold, color: textColor, fontSize: 10 }}>
                  {preset.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 6,
  },
  label: {
    fontSize: 12,
    marginBottom: 6,
  },
  uploadBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  previewContainer: {
    width: 90,
    height: 70,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderContainer: {
    width: 90,
    height: 70,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 4,
  },
  controlsCol: {
    flex: 1,
    gap: 8,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  savedPathBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  urlInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  urlInput: {
    flex: 1,
    fontSize: 11,
    padding: 2,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  presetsRow: {
    marginTop: 6,
    gap: 4,
  },
  presetChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
});
