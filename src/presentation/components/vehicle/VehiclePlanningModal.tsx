import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Animated,
  useWindowDimensions,
  Platform,
  Easing,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto } from '../../context/MotoContext';
import { Vehicle, VehicleComponentType } from '../../../domain/entities/Vehicle';
import {
  VEHICLE_COMPONENT_NAMES,
  getVehicleComponents,
  getVehicleComponentLifespan,
} from '../../../constants/vehicleTelemetry';
import { isCarVehicle } from '../../context/MotoContext';

interface VehiclePlanningModalProps {
  visible: boolean;
  onClose: () => void;
  initialTab?: 'calendar' | 'stats';
  vehicle?: Vehicle | null;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const WEEK_DAYS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

const parseSafeDate = (dateStr?: string) => {
  if (!dateStr) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [y, m, d] = dateStr.trim().split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
};

export const VehiclePlanningModal: React.FC<VehiclePlanningModalProps> = ({
  visible,
  onClose,
  initialTab = 'calendar',
  vehicle: vehicleProp,
}) => {
  const { colors, isDark } = useTheme();
  const { activeVehicle, vehicleServices, vehicleOdometerLogs } = useMyMoto();
  const { width: windowWidth } = useWindowDimensions();

  const targetVehicle = vehicleProp || activeVehicle;
  const isCar = isCarVehicle(targetVehicle);

  const [activeScreen, setActiveScreen] = useState<'calendar' | 'stats'>(initialTab);
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDate());
  const [statsPeriod, setStatsPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  const slideAnim = useRef(new Animated.Value(480)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setActiveScreen(initialTab);
    if (visible) {
      slideAnim.setValue(480);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 240,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }
  }, [initialTab, visible]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 480,
        duration: 210,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => onClose());
  };

  const F = {
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const scopedServices = useMemo(() => {
    if (!targetVehicle) return [];
    return vehicleServices.filter(s => s.vehicleId === targetVehicle.id);
  }, [vehicleServices, targetVehicle]);

  const scopedOdometers = useMemo(() => {
    if (!targetVehicle) return [];
    return vehicleOdometerLogs.filter(o => o.vehicleId === targetVehicle.id);
  }, [vehicleOdometerLogs, targetVehicle]);

  const currentYear = calendarDate.getFullYear();
  const currentMonth = calendarDate.getMonth();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayIndex = (new Date(currentYear, currentMonth, 1).getDay() + 6) % 7;

  const monthRecords = useMemo(() => {
    const map: Record<number, typeof scopedServices> = {};
    scopedServices.forEach(s => {
      const d = parseSafeDate(s.date);
      if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
        const day = d.getDate();
        if (!map[day]) map[day] = [];
        map[day].push(s);
      }
    });
    return map;
  }, [scopedServices, currentYear, currentMonth]);

  const stats = useMemo(() => {
    const now = new Date();
    const cutoff = new Date(now);
    if (statsPeriod === 'daily') cutoff.setDate(now.getDate() - 1);
    else if (statsPeriod === 'weekly') cutoff.setDate(now.getDate() - 7);
    else cutoff.setDate(now.getDate() - 30);

    const periodServs = scopedServices.filter(s => parseSafeDate(s.date) >= cutoff);
    const periodOdos = scopedOdometers.filter(o => parseSafeDate(o.date) >= cutoff);

    const loggedDelta = periodOdos.reduce((acc, o) => acc + (o.deltaKm || 0), 0);
    const minOdo = scopedServices.length > 0 ? Math.min(...scopedServices.map(s => s.odometer)) : (targetVehicle?.currentOdometer || 0);
    const totalKm = loggedDelta > 0
      ? loggedDelta
      : Math.max(0, (targetVehicle?.currentOdometer || 0) - minOdo);

    const periodSpent = periodServs.reduce((acc, r) => acc + (r.costUSD || 0), 0);
    const fuelSpent = periodServs.filter(r => r.type === 'fuel').reduce((acc, r) => acc + (r.costUSD || 0), 0);
    const totalLiters = periodServs.filter(r => r.type === 'fuel').reduce((acc, r) => acc + (r.liters || 0), 0);

    const daysDivisor = statsPeriod === 'daily' ? 1 : (statsPeriod === 'weekly' ? 7 : 30);
    const avgDailyKm = totalKm > 0 ? Math.max(10, Math.round(totalKm / daysDivisor)) : 35;

    const eff = totalLiters > 0 && totalKm > 0 ? Number((totalKm / totalLiters).toFixed(1)) : (isCar ? 10.5 : 32.0);
    const costKm = totalKm > 0 ? (periodSpent / totalKm).toFixed(3) : '0.000';

    return {
      totalKm,
      totalSpent: periodSpent,
      fuelSpent,
      totalLiters,
      avgDailyKm,
      efficiencyKmPerL: eff,
      costPerKm: costKm,
    };
  }, [scopedServices, scopedOdometers, targetVehicle, statsPeriod, isCar]);

  const projectedServices = useMemo(() => {
    if (!targetVehicle) return [];
    const currentOdo = targetVehicle.currentOdometer || 0;
    const comps = getVehicleComponents(isCar);
    const dailyKm = stats.avgDailyKm || 35;

    return comps.slice(0, 6).map((comp: VehicleComponentType) => {
      const compRecs = scopedServices.filter(s => s.type === comp);
      const lastOdo = compRecs.length > 0
        ? compRecs.reduce((prev, curr) => (prev.odometer > curr.odometer ? prev : curr)).odometer
        : (targetVehicle.isFromAgency ? 0 : currentOdo);
      const interval = getVehicleComponentLifespan(comp, isCar);
      const dueKm = lastOdo + interval;
      const kmLeft = Math.max(0, dueKm - currentOdo);
      const daysLeft = Math.max(1, Math.round(kmLeft / dailyKm));
      const estDate = new Date();
      estDate.setDate(estDate.getDate() + daysLeft);

      const color = daysLeft <= 10 || kmLeft <= interval * 0.15
        ? '#EF4444'
        : (daysLeft <= 25 || kmLeft <= interval * 0.35 ? '#F59E0B' : '#10B981');

      return {
        comp,
        name: VEHICLE_COMPONENT_NAMES[comp] || comp,
        dueKm,
        kmLeft,
        daysLeft,
        date: estDate,
        color,
      };
    }).sort((a, b) => a.daysLeft - b.daysLeft);
  }, [targetVehicle, isCar, scopedServices, stats.avgDailyKm]);

  const selectedDayRecords = monthRecords[selectedDay] || [];

  const drawerBg = isDark ? '#0B111E' : '#F8FAFC';
  const cardBg = isDark ? '#151E32' : '#FFFFFF';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const calCardBg = isDark ? '#1E3A8A' : '#2563EB';
  const drawerWidth = Math.min(windowWidth * 0.94, 430);

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={handleClose}>
      <View style={styles.overlayRoot}>
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sidebarDrawer,
            {
              width: drawerWidth,
              backgroundColor: drawerBg,
              borderLeftColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)',
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          <View style={[styles.sidebarHeader, { borderBottomColor: colors.outlineVariant }]}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 10, letterSpacing: 1 }}>
                PLANIFICACIÓN VEHICULAR
              </Text>
              <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 17 }} numberOfLines={1}>
                {targetVehicle ? `${targetVehicle.brand} ${targetVehicle.model}` : 'Vehículo EDV'}
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={[styles.closeCircleBtn, { backgroundColor: cardBg }]}>
              <MaterialIcons name="close" size={20} color={textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 }}>
            <View style={[styles.segmentedTabBox, { backgroundColor: cardBg }]}>
              <TouchableOpacity
                onPress={() => setActiveScreen('calendar')}
                style={[styles.segmentBtn, activeScreen === 'calendar' && styles.segmentBtnActive]}
              >
                <MaterialIcons name="event" size={15} color={activeScreen === 'calendar' ? '#001136' : textSecondary} />
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: activeScreen === 'calendar' ? '#001136' : textSecondary }}>
                  Calendario
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setActiveScreen('stats')}
                style={[styles.segmentBtn, activeScreen === 'stats' && styles.segmentBtnActive]}
              >
                <MaterialIcons name="bar-chart" size={15} color={activeScreen === 'stats' ? '#001136' : textSecondary} />
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: activeScreen === 'stats' ? '#001136' : textSecondary }}>
                  Estadísticas
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {activeScreen === 'calendar' ? (
              <View>
                <View style={[styles.calendarCard, { backgroundColor: calCardBg }]}>
                  <View style={styles.calendarHeaderRow}>
                    <View>
                      <Text style={{ fontFamily: F.bold, color: '#BFDBFE', fontSize: 11 }}>{currentYear}</Text>
                      <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 20 }}>{MONTH_NAMES[currentMonth]}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => setCalendarDate(new Date(currentYear, currentMonth - 1, 1))}
                        style={styles.calNavBtn}
                      >
                        <MaterialIcons name="chevron-left" size={20} color="#FFFFFF" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setCalendarDate(new Date(currentYear, currentMonth + 1, 1))}
                        style={styles.calNavBtn}
                      >
                        <MaterialIcons name="chevron-right" size={20} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.weekDaysRow}>
                    {WEEK_DAYS.map(d => (
                      <Text key={d} style={styles.weekDayText}>{d}</Text>
                    ))}
                  </View>

                  <View style={styles.daysGrid}>
                    {Array.from({ length: firstDayIndex }).map((_, i) => (
                      <View key={`empty-${i}`} style={styles.dayCellEmpty} />
                    ))}
                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const dayNum = i + 1;
                      const isSelected = selectedDay === dayNum;
                      const hasRecords = Boolean(monthRecords[dayNum]?.length);
                      const hasProjected = projectedServices.some(
                        p =>
                          p.date.getFullYear() === currentYear &&
                          p.date.getMonth() === currentMonth &&
                          p.date.getDate() === dayNum
                      );

                      return (
                        <TouchableOpacity
                          key={dayNum}
                          onPress={() => setSelectedDay(dayNum)}
                          style={[styles.dayCellCircle, isSelected && styles.dayCellActive]}
                        >
                          <Text style={{ fontFamily: F.bold, fontSize: 13, color: isSelected ? '#001136' : '#FFFFFF' }}>
                            {dayNum}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 2, position: 'absolute', bottom: 3 }}>
                            {hasRecords && <View style={[styles.calDot, { backgroundColor: isSelected ? '#001136' : '#30D158' }]} />}
                            {hasProjected && <View style={[styles.calDot, { backgroundColor: isSelected ? '#001136' : '#FF9500' }]} />}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={{ marginTop: 18 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 14 }}>
                      Actividades & Planificación
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <View style={[styles.calDot, { backgroundColor: '#30D158' }]} />
                        <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10 }}>Hecho</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <View style={[styles.calDot, { backgroundColor: '#FF9500' }]} />
                        <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10 }}>Próximo</Text>
                      </View>
                    </View>
                  </View>

                  {selectedDayRecords.length > 0 && (
                    <View style={{ marginBottom: 14 }}>
                      <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 11, textTransform: 'uppercase', marginBottom: 8 }}>
                        Registrado el {selectedDay} de {MONTH_NAMES[currentMonth]}:
                      </Text>
                      {selectedDayRecords.map((r, idx) => (
                        <View key={r.id || idx} style={styles.timelineItem}>
                          <MaterialIcons name="check-circle" size={18} color="#30D158" style={{ marginTop: 8 }} />
                          <View style={[styles.timelineContent, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                              <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 13 }}>
                                {VEHICLE_COMPONENT_NAMES[r.type] || r.type}
                              </Text>
                              <Text style={{ fontFamily: F.bold, color: '#30D158', fontSize: 12 }}>
                                ${Number(r.costUSD || 0).toFixed(2)}
                              </Text>
                            </View>
                            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 11, marginTop: 2 }}>
                              {r.odometer.toLocaleString()} km • {r.notes || 'Servicio registrado'}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}

                  <Text style={{ fontFamily: F.bold, color: '#F59E0B', fontSize: 11, textTransform: 'uppercase', marginBottom: 10 }}>
                    Próximos Servicios Proyectados:
                  </Text>

                  {projectedServices.map(proj => (
                    <View key={proj.comp} style={styles.timelineItem}>
                      <MaterialIcons name="alarm" size={18} color={proj.color} style={{ marginTop: 8 }} />
                      <View style={[styles.timelineContent, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 13, flex: 1 }}>
                            {proj.name}
                          </Text>
                          <View style={{ backgroundColor: `${proj.color}22`, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
                            <Text style={{ fontFamily: F.bold, color: proj.color, fontSize: 10 }}>
                              ~{proj.daysLeft} d
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 11, marginTop: 3 }}>
                          Meta: <Text style={{ color: textPrimary, fontFamily: F.bold }}>{proj.dueKm.toLocaleString()} km</Text> (Faltan {proj.kmLeft.toLocaleString()} km)
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View>
                <View style={[styles.periodSelectorBar, { backgroundColor: cardBg }]}>
                  {(['daily', 'weekly', 'monthly'] as const).map(p => {
                    const isSel = statsPeriod === p;
                    const label = p === 'daily' ? 'Diario' : (p === 'weekly' ? 'Semanal' : 'Mensual');
                    return (
                      <TouchableOpacity
                        key={p}
                        onPress={() => setStatsPeriod(p)}
                        style={[styles.periodBtn, isSel && styles.periodBtnActive]}
                      >
                        <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: isSel ? '#001136' : textSecondary }}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={[styles.statsHeroCard, { backgroundColor: calCardBg }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 16 }}>Actividad Operativa</Text>
                    <Text style={{ fontFamily: F.semibold, color: '#BFDBFE', fontSize: 11 }}>
                      {targetVehicle?.plate || 'Flota EDV'}
                    </Text>
                  </View>

                  <View style={styles.statsThreeCols}>
                    <View>
                      <Text style={{ fontFamily: F.medium, color: '#BFDBFE', fontSize: 10 }}>Recorrido</Text>
                      <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 16, marginTop: 2 }}>
                        {stats.totalKm.toLocaleString()} <Text style={{ fontSize: 11, color: '#93C5FD' }}>km</Text>
                      </Text>
                    </View>
                    <View>
                      <Text style={{ fontFamily: F.medium, color: '#BFDBFE', fontSize: 10 }}>Inversión</Text>
                      <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 16, marginTop: 2 }}>
                        ${stats.totalSpent.toFixed(0)} <Text style={{ fontSize: 11, color: '#93C5FD' }}>USD</Text>
                      </Text>
                    </View>
                    <View>
                      <Text style={{ fontFamily: F.medium, color: '#BFDBFE', fontSize: 10 }}>Uso Est.</Text>
                      <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 16, marginTop: 2 }}>
                        {Math.round(stats.totalKm / 35)}h <Text style={{ fontSize: 11, color: '#93C5FD' }}>ruta</Text>
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.bentoGrid}>
                  <View style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: F.semibold, color: textSecondary, fontSize: 11 }}>Km Promedio</Text>
                      <MaterialIcons name="trending-up" size={16} color="#10B981" />
                    </View>
                    <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 18, marginTop: 6 }}>
                      {stats.avgDailyKm} <Text style={{ fontSize: 11, color: textSecondary }}>km/d</Text>
                    </Text>
                  </View>

                  <View style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: F.semibold, color: textSecondary, fontSize: 11 }}>Combustible</Text>
                      <MaterialIcons name="local-gas-station" size={16} color="#F59E0B" />
                    </View>
                    <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 18, marginTop: 6 }}>
                      ${stats.fuelSpent.toFixed(1)} <Text style={{ fontSize: 11, color: textSecondary }}>USD</Text>
                    </Text>
                  </View>

                  <View style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: F.semibold, color: textSecondary, fontSize: 11 }}>Rendimiento</Text>
                      <MaterialIcons name="eco" size={16} color="#10B981" />
                    </View>
                    <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 18, marginTop: 6 }}>
                      {stats.efficiencyKmPerL} <Text style={{ fontSize: 11, color: textSecondary }}>km/L</Text>
                    </Text>
                  </View>

                  <View style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontFamily: F.semibold, color: textSecondary, fontSize: 11 }}>Costo / Km</Text>
                      <MaterialIcons name="attach-money" size={16} color="#3B82F6" />
                    </View>
                    <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 18, marginTop: 6 }}>
                      ${stats.costPerKm} <Text style={{ fontSize: 11, color: textSecondary }}>USD</Text>
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlayRoot: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  backdrop: { ...(StyleSheet.absoluteFill as any), backgroundColor: 'rgba(0,0,0,0.45)' },
  sidebarDrawer: { height: '100%', borderLeftWidth: 1, zIndex: 100 },
  sidebarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'ios' ? 52 : 20,
    paddingBottom: 14,
    borderBottomWidth: 0.5,
  },
  closeCircleBtn: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  segmentedTabBox: { flexDirection: 'row', borderRadius: 18, padding: 3 },
  segmentBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, borderRadius: 15 },
  segmentBtnActive: { backgroundColor: '#38BDF8' },
  scrollBody: { padding: 16, paddingBottom: 40 },
  calendarCard: { borderRadius: 20, padding: 16 },
  calendarHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  calNavBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  weekDaysRow: { flexDirection: 'row', marginBottom: 6 },
  weekDayText: { width: '14.28%', textAlign: 'center', fontFamily: 'Montserrat_700Bold', fontSize: 10, color: '#BFDBFE' },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCellEmpty: { width: '14.28%', height: 38 },
  dayCellCircle: { width: '14.28%', height: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  dayCellActive: { backgroundColor: '#38BDF8' },
  calDot: { width: 5, height: 5, borderRadius: 2.5 },
  timelineItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  timelineContent: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1 },
  periodSelectorBar: { flexDirection: 'row', borderRadius: 14, padding: 3, marginBottom: 14 },
  periodBtn: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 12 },
  periodBtnActive: { backgroundColor: '#38BDF8' },
  statsHeroCard: { borderRadius: 20, padding: 16, marginBottom: 14 },
  statsThreeCols: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  bentoCard: { width: '48%', borderRadius: 16, padding: 14, borderWidth: 1 },
});
