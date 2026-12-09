import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
  Alert,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto, isCarVehicle } from '../../context/MotoContext';
import { VehicleComponentType } from '../../../domain/entities/Vehicle';
import {
  VEHICLE_COMPONENT_NAMES,
  VEHICLE_COMPONENT_ICONS,
  getVehicleComponents,
  getVehicleComponentLifespan,
  calculateVehicleWearPercentage,
  getVehicleServiceStatus,
} from '../../../constants/vehicleTelemetry';
import { VehiclePlanningModal } from './VehiclePlanningModal';
import { VehicleTechSheetModal } from './VehicleTechSheetModal';
import { resolveMediaUri } from '../../../services/localMediaService';

interface VehicleDashboardTabProps {
  onNavigateTab: (tab: 'vehicle' | 'services' | 'wallet' | 'history' | 'profile', component?: VehicleComponentType) => void;
  onOpenReport: () => void;
  triggerOdoModal?: boolean;
  onConsumeOdoTrigger?: () => void;
}

const STATUS_STYLE = {
  operativo: { label: 'OPERATIVO', color: '#10B981', bg: 'rgba(16,185,129,0.16)' },
  mantenimiento: { label: 'EN TALLER', color: '#F59E0B', bg: 'rgba(245,158,11,0.16)' },
  parado: { label: 'DETENIDO', color: '#EF4444', bg: 'rgba(239,68,68,0.16)' },
};

