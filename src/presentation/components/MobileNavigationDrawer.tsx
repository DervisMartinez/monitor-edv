import React, { useEffect, useState } from 'react';
import {
  Animated,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import {
  MUST_LP1600_MANUAL_PATH,
  MUST_LP1600_MANUAL_SOURCE_URL,
} from '../../constants/inverterBattery';
import { resolveDownloadUrl } from '../../services/localMediaService';

const F = {
  extrabold: 'Montserrat_800ExtraBold',
  bold: 'Montserrat_700Bold',
  semibold: 'Montserrat_600SemiBold',
  medium: 'Montserrat_500Medium',
  regular: 'Montserrat_400Regular',
};

const getRoleLabel = (role?: string): string => {
  if (role === 'superadmin') return 'Super Admin';
  if (role === 'tecnico') return 'Técnico';
  return 'Operador';
};

export interface MobileNavigationDrawerProps {
  visible: boolean;
  onClose: () => void;
  moduleMode: 'generator' | 'battery' | 'vehicle';
  hasAssignedVehicles: boolean;
  currentUser: {
    id?: string;
    fullName?: string;
    email?: string;
    role?: string;
  } | null | undefined;
  onSelectGenerator: () => void;
  onSelectBattery: () => void;
  onOpenBatteryCapture: () => void;
  onSelectVehicle: () => void;
  onSelectProfile: () => void;
}

export const MobileNavigationDrawer: React.FC<MobileNavigationDrawerProps> = ({
  visible,
  onClose,
  moduleMode,
  hasAssignedVehicles,
  currentUser,
  onSelectGenerator,
  onSelectBattery,
  onOpenBatteryCapture,
  onSelectVehicle,
  onSelectProfile,
}) => {
  const { colors, isDark, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [slideX] = useState(() => new Animated.Value(-310));
  const [downloadingManual, setDownloadingManual] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      slideX.setValue(-310);
      Animated.timing(slideX, {
        toValue: 0,
        duration: 210,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
  }, [visible, slideX]);

  const handleDownloadManual = async () => {
    if (downloadingManual) return;
    setDownloadStatus(null);
    const localUrl = resolveDownloadUrl(MUST_LP1600_MANUAL_PATH);
    const targetUrl = localUrl || MUST_LP1600_MANUAL_SOURCE_URL;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      setDownloadingManual(true);
      try {
        const res = await fetch(targetUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = 'Must-LP1600-LiFePO4-Manual.pdf';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
        setDownloadStatus('Descargado: Must-LP1600-LiFePO4-Manual.pdf');
      } catch {
        try {
          const anchor = document.createElement('a');
          anchor.href = targetUrl;
          anchor.download = 'Must-LP1600-LiFePO4-Manual.pdf';
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          setDownloadStatus('Abriendo manual Must LP1600 PDF...');
        } catch {
          setDownloadStatus('No se pudo descargar el manual PDF.');
        }
      } finally {
        setDownloadingManual(false);
      }
      return;
    }

    try {
      const canOpen = await Linking.canOpenURL(targetUrl);
      await Linking.openURL(canOpen ? targetUrl : MUST_LP1600_MANUAL_SOURCE_URL);
      setDownloadStatus('Abriendo descarga del manual PDF...');
    } catch {
      setDownloadStatus('No se pudo abrir el enlace de descarga del manual.');
    }
  };

  if (!visible) return null;

  const surfaceBg = colors.surface;
  const subBg = isDark ? '#1A202E' : '#F1F5F9';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : '#E2E8F0';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const accentPrimary = isDark ? '#60A5FA' : '#001136';

  const userName = currentUser?.fullName?.trim() || 'Usuario EDV';
  const userEmail = currentUser?.email?.trim() || 'sin-correo@edv.local';
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.modalOuter}>
        <View style={styles.phoneFrameAlign}>
          <TouchableOpacity
            style={styles.backdrop}
            activeOpacity={1}
            onPress={onClose}
          />

          <Animated.View
            style={[
              styles.drawerPanel,
              {
                backgroundColor: surfaceBg,
                borderRightColor: borderCol,
                paddingTop: Math.max(insets.top + 12, 18),
                paddingBottom: Math.max(insets.bottom + 14, 18),
                transform: [{ translateX: slideX }],
              },
            ]}
          >
            {/* Header del cajón de navegación */}
            <View style={[styles.drawerHeader, { borderBottomColor: borderCol }]}>
              <View style={styles.brandRow}>
                <View style={[styles.brandIcon, { backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : '#001136' }]}>
                  <MaterialCommunityIcons
                    name="lightning-bolt"
                    size={18}
                    color={isDark ? '#38BDF8' : '#FFFFFF'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.brandTitle, { color: textPrimary, fontFamily: F.extrabold }]}>
                    EDV Monitor
                  </Text>
                  <Text style={[styles.brandSub, { color: textSecondary, fontFamily: F.medium }]}>
                    Menú de Navegación
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: subBg }]}
                accessibilityLabel="Cerrar menú"
              >
                <MaterialIcons name="close" size={20} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.drawerScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Usuario en sesión */}
              <View style={[styles.userCard, { backgroundColor: subBg, borderColor: borderCol }]}>
                <View style={[styles.avatarCircle, { backgroundColor: accentPrimary }]}>
                  <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: isDark ? '#001136' : '#FFFFFF' }}>
                    {userInitial}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.userName, { color: textPrimary, fontFamily: F.bold }]} numberOfLines={1}>
                    {userName}
                  </Text>
                  <Text style={[styles.userEmail, { color: textSecondary, fontFamily: F.regular }]} numberOfLines={1}>
                    {userEmail}
                  </Text>
                </View>
                <View style={[styles.roleBadge, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
                  <Text style={{ fontFamily: F.bold, fontSize: 10, color: '#10B981' }}>
                    {getRoleLabel(currentUser?.role)}
                  </Text>
                </View>
              </View>

              {/* Módulos principales */}
              <Text style={[styles.sectionLabel, { color: textSecondary, fontFamily: F.bold }]}>
                SECCIONES DEL SISTEMA
              </Text>

              <View style={styles.navList}>
                <TouchableOpacity
                  onPress={() => {
                    onSelectGenerator();
                    onClose();
                  }}
                  style={[
                    styles.navItem,
                    {
                      backgroundColor: moduleMode === 'generator' ? (isDark ? 'rgba(96,165,250,0.16)' : '#EFF6FF') : 'transparent',
                      borderColor: moduleMode === 'generator' ? accentPrimary : 'transparent',
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="engine"
                    size={20}
                    color={moduleMode === 'generator' ? accentPrimary : textSecondary}
                  />
                  <Text
                    style={[
                      styles.navItemText,
                      {
                        fontFamily: moduleMode === 'generator' ? F.bold : F.semibold,
                        color: moduleMode === 'generator' ? accentPrimary : textPrimary,
                      },
                    ]}
                  >
                    Planta Eléctrica
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    onSelectBattery();
                    onClose();
                  }}
                  style={[
                    styles.navItem,
                    {
                      backgroundColor: moduleMode === 'battery' ? 'rgba(2, 132, 199, 0.14)' : 'transparent',
                      borderColor: moduleMode === 'battery' ? '#0284C7' : 'transparent',
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="battery-charging-high"
                    size={20}
                    color={moduleMode === 'battery' ? '#0284C7' : textSecondary}
                  />
                  <Text
                    style={[
                      styles.navItemText,
                      {
                        fontFamily: moduleMode === 'battery' ? F.bold : F.semibold,
                        color: moduleMode === 'battery' ? '#0284C7' : textPrimary,
                      },
                    ]}
                  >
                    Baterías Must LP1600
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    onOpenBatteryCapture();
                    onClose();
                  }}
                  style={styles.navItem}
                >
                  <MaterialIcons name="photo-camera" size={20} color="#10B981" />
                  <Text style={[styles.navItemText, { fontFamily: F.semibold, color: textPrimary }]}>
                    Tomar Foto y Reportar Carga
                  </Text>
                </TouchableOpacity>

                {hasAssignedVehicles && (
                  <TouchableOpacity
                    onPress={() => {
                      onSelectVehicle();
                      onClose();
                    }}
                    style={[
                      styles.navItem,
                      {
                        backgroundColor: moduleMode === 'vehicle' ? 'rgba(139, 92, 246, 0.14)' : 'transparent',
                        borderColor: moduleMode === 'vehicle' ? '#8B5CF6' : 'transparent',
                      },
                    ]}
                  >
                    <MaterialIcons
                      name="two-wheeler"
                      size={20}
                      color={moduleMode === 'vehicle' ? '#8B5CF6' : textSecondary}
                    />
                    <Text
                      style={[
                        styles.navItemText,
                        {
                          fontFamily: moduleMode === 'vehicle' ? F.bold : F.semibold,
                          color: moduleMode === 'vehicle' ? '#8B5CF6' : textPrimary,
                        },
                      ]}
                    >
                      Flota de Vehículos
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={() => {
                    onSelectProfile();
                    onClose();
                  }}
                  style={styles.navItem}
                >
                  <MaterialIcons name="person" size={20} color={textSecondary} />
                  <Text style={[styles.navItemText, { fontFamily: F.semibold, color: textPrimary }]}>
                    Mi Perfil y Cuenta
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Documentación técnica y botón Descargar Manual */}
              <Text style={[styles.sectionLabel, { color: textSecondary, fontFamily: F.bold, marginTop: 10 }]}>
                DOCUMENTACIÓN TÉCNICA
              </Text>

              <View style={[styles.manualCard, { backgroundColor: subBg, borderColor: borderCol }]}>
                <View style={styles.manualCardTop}>
                  <View style={[styles.pdfBadge, { backgroundColor: 'rgba(239, 68, 68, 0.14)' }]}>
                    <MaterialIcons name="picture-as-pdf" size={22} color="#EF4444" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.manualTitle, { color: textPrimary, fontFamily: F.bold }]}>
                      Manual Must LP1600 LiFePO4
                    </Text>
                    <Text style={[styles.manualSub, { color: textSecondary, fontFamily: F.regular }]}>
                      Serie 24V / 48V · Módulos 200Ah · ≥6,000 ciclos · Instalación y BMS (PDF 1.4 MB)
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={handleDownloadManual}
                  disabled={downloadingManual}
                  activeOpacity={0.88}
                  style={[styles.downloadBtn, { backgroundColor: accentPrimary, opacity: downloadingManual ? 0.68 : 1 }]}
                >
                  <MaterialIcons
                    name="file-download"
                    size={19}
                    color={isDark ? '#001136' : '#FFFFFF'}
                  />
                  <Text
                    style={{
                      fontFamily: F.extrabold,
                      fontSize: 13,
                      color: isDark ? '#001136' : '#FFFFFF',
                    }}
                  >
                    {downloadingManual ? 'Descargando PDF...' : 'Descargar Manual'}
                  </Text>
                </TouchableOpacity>

                {downloadStatus && (
                  <View style={styles.downloadStatusRow}>
                    <MaterialIcons name="check-circle" size={14} color="#10B981" />
                    <Text style={{ fontFamily: F.semibold, fontSize: 11, color: '#10B981', flex: 1 }}>
                      {downloadStatus}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>

            {/* Footer del cajón: tema claro/oscuro */}
            <View style={[styles.drawerFooter, { borderTopColor: borderCol }]}>
              <TouchableOpacity
                onPress={toggleTheme}
                style={[styles.themeBtn, { backgroundColor: subBg, borderColor: borderCol }]}
              >
                <MaterialIcons
                  name={isDark ? 'light-mode' : 'dark-mode'}
                  size={17}
                  color={textPrimary}
                />
                <Text style={{ fontFamily: F.semibold, fontSize: 12.5, color: textPrimary }}>
                  {isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOuter: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
  },
  phoneFrameAlign: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  drawerPanel: {
    width: 300,
    maxWidth: '84%',
    height: '100%',
    borderRightWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 20,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 15,
    letterSpacing: -0.2,
  },
  brandSub: {
    fontSize: 11,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  drawerScroll: {
    padding: 16,
    gap: 12,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userName: {
    fontSize: 13,
  },
  userEmail: {
    fontSize: 11,
    marginTop: 1,
  },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sectionLabel: {
    fontSize: 10.5,
    letterSpacing: 0.5,
    marginTop: 4,
  },
  navList: {
    gap: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  navItemText: {
    fontSize: 13.5,
  },
  manualCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 11,
  },
  manualCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  pdfBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualTitle: {
    fontSize: 13,
  },
  manualSub: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 11,
  },
  downloadStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  drawerFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
});
