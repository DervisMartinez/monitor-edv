import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
  Animated,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useMyMoto, isCarVehicle } from '../context/MotoContext';
import { Vehicle, VehicleComponentType } from '../../domain/entities/Vehicle';
import {
  VEHICLE_COMPONENT_NAMES,
  getVehicleComponentLifespan,
  calculateVehicleWearPercentage,
  getVehicleServiceStatus,
} from '../../constants/vehicleTelemetry';
import { getVehicleSpecs } from '../../data/specs';
import { resolveMediaUri } from '../../services/localMediaService';

interface MotoInspectionModalProps {
  visible: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
  onOpenQuickService?: (componentId: VehicleComponentType) => void;
}

interface HotspotConfig {
  id: VehicleComponentType;
  title: string;
  sub: string;
  topPct: number;
  leftPct: number;
  icon: string;
  tip: string;
}

const MOTO_HOTSPOTS: HotspotConfig[] = [
  {
    id: 'oil',
    title: 'Aceite de Motor',
    sub: 'Cárter & Lubricación 4T',
    topPct: 60,
    leftPct: 50,
    icon: 'opacity',
    tip: 'Verificar nivel de aceite en el ojo visor con la moto nivelada cada 500 km.',
  },
  {
    id: 'spark_plugs',
    title: 'Bujía',
    sub: 'Encendido & Culata',
    topPct: 45,
    leftPct: 53,
    icon: 'flash-on',
    tip: 'Electrodo limpio café claro indica combustión óptima.',
  },
  {
    id: 'air_filter',
    title: 'Filtro de Aire',
    sub: 'Caja de Admisión',
    topPct: 48,
    leftPct: 40,
    icon: 'air',
    tip: 'Sopletear o reemplazar según polvo de la ruta corporativa.',
  },
  {
    id: 'chain',
    title: 'Kit de Arrastre',
    sub: 'Cadena, Piñón & Catalina',
    topPct: 67,
    leftPct: 26,
    icon: 'link',
    tip: 'Mantener holgura de 20–30 mm y lubricar tras lluvias.',
  },
  {
    id: 'brakes_front',
    title: 'Freno Delantero',
    sub: 'Caliper & Pastillas',
    topPct: 71,
    leftPct: 76,
    icon: 'build',
    tip: 'Inspeccionar pastillas cuando el espesor sea menor a 2 mm.',
  },
  {
    id: 'brakes_rear',
    title: 'Freno Trasero',
    sub: 'Bandas / Disco Posterior',
    topPct: 70,
    leftPct: 19,
    icon: 'build',
    tip: 'Ajustar varilla o pastillas para frenado progresivo sin chillidos.',
  },
  {
    id: 'tires_front',
    title: 'Caucho Delantero',
    sub: 'Banda & Presión Frontal',
    topPct: 79,
    leftPct: 80,
    icon: 'album',
    tip: 'Mantener presión recomendada en frío (28–30 PSI).',
  },
  {
    id: 'tires_rear',
    title: 'Caucho Trasero',
    sub: 'Tracción Posterior',
    topPct: 77,
    leftPct: 14,
    icon: 'album',
    tip: 'Revisar profundidad de canales y presión (32 PSI).',
  },
];