export const VehicleDashboardTab: React.FC<VehicleDashboardTabProps> = ({
  onNavigateTab,
  onOpenReport,
  triggerOdoModal,
  onConsumeOdoTrigger,
}) => {
  const { colors, isDark } = useTheme();
  const {
    userVehicles,
    activeVehicle,
    selectVehicle,
    vehicleServices,
    addVehicleOdometer,
  } = useMyMoto();

  const { width: windowWidth } = useWindowDimensions();
  const isSmallPhone = windowWidth < 365;

  const [odoModalVisible, setOdoModalVisible] = useState(false);
  const [newOdoText, setNewOdoText] = useState('');
  const [odoNotes, setOdoNotes] = useState('');
  const [planningVisible, setPlanningVisible] = useState(false);
  const [planningInitialTab, setPlanningInitialTab] = useState<'calendar' | 'stats'>('calendar');
  const [techSheetVisible, setTechSheetVisible] = useState(false);

  useEffect(() => {
    if (triggerOdoModal) {
      setNewOdoText(activeVehicle ? String(activeVehicle.currentOdometer) : '0');
      setOdoNotes('');
      setOdoModalVisible(true);
      onConsumeOdoTrigger?.();
    }
  }, [triggerOdoModal, activeVehicle]);

  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const isCar = isCarVehicle(activeVehicle);
  const components = useMemo(() => getVehicleComponents(isCar), [isCar]);

  const scopedServices = useMemo(() => {
    if (!activeVehicle) return [];
    return vehicleServices.filter(s => s.vehicleId === activeVehicle.id);
  }, [vehicleServices, activeVehicle]);

  const wearAnalysis = useMemo(() => {
    if (!activeVehicle) return [];
    const curOdo = activeVehicle.currentOdometer || 0;
    return components.map(comp => {
      const compRecs = scopedServices.filter(s => s.type === comp);
      const isConfigured = compRecs.length > 0 || Boolean(activeVehicle.isFromAgency);
      const lastRecord = compRecs.length > 0
        ? compRecs.reduce((prev, curr) => (prev.odometer > curr.odometer ? prev : curr))
        : null;
      const lastOdo = lastRecord ? lastRecord.odometer : 0;
      const lifespan = getVehicleComponentLifespan(comp, isCar);
      const wear = isConfigured
        ? calculateVehicleWearPercentage(curOdo, lastOdo, comp, isCar, lifespan)
        : 0;
      const status = isConfigured
        ? getVehicleServiceStatus(wear)
        : { label: 'AJUSTAR', color: '#F59E0B', status: 'warning' as const };
      const kmSince = isConfigured ? Math.max(0, curOdo - lastOdo) : 0;
      const kmLeft = isConfigured ? Math.max(0, lastOdo + lifespan - curOdo) : lifespan;

      return {
        comp,
        name: VEHICLE_COMPONENT_NAMES[comp] || comp,
        icon: VEHICLE_COMPONENT_ICONS[comp] || 'build',
        wear,
        isConfigured,
        lastOdo,
        kmSince,
        kmLeft,
        lifespan,
        status,
      };
    });
  }, [activeVehicle, components, scopedServices, isCar]);

  const nearestMaintenance = useMemo(() => {
    const configured = wearAnalysis.filter(w => w.isConfigured);
    if (configured.length > 0) {
      return [...configured].sort((a, b) => a.wear - b.wear)[0];
    }
    return wearAnalysis[0] || null;
  }, [wearAnalysis]);

  const handleSaveOdometer = async () => {
    if (!activeVehicle) return;
    const val = parseFloat(newOdoText.replace(/[^0-9.]/g, ''));
    if (isNaN(val) || val < activeVehicle.currentOdometer) {
      Alert.alert(
        'Odómetro Inválido',
        `El kilometraje nuevo debe ser igual o mayor al actual (${activeVehicle.currentOdometer.toLocaleString()} km).`
      );
      return;
    }

    await addVehicleOdometer({
      vehicleId: activeVehicle.id,
      odometer: val,
      date: new Date().toISOString(),
      notes: odoNotes.trim() || 'Actualización desde app móvil',
    });

    setOdoModalVisible(false);
    setOdoNotes('');
  };

  if (!activeVehicle) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <MaterialCommunityIcons name="car-off" size={48} color={colors.onSurfaceVariant} />
        <Text style={{ fontFamily: F.bold, color: colors.onSurface, fontSize: 16, marginTop: 10 }}>
          Sin vehículo asignado
        </Text>
      </View>
    );
  }

  const cardBg = isDark ? '#151E32' : '#FFFFFF';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const statusMeta = STATUS_STYLE[activeVehicle.status] || STATUS_STYLE.operativo;
  const customHeroUri = resolveMediaUri(activeVehicle.customImageUri || activeVehicle.imageUrl);
  const heroSource = customHeroUri ? { uri: customHeroUri } : activeVehicle.catalogImageRes;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: isSmallPhone ? 12 : 16, paddingBottom: 110 }}
      showsVerticalScrollIndicator={false}
    >
      {userVehicles.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
        >
          {userVehicles.map(v => {
            const isSel = v.id === activeVehicle.id;
            return (
              <TouchableOpacity
                key={v.id}
                onPress={() => selectVehicle(v.id)}
                style={[
                  styles.vehPill,
                  {
                    backgroundColor: isSel ? colors.primary : cardBg,
                    borderColor: isSel ? colors.primary : colors.outlineVariant,
                  },
                ]}
              >
                <MaterialIcons
                  name={isCarVehicle(v) ? 'directions-car' : 'two-wheeler'}
                  size={15}
                  color={isSel ? colors.onPrimary : textSecondary}
                />
                <Text
                  style={{
                    fontFamily: F.bold,
                    fontSize: 11.5,
                    color: isSel ? colors.onPrimary : textPrimary,
                  }}
                >
                  {v.brand} {v.model} {v.plate ? `• ${v.plate}` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <LinearGradient
        colors={isDark ? ['#0D182F', '#16284C'] : ['#E0ECFF', '#F5F8FF']}
        style={[styles.heroCard, { borderColor: isDark ? 'rgba(56,189,248,0.22)' : '#BFDBFE' }]}
      >
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 10, letterSpacing: 1 }}>
              {isCar ? 'VEHÍCULO CORPORATIVO 4 RUEDAS' : 'MOTOCICLETA CORPORATIVA'}
            </Text>
            <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontSize: isSmallPhone ? 18 : 20, marginTop: 2 }} numberOfLines={1}>
              {activeVehicle.brand} {activeVehicle.model}
            </Text>
            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
              Año {activeVehicle.year} {activeVehicle.plate ? `• Placa: ${activeVehicle.plate}` : ''}
            </Text>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusMeta.color }} />
            <Text style={{ fontFamily: F.bold, color: statusMeta.color, fontSize: 10 }}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        <View style={styles.heroImageWrap}>
          {heroSource ? (
            <Image source={heroSource} style={styles.heroImage} resizeMode="contain" />
          ) : (
            <MaterialIcons
              name={isCar ? 'directions-car' : 'two-wheeler'}
              size={108}
              color={colors.primary}
            />
          )}
        </View>

        <View style={styles.heroBtnRow}>
          <TouchableOpacity
            onPress={onOpenReport}
            style={[
              styles.studioActionBtn,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF', borderWidth: 1, borderColor: colors.outlineVariant },
            ]}
            activeOpacity={0.85}
          >
            <MaterialIcons name="picture-as-pdf" size={16} color="#EF4444" />
            <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 11.5 }}>
              Expediente PDF
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
        <View style={styles.odoHeaderRow}>
          <View>
            <Text style={{ fontFamily: F.bold, color: textSecondary, fontSize: 10, letterSpacing: 0.8 }}>
              ODÓMETRO ACTUAL
            </Text>
            <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontSize: isSmallPhone ? 24 : 28, marginTop: 2 }}>
              {activeVehicle.currentOdometer.toLocaleString()}{' '}
              <Text style={{ fontSize: 14, color: colors.primary }}>km</Text>
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => {
              setNewOdoText(String(activeVehicle.currentOdometer));
              setOdoModalVisible(true);
            }}
            style={[styles.odoUpdateBtn, { backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : '#EFF6FF' }]}
          >
            <MaterialIcons name="add" size={16} color={colors.primary} />
            <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 11.5 }}>
              Actualizar Km
            </Text>
          </TouchableOpacity>
        </View>

        {nearestMaintenance && (
          <View style={[styles.nextServiceBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F8FAFC', borderColor: colors.outlineVariant }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <MaterialIcons name="notifications-active" size={16} color={nearestMaintenance.status.color} />
                <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 12 }} numberOfLines={1}>
                  Próximo: {nearestMaintenance.name}
                </Text>
              </View>
              <Text style={{ fontFamily: F.extrabold, color: nearestMaintenance.status.color, fontSize: 12 }}>
                {nearestMaintenance.isConfigured ? `${nearestMaintenance.wear}% vida` : 'AJUSTAR'}
              </Text>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0' }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${nearestMaintenance.isConfigured ? Math.max(6, nearestMaintenance.wear) : 15}%`,
                    backgroundColor: nearestMaintenance.status.color,
                  },
                ]}
              />
            </View>
            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 11, marginTop: 4 }}>
              {nearestMaintenance.isConfigured
                ? `Restan ~${nearestMaintenance.kmLeft.toLocaleString()} km antes de servicio`
                : 'Registra tu último servicio para activar telemetría exacta'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.bentoGrid}>
        <TouchableOpacity
          onPress={() => {
            setPlanningInitialTab('calendar');
            setPlanningVisible(true);
          }}
          style={[styles.bentoBtn, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}
          activeOpacity={0.8}
        >
          <View style={[styles.bentoIcon, { backgroundColor: 'rgba(59,130,246,0.14)' }]}>
            <MaterialIcons name="calendar-month" size={20} color="#3B82F6" />
          </View>
          <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 12.5, marginTop: 8 }}>
            Planificación
          </Text>
          <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 10.5, marginTop: 2 }}>
            Calendario y estadísticas
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setTechSheetVisible(true)}
          style={[styles.bentoBtn, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}
          activeOpacity={0.8}
        >
          <View style={[styles.bentoIcon, { backgroundColor: 'rgba(139,92,246,0.14)' }]}>
            <MaterialIcons name="description" size={20} color="#8B5CF6" />
          </View>
          <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 12.5, marginTop: 8 }}>
            Ficha Técnica
          </Text>
          <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 10.5, marginTop: 2 }}>
            Aceite, cauchos y OEM
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onNavigateTab('services', 'fuel')}
          style={[styles.bentoBtn, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}
          activeOpacity={0.8}
        >
          <View style={[styles.bentoIcon, { backgroundColor: 'rgba(245,158,11,0.14)' }]}>
            <MaterialIcons name="local-gas-station" size={20} color="#F59E0B" />
          </View>
          <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 12.5, marginTop: 8 }}>
            Combustible
          </Text>
          <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 10.5, marginTop: 2 }}>
            Cargar gasolina y litros
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onNavigateTab('wallet')}
          style={[styles.bentoBtn, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}
          activeOpacity={0.8}
        >
          <View style={[styles.bentoIcon, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
            <MaterialIcons name="account-balance-wallet" size={20} color="#10B981" />
          </View>
          <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 12.5, marginTop: 8 }}>
            Guantera Legal
          </Text>
          <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 10.5, marginTop: 2 }}>
            RCV, carnet y licencia
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 15, marginTop: 18, marginBottom: 10 }}>
        Vida Útil de Componentes ({wearAnalysis.length})
      </Text>

      <View style={{ gap: 10 }}>
        {wearAnalysis.map(item => (
          <TouchableOpacity
            key={item.comp}
            onPress={() => onNavigateTab('services', item.comp)}
            style={[styles.compCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={[styles.compIconCircle, { backgroundColor: `${item.status.color}1F` }]}>
                  <MaterialIcons name={item.icon as any} size={18} color={item.status.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 13 }}>
                    {item.name}
                  </Text>
                  <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 11 }}>
                    {item.isConfigured
                      ? `Recorrido: ${item.kmSince.toLocaleString()} km • Ciclo ${item.lifespan.toLocaleString()} km`
                      : 'Sin registro aún • Toca para ajustar'}
                  </Text>
                </View>
              </View>

              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: F.extrabold, color: item.status.color, fontSize: 13 }}>
                  {item.isConfigured ? `${item.wear}%` : 'AJUSTAR'}
                </Text>
                <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10 }}>
                  {item.isConfigured ? `${item.kmLeft.toLocaleString()} km` : 'Inicial'}
                </Text>
              </View>
            </View>

            <View style={[styles.progressTrack, { backgroundColor: isDark ? '#1E293B' : '#E2E8F0', marginTop: 8 }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${item.isConfigured ? Math.max(4, item.wear) : 0}%`,
                    backgroundColor: item.status.color,
                  },
                ]}
              />
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <Modal visible={odoModalVisible} transparent animationType="fade" onRequestClose={() => setOdoModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 17 }}>
              Actualizar Odómetro
            </Text>
            <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 12, marginTop: 4 }}>
              Actual: {activeVehicle.currentOdometer.toLocaleString()} km
            </Text>

            <TextInput
              style={[styles.input, { backgroundColor: isDark ? '#0B111E' : '#F1F5F9', color: textPrimary, fontFamily: F.bold }]}
              value={newOdoText}
              onChangeText={setNewOdoText}
              keyboardType="numeric"
              placeholder="Nuevo kilometraje"
              placeholderTextColor={textSecondary}
            />

            <TextInput
              style={[styles.input, { backgroundColor: isDark ? '#0B111E' : '#F1F5F9', color: textPrimary, fontFamily: F.regular }]}
              value={odoNotes}
              onChangeText={setOdoNotes}
              placeholder="Notas de ruta / actividad (opcional)"
              placeholderTextColor={textSecondary}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <TouchableOpacity
                onPress={() => setOdoModalVisible(false)}
                style={[styles.modalBtn, { borderWidth: 1, borderColor: colors.outlineVariant }]}
              >
                <Text style={{ fontFamily: F.semibold, color: textSecondary }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveOdometer}
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={{ fontFamily: F.bold, color: colors.onPrimary }}>Guardar Km</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <VehiclePlanningModal
        visible={planningVisible}
        onClose={() => setPlanningVisible(false)}
        initialTab={planningInitialTab}
        vehicle={activeVehicle}
      />

      <VehicleTechSheetModal
        visible={techSheetVisible}
        onClose={() => setTechSheetVisible(false)}
        vehicle={activeVehicle}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  vehPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  heroCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroImageWrap: { height: 155, justifyContent: 'center', alignItems: 'center', marginVertical: 10 },
  heroImage: { width: '92%', height: '100%' },
  heroBtnRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  studioActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
  },
  sectionCard: { borderRadius: 20, padding: 16, borderWidth: 1, marginBottom: 14 },
  odoHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  odoUpdateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  nextServiceBox: { marginTop: 14, padding: 12, borderRadius: 14, borderWidth: 1 },
  progressTrack: { height: 7, borderRadius: 4, overflow: 'hidden', marginTop: 6 },
  progressFill: { height: '100%', borderRadius: 4 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  bentoBtn: { width: '48.4%', borderRadius: 18, padding: 14, borderWidth: 1 },
  bentoIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  compCard: { borderRadius: 16, padding: 14, borderWidth: 1 },
  compIconCircle: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  modalBox: { borderRadius: 22, padding: 20, borderWidth: 1 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, marginTop: 12 },
  modalBtn: { flex: 1, height: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
});