const CAR_HOTSPOTS: HotspotConfig[] = [
  {
    id: 'oil',
    title: 'Aceite de Motor',
    sub: 'Motor & Filtro Lubricante',
    topPct: 47,
    leftPct: 74,
    icon: 'opacity',
    tip: 'Reemplazar aceite + filtro según intervalo OEM para proteger el motor.',
  },
  {
    id: 'timing_belt',
    title: 'Correa de Tiempo',
    sub: 'Distribución & Tensores',
    topPct: 50,
    leftPct: 81,
    icon: 'sync',
    tip: 'Componente crítico: respetar límite de kilometraje del fabricante.',
  },
  {
    id: 'coolant',
    title: 'Refrigerante',
    sub: 'Radiador & Termostato',
    topPct: 44,
    leftPct: 87,
    icon: 'ac-unit',
    tip: 'Revisar nivel en vaso de expansión en frío; usar refrigerante 50/50.',
  },
  {
    id: 'battery',
    title: 'Batería 12V',
    sub: 'Arranque & Bornes',
    topPct: 43,
    leftPct: 68,
    icon: 'battery-charging-full',
    tip: 'Voltaje en reposo ideal entre 12.6V y 12.8V.',
  },
  {
    id: 'air_filter',
    title: 'Filtro de Aire / Cabina',
    sub: 'Admisión & A/C',
    topPct: 41,
    leftPct: 60,
    icon: 'air',
    tip: 'Un filtro limpio mejora el rendimiento de combustible hasta 8%.',
  },
  {
    id: 'spark_plugs',
    title: 'Bujías',
    sub: 'Ignición del Motor',
    topPct: 45,
    leftPct: 78,
    icon: 'flash-on',
    tip: 'Verificar calibración y estado de cables/bobinas.',
  },
  {
    id: 'shock_absorbers',
    title: 'Amortiguadores',
    sub: 'Suspensión & Tren',
    topPct: 61,
    leftPct: 70,
    icon: 'build',
    tip: 'Inspeccionar fugas de aceite y estabilidad en baches.',
  },
  {
    id: 'brakes_front',
    title: 'Frenos Delanteros',
    sub: 'Discos & Pastillas',
    topPct: 67,
    leftPct: 76,
    icon: 'build',
    tip: 'Revisar espesor de pastillas y líquido DOT 4.',
  },
  {
    id: 'tires_front',
    title: 'Cauchos Delanteros',
    sub: 'Alineación & Presión',
    topPct: 75,
    leftPct: 78,
    icon: 'album',
    tip: 'Rotar cada 10,000 km y verificar presión en frío.',
  },
  {
    id: 'tires_rear',
    title: 'Cauchos Traseros',
    sub: 'Eje Posterior',
    topPct: 74,
    leftPct: 22,
    icon: 'album',
    tip: 'Asegurar agarre uniforme y desgaste parejo.',
  },
];

export const MotoInspectionModal: React.FC<MotoInspectionModalProps> = ({
  visible,
  onClose,
  vehicle: vehicleProp,
  onOpenQuickService,
}) => {
  const { colors, isDark } = useTheme();
  const { activeVehicle, vehicleServices } = useMyMoto();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  const targetVehicle = vehicleProp || activeVehicle;
  const isCar = isCarVehicle(targetVehicle);
  const activeHotspots = isCar ? CAR_HOTSPOTS : MOTO_HOTSPOTS;

  const [selectedHotspot, setSelectedHotspot] = useState<HotspotConfig>(activeHotspots[0]);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [showHotspots, setShowHotspots] = useState(true);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setSelectedHotspot(activeHotspots[0]);
    setZoomLevel(1);
    scaleAnim.setValue(1);
  }, [targetVehicle?.id, isCar]);

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.35, duration: 900, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: Platform.OS !== 'web' }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible]);

  const scopedServices = useMemo(() => {
    if (!targetVehicle) return [];
    return vehicleServices.filter(s => s.vehicleId === targetVehicle.id);
  }, [vehicleServices, targetVehicle]);

  const wearMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (!targetVehicle) return map;
    activeHotspots.forEach(h => {
      const recs = scopedServices.filter(r => r.type === h.id);
      const isConf = recs.length > 0 || Boolean(targetVehicle.isFromAgency);
      if (!isConf) {
        map[h.id] = 0;
        return;
      }
      const lastOdo = recs.length > 0
        ? recs.reduce((p, c) => (p.odometer > c.odometer ? p : c)).odometer
        : 0;
      map[h.id] = calculateVehicleWearPercentage(targetVehicle.currentOdometer, lastOdo, h.id, isCar);
    });
    return map;
  }, [targetVehicle, scopedServices, activeHotspots, isCar]);

  const specs = useMemo(() => {
    if (!targetVehicle) return null;
    return getVehicleSpecs(targetVehicle.brand, targetVehicle.model, isCar);
  }, [targetVehicle, isCar]);

  const dossier = useMemo(() => {
    if (!targetVehicle || !selectedHotspot) return null;
    const recs = scopedServices.filter(r => r.type === selectedHotspot.id);
    const isConf = recs.length > 0 || Boolean(targetVehicle.isFromAgency);
    const wear = isConf ? (wearMap[selectedHotspot.id] ?? 0) : 0;
    const status = isConf
      ? getVehicleServiceStatus(wear)
      : { label: 'AJUSTAR', color: '#F59E0B', status: 'warning' as const };
    const lastRec = recs.length > 0
      ? recs.reduce((p, c) => (p.odometer > c.odometer ? p : c))
      : null;
    const lastOdo = lastRec ? lastRec.odometer : 0;
    const kmSince = isConf ? Math.max(0, targetVehicle.currentOdometer - lastOdo) : 0;
    const interval = getVehicleComponentLifespan(selectedHotspot.id, isCar);
    const estKmRemaining = isConf ? Math.max(0, lastOdo + interval - targetVehicle.currentOdometer) : interval;

    return {
      isConf,
      wear,
      statusColor: status.color,
      statusText: status.label,
      lastOdo,
      kmSince,
      estKmRemaining,
      interval,
      lastDate: lastRec ? lastRec.date : (targetVehicle.isFromAgency ? 'De Agencia (0 km)' : 'Sin registro aún'),
    };
  }, [targetVehicle, selectedHotspot, scopedServices, wearMap, isCar]);

  const handleZoom = (level: number) => {
    setZoomLevel(level);
    Animated.spring(scaleAnim, { toValue: level, friction: 6, useNativeDriver: Platform.OS !== 'web' }).start();
  };

  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  if (!targetVehicle) return null;

  const customVehUri = resolveMediaUri(targetVehicle.customImageUri || targetVehicle.imageUrl);
  const imgSrc = customVehUri ? { uri: customVehUri } : targetVehicle.catalogImageRes;

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: isDark ? '#0B111E' : '#F0F4FA' }]}>
        {/* Top HUD Bar */}
        <View style={[styles.topHudBar, { borderBottomColor: colors.outlineVariant }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <View style={[styles.brandBadge, { backgroundColor: 'rgba(56,189,248,0.14)' }]}>
              <MaterialCommunityIcons name={isCar ? 'car-cog' : 'motorbike'} size={20} color="#38BDF8" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.extrabold, color: colors.onSurface, fontSize: 15 }} numberOfLines={1}>
                {targetVehicle.brand} {targetVehicle.model}
              </Text>
              <Text style={{ fontFamily: F.bold, color: '#10B981', fontSize: 10.5 }}>
                INSPECCIÓN INTERACTIVA • {targetVehicle.currentOdometer.toLocaleString()} km
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeHudBtn, { backgroundColor: isDark ? '#151E32' : '#E2E8F0' }]}
          >
            <MaterialIcons name="close" size={20} color={colors.onSurface} />
          </TouchableOpacity>
        </View>

        {/* Chips Ribbon */}
        <View style={{ borderBottomWidth: 1, borderBottomColor: colors.outlineVariant }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRibbon}>
            {activeHotspots.map(h => {
              const isSel = selectedHotspot?.id === h.id;
              const isConf = scopedServices.some(r => r.type === h.id) || Boolean(targetVehicle.isFromAgency);
              const wear = isConf ? (wearMap[h.id] ?? 0) : 0;
              const dotColor = !isConf ? '#F59E0B' : (wear >= 60 ? '#10B981' : (wear >= 30 ? '#F59E0B' : '#EF4444'));
              return (
                <TouchableOpacity
                  key={h.id}
                  onPress={() => setSelectedHotspot(h)}
                  style={[
                    styles.componentChip,
                    {
                      backgroundColor: isSel ? (isDark ? 'rgba(56,189,248,0.16)' : '#EFF6FF') : (isDark ? '#151E32' : '#FFFFFF'),
                      borderColor: isSel ? '#38BDF8' : colors.outlineVariant,
                    },
                  ]}
                >
                  <View style={[styles.chipDot, { backgroundColor: dotColor }]} />
                  <Text style={{ fontFamily: isSel ? F.bold : F.medium, fontSize: 11.5, color: colors.onSurface }}>
                    {h.title}
                  </Text>
                  <Text style={{ fontFamily: F.bold, fontSize: 10, color: dotColor }}>
                    {isConf ? `${wear}%` : '!'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={{ flex: 1, flexDirection: isDesktop ? 'row' : 'column' }}>
          {/* Interactive Vehicle Canvas */}
          <View style={[styles.canvasBox, { flex: isDesktop ? 1.15 : 0.95 }]}>
            <Animated.View style={[styles.vehicleStage, { transform: [{ scale: scaleAnim }] }]}>
              {imgSrc ? (
                <Image source={imgSrc} style={styles.vehicleImg} resizeMode="contain" />
              ) : (
                <MaterialIcons name={isCar ? 'directions-car' : 'two-wheeler'} size={140} color={colors.primary} />
              )}

              {showHotspots && activeHotspots.map(h => {
                const isConf = scopedServices.some(r => r.type === h.id) || Boolean(targetVehicle.isFromAgency);
                const wear = isConf ? (wearMap[h.id] ?? 0) : 0;
                const isSel = selectedHotspot?.id === h.id;
                const stColor = !isConf ? '#F59E0B' : (wear >= 60 ? '#10B981' : (wear >= 30 ? '#F59E0B' : '#EF4444'));
                return (
                  <TouchableOpacity
                    key={h.id}
                    onPress={() => setSelectedHotspot(h)}
                    style={[styles.hotspotNode, { top: `${h.topPct}%`, left: `${h.leftPct}%` }]}
                  >
                    <Animated.View
                      style={[
                        styles.pulseRing,
                        { borderColor: isSel ? '#38BDF8' : stColor, transform: [{ scale: pulseAnim }] },
                      ]}
                    />
                    <View
                      style={[
                        styles.hotspotPin,
                        { backgroundColor: isSel ? stColor : (isDark ? '#151E32' : '#FFFFFF'), borderColor: isSel ? '#38BDF8' : stColor },
                      ]}
                    >
                      <MaterialIcons name={h.icon as any} size={12} color={isSel ? '#FFFFFF' : stColor} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </Animated.View>

            {/* Zoom & HUD Toolbar */}
            <View style={[styles.toolbar, { backgroundColor: isDark ? 'rgba(21,30,50,0.94)' : '#FFFFFF', borderColor: colors.outlineVariant }]}>
              <TouchableOpacity onPress={() => setShowHotspots(!showHotspots)} style={styles.toolBtn}>
                <MaterialIcons name="visibility" size={16} color={showHotspots ? '#38BDF8' : colors.onSurfaceVariant} />
                <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: showHotspots ? '#38BDF8' : colors.onSurfaceVariant }}>
                  {showHotspots ? 'HUD ON' : 'HUD OFF'}
                </Text>
              </TouchableOpacity>
              {[1, 1.4, 1.8].map(z => (
                <TouchableOpacity key={z} onPress={() => handleZoom(z)} style={styles.toolBtn}>
                  <Text style={{ fontFamily: F.bold, fontSize: 11, color: zoomLevel === z ? '#38BDF8' : colors.onSurfaceVariant }}>
                    {z.toFixed(1)}x
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Dossier Details */}
          {selectedHotspot && dossier && (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
              <View style={[styles.dossierCard, { backgroundColor: isDark ? '#151E32' : '#FFFFFF', borderColor: colors.outlineVariant }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.extrabold, color: colors.onSurface, fontSize: 16 }}>
                      {selectedHotspot.title}
                    </Text>
                    <Text style={{ fontFamily: F.medium, color: colors.onSurfaceVariant, fontSize: 11.5 }}>
                      {selectedHotspot.sub}
                    </Text>
                  </View>
                  <View style={[styles.dossierBadge, { borderColor: dossier.statusColor }]}>
                    <Text style={{ fontFamily: F.bold, color: dossier.statusColor, fontSize: 11 }}>
                      {dossier.isConf ? `${dossier.wear}% • ${dossier.statusText}` : 'AJUSTAR'}
                    </Text>
                  </View>
                </View>

                <View style={[styles.track, { backgroundColor: isDark ? '#0B111E' : '#E2E8F0' }]}>
                  <View style={[styles.fill, { width: `${dossier.wear}%`, backgroundColor: dossier.statusColor }]} />
                </View>

                <View style={styles.statsTriple}>
                  <View style={[styles.miniStat, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }]}>
                    <Text style={{ fontFamily: F.medium, fontSize: 10, color: colors.onSurfaceVariant }}>Último Cambio</Text>
                    <Text style={{ fontFamily: F.bold, fontSize: 13, color: colors.onSurface }}>
                      {dossier.lastOdo.toLocaleString()} km
                    </Text>
                    <Text style={{ fontFamily: F.regular, fontSize: 9.5, color: colors.onSurfaceVariant }}>{dossier.lastDate}</Text>
                  </View>
                  <View style={[styles.miniStat, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }]}>
                    <Text style={{ fontFamily: F.medium, fontSize: 10, color: colors.onSurfaceVariant }}>Recorrido</Text>
                    <Text style={{ fontFamily: F.bold, fontSize: 13, color: colors.onSurface }}>
                      {dossier.kmSince.toLocaleString()} km
                    </Text>
                    <Text style={{ fontFamily: F.regular, fontSize: 9.5, color: '#10B981' }}>Ciclo {dossier.interval.toLocaleString()}</Text>
                  </View>
                  <View style={[styles.miniStat, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }]}>
                    <Text style={{ fontFamily: F.medium, fontSize: 10, color: colors.onSurfaceVariant }}>Restante</Text>
                    <Text style={{ fontFamily: F.bold, fontSize: 13, color: dossier.statusColor }}>
                      ~{dossier.estKmRemaining.toLocaleString()} km
                    </Text>
                    <Text style={{ fontFamily: F.regular, fontSize: 9.5, color: colors.onSurfaceVariant }}>Sugerido</Text>
                  </View>
                </View>

                {specs && (
                  <View style={[styles.tipBox, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC', borderColor: colors.outlineVariant }]}>
                    <MaterialIcons name="lightbulb" size={16} color="#F59E0B" />
                    <Text style={{ fontFamily: F.medium, color: colors.onSurface, fontSize: 11.5, flex: 1 }}>
                      {selectedHotspot.tip} (OEM: {specs.oilTypeRecommended || specs.engineType || 'Estándar'})
                    </Text>
                  </View>
                )}

                {onOpenQuickService && (
                  <TouchableOpacity
                    onPress={() => {
                      onClose();
                      onOpenQuickService(selectedHotspot.id);
                    }}
                    style={[styles.ctaBtn, { backgroundColor: colors.primary }]}
                  >
                    <MaterialIcons name="build" size={16} color={colors.onPrimary} />
                    <Text style={{ fontFamily: F.bold, color: colors.onPrimary, fontSize: 12.5 }}>
                      Registrar Servicio de {selectedHotspot.title}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  topHudBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 48 : 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  brandBadge: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  closeHudBtn: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  chipsRibbon: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  componentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  canvasBox: { justifyContent: 'center', alignItems: 'center', padding: 14, position: 'relative' },
  vehicleStage: { width: '100%', maxWidth: 460, height: 250, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  vehicleImg: { width: '92%', height: '86%' },
  hotspotNode: { position: 'absolute', width: 28, height: 28, marginLeft: -14, marginTop: -14, justifyContent: 'center', alignItems: 'center' },
  pulseRing: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, opacity: 0.7 },
  hotspotPin: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 6,
  },
  toolBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dossierCard: { borderRadius: 20, padding: 16, borderWidth: 1 },
  dossierBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginVertical: 12 },
  fill: { height: '100%', borderRadius: 4 },
  statsTriple: { flexDirection: 'row', gap: 8 },
  miniStat: { flex: 1, borderRadius: 12, padding: 10 },
  tipBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, marginTop: 12 },
  ctaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 14, marginTop: 14 },
});
