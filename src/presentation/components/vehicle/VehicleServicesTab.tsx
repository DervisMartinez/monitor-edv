import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto, isCarVehicle } from '../../context/MotoContext';
import { VehicleComponentType } from '../../../domain/entities/Vehicle';
import {
  VEHICLE_COMPONENT_NAMES,
  VEHICLE_COMPONENT_ICONS,
  getVehicleComponents,
} from '../../../constants/vehicleTelemetry';

interface VehicleServicesTabProps {
  initialComponent?: VehicleComponentType;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const WEEK_DAYS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

const formatToYMD = (d: Date) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatReadableDate = (dateStr: string) => {
  if (!dateStr) return 'Hoy';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return dateStr;
  return `${d} de ${MONTH_NAMES[m] || ''} ${y}`;
};

export const VehicleServicesTab: React.FC<VehicleServicesTabProps> = ({ initialComponent }) => {
  const { colors, isDark } = useTheme();
  const {
    activeVehicle,
    vehicleServices,
    addVehicleService,
    deleteVehicleService,
    currentUser,
  } = useMyMoto();
  const { width: windowWidth } = useWindowDimensions();
  const isSmallPhone = windowWidth < 365;

  const isCar = isCarVehicle(activeVehicle);
  const serviceOptions = useMemo(() => {
    const comps = getVehicleComponents(isCar);
    return [
      { id: 'fuel' as VehicleComponentType, label: 'Combustible / Gasolina', icon: 'local-gas-station' },
      ...comps.map(c => ({
        id: c,
        label: VEHICLE_COMPONENT_NAMES[c] || c,
        icon: VEHICLE_COMPONENT_ICONS[c] || 'build',
      })),
    ];
  }, [isCar]);

  const [selectedComp, setSelectedComp] = useState<VehicleComponentType>(initialComponent || 'fuel');
  const [dateOption, setDateOption] = useState<'today' | 'custom'>('today');
  const [customDate, setCustomDate] = useState<string>(formatToYMD(new Date()));
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [calViewDate, setCalViewDate] = useState(new Date());

  const [odoStr, setOdoStr] = useState(activeVehicle ? String(activeVehicle.currentOdometer) : '0');
  const [costStr, setCostStr] = useState('');
  const [litersStr, setLitersStr] = useState('');
  const [performedBy, setPerformedBy] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (initialComponent) setSelectedComp(initialComponent);
  }, [initialComponent]);

  useEffect(() => {
    if (activeVehicle) setOdoStr(String(activeVehicle.currentOdometer));
  }, [activeVehicle?.id, activeVehicle?.currentOdometer]);

  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const scopedServices = useMemo(() => {
    if (!activeVehicle) return [];
    return vehicleServices
      .filter(s => s.vehicleId === activeVehicle.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [vehicleServices, activeVehicle]);

  const stats = useMemo(() => {
    const fuelList = scopedServices.filter(s => s.type === 'fuel');
    const maintList = scopedServices.filter(s => s.type !== 'fuel');
    const totalUsd = scopedServices.reduce((acc, s) => acc + (s.costUSD || 0), 0);
    return {
      fuelCount: fuelList.length,
      maintCount: maintList.length,
      totalUsd,
    };
  }, [scopedServices]);

  const handleSave = async () => {
    if (!activeVehicle) return;
    const odo = parseFloat(odoStr.replace(/[^0-9.]/g, ''));
    if (isNaN(odo) || odo < 0) {
      Alert.alert('Odómetro inválido', 'Ingresa el kilometraje válido al momento del servicio.');
      return;
    }

    const cost = parseFloat(costStr.replace(/[^0-9.]/g, '')) || 0;
    const liters = selectedComp === 'fuel' ? (parseFloat(litersStr.replace(/[^0-9.]/g, '')) || 0) : undefined;
    const finalDate = dateOption === 'today' ? formatToYMD(new Date()) : (customDate || formatToYMD(new Date()));

    await addVehicleService({
      vehicleId: activeVehicle.id,
      userId: currentUser?.id,
      userEmail: currentUser?.email,
      type: selectedComp,
      date: finalDate,
      odometer: odo,
      costUSD: cost,
      liters,
      performedBy: performedBy.trim() || (selectedComp === 'fuel' ? 'Estación de Servicio' : 'Taller Corporativo EDV'),
      notes: notes.trim() || (selectedComp === 'fuel' && liters ? `Carga de ${liters} L` : undefined),
    });

    setCostStr('');
    setLitersStr('');
    setNotes('');
    setPerformedBy('');
    Alert.alert('Registro Guardado', 'El servicio / carga de combustible se sincronizó en tu expediente.');
  };

  const cardBg = isDark ? '#151E32' : '#FFFFFF';
  const inputBg = isDark ? '#0B111E' : '#F1F5F9';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;

  if (!activeVehicle) return null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        contentContainerStyle={{ padding: isSmallPhone ? 12 : 16, paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 10.5, letterSpacing: 1 }}>
          MANTENIMIENTO & COMBUSTIBLE
        </Text>
        <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontSize: 20, marginTop: 2 }}>
          {activeVehicle.brand} {activeVehicle.model}
        </Text>

        {/* Mini KPI Strip */}
        <View style={styles.statsRow}>
          <View style={[styles.statBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <Text style={{ fontFamily: F.bold, color: '#F59E0B', fontSize: 16 }}>{stats.fuelCount}</Text>
            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10 }}>Cargas</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <Text style={{ fontFamily: F.bold, color: '#3B82F6', fontSize: 16 }}>{stats.maintCount}</Text>
            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10 }}>Servicios</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <Text style={{ fontFamily: F.bold, color: '#10B981', fontSize: 16 }}>${stats.totalUsd.toFixed(1)}</Text>
            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10 }}>Total USD</Text>
          </View>
        </View>

        {/* Formulario */}
        <View style={[styles.formCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
          <Text style={[styles.stepLabel, { color: textSecondary }]}>1. TIPO DE REGISTRO</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
            {serviceOptions.map(opt => {
              const isSel = selectedComp === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => setSelectedComp(opt.id)}
                  style={[
                    styles.compPill,
                    {
                      backgroundColor: isSel ? colors.primary : inputBg,
                      borderColor: isSel ? colors.primary : colors.outlineVariant,
                    },
                  ]}
                >
                  <MaterialIcons name={opt.icon as any} size={15} color={isSel ? colors.onPrimary : textSecondary} />
                  <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: isSel ? colors.onPrimary : textPrimary }}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={[styles.stepLabel, { color: textSecondary, marginTop: 14 }]}>2. FECHA DEL SERVICIO</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() => setDateOption('today')}
              style={[
                styles.dateToggleBtn,
                { backgroundColor: dateOption === 'today' ? colors.primary : inputBg, borderColor: colors.outlineVariant },
              ]}
            >
              <Text style={{ fontFamily: F.bold, fontSize: 12, color: dateOption === 'today' ? colors.onPrimary : textPrimary }}>
                Hoy ({formatToYMD(new Date())})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setDateOption('custom');
                setShowCalendarModal(true);
              }}
              style={[
                styles.dateToggleBtn,
                { backgroundColor: dateOption === 'custom' ? colors.primary : inputBg, borderColor: colors.outlineVariant },
              ]}
            >
              <MaterialIcons name="event" size={15} color={dateOption === 'custom' ? colors.onPrimary : colors.primary} />
              <Text style={{ fontFamily: F.bold, fontSize: 12, color: dateOption === 'custom' ? colors.onPrimary : textPrimary }}>
                {dateOption === 'custom' ? customDate : 'Otra Fecha'}
              </Text>
            </TouchableOpacity>
          </View>

          {dateOption === 'custom' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {[
                { label: 'Ayer', days: 1 },
                { label: 'Hace 3 días', days: 3 },
                { label: 'Hace 1 sem.', days: 7 },
              ].map(preset => (
                <TouchableOpacity
                  key={preset.label}
                  onPress={() => {
                    const d = new Date();
                    d.setDate(d.getDate() - preset.days);
                    setCustomDate(formatToYMD(d));
                  }}
                  style={[styles.presetBtn, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}
                >
                  <Text style={{ fontFamily: F.semibold, fontSize: 11, color: textPrimary }}>{preset.label}</Text>
                </TouchableOpacity>
              ))}
              <Text style={{ fontFamily: F.regular, fontSize: 11, color: textSecondary, alignSelf: 'center', marginLeft: 4 }}>
                {formatReadableDate(customDate)}
              </Text>
            </View>
          )}

          <Text style={[styles.stepLabel, { color: textSecondary, marginTop: 14 }]}>3. ODÓMETRO (KM)</Text>
          <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}>
            <MaterialIcons name="speed" size={18} color={textSecondary} />
            <TextInput
              style={[styles.inputField, { color: textPrimary, fontFamily: F.bold }]}
              value={odoStr}
              onChangeText={setOdoStr}
              keyboardType="numeric"
              placeholder="Ej: 15200"
              placeholderTextColor={textSecondary}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stepLabel, { color: textSecondary }]}>4. COSTO (USD)</Text>
              <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}>
                <MaterialIcons name="attach-money" size={18} color={textSecondary} />
                <TextInput
                  style={[styles.inputField, { color: textPrimary, fontFamily: F.bold }]}
                  value={costStr}
                  onChangeText={setCostStr}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor={textSecondary}
                />
              </View>
            </View>

            {selectedComp === 'fuel' && (
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepLabel, { color: textSecondary }]}>LITROS</Text>
                <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}>
                  <MaterialIcons name="local-gas-station" size={18} color={textSecondary} />
                  <TextInput
                    style={[styles.inputField, { color: textPrimary, fontFamily: F.bold }]}
                    value={litersStr}
                    onChangeText={setLitersStr}
                    keyboardType="numeric"
                    placeholder="Ej: 12"
                    placeholderTextColor={textSecondary}
                  />
                </View>
              </View>
            )}
          </View>

          <Text style={[styles.stepLabel, { color: textSecondary, marginTop: 14 }]}>
            5. {selectedComp === 'fuel' ? 'ESTACIÓN DE SERVICIO' : 'TALLER / RESPONSABLE'}
          </Text>
          <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}>
            <MaterialIcons name="store" size={18} color={textSecondary} />
            <TextInput
              style={[styles.inputField, { color: textPrimary, fontFamily: F.medium }]}
              value={performedBy}
              onChangeText={setPerformedBy}
              placeholder={selectedComp === 'fuel' ? 'Ej: E/S El Prado' : 'Ej: Taller Central EDV'}
              placeholderTextColor={textSecondary}
            />
          </View>

          <Text style={[styles.stepLabel, { color: textSecondary, marginTop: 14 }]}>6. DETALLES / OBSERVACIONES</Text>
          <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: colors.outlineVariant }]}>
            <MaterialIcons name="notes" size={18} color={textSecondary} />
            <TextInput
              style={[styles.inputField, { color: textPrimary, fontFamily: F.regular }]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Ej: Aceite 20W-50 + filtro"
              placeholderTextColor={textSecondary}
            />
          </View>

          <TouchableOpacity onPress={handleSave} style={[styles.submitBtn, { backgroundColor: colors.primary }]} activeOpacity={0.85}>
            <MaterialIcons name="save" size={18} color={colors.onPrimary} />
            <Text style={{ fontFamily: F.bold, color: colors.onPrimary, fontSize: 13.5, textTransform: 'uppercase' }}>
              Guardar Registro
            </Text>
          </TouchableOpacity>
        </View>

        {/* Historial reciente de este vehículo */}
        <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 15, marginTop: 22, marginBottom: 10 }}>
          Registros de este Vehículo ({scopedServices.length})
        </Text>

        {scopedServices.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <MaterialIcons name="build" size={32} color={textSecondary} />
            <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 12.5, marginTop: 6 }}>
              No hay servicios ni cargas registradas aún.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {scopedServices.map(item => (
              <View key={item.id} style={[styles.historyItem, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View
                    style={[
                      styles.histIcon,
                      { backgroundColor: item.type === 'fuel' ? 'rgba(245,158,11,0.16)' : 'rgba(59,130,246,0.16)' },
                    ]}
                  >
                    <MaterialIcons
                      name={(VEHICLE_COMPONENT_ICONS[item.type] as any) || 'build'}
                      size={18}
                      color={item.type === 'fuel' ? '#F59E0B' : '#3B82F6'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 13 }}>
                      {VEHICLE_COMPONENT_NAMES[item.type] || item.type}
                    </Text>
                    <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 11 }}>
                      {item.date} • {item.odometer.toLocaleString()} km
                      {item.liters ? ` • ${item.liters} L` : ''}
                    </Text>
                    {item.notes ? (
                      <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 11, marginTop: 2 }} numberOfLines={2}>
                        {item.notes}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={{ fontFamily: F.extrabold, color: '#10B981', fontSize: 13 }}>
                    ${Number(item.costUSD || 0).toFixed(2)}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      Alert.alert('Eliminar Registro', '¿Deseas eliminar este servicio?', [
                        { text: 'Cancelar', style: 'cancel' },
                        { text: 'Eliminar', style: 'destructive', onPress: () => deleteVehicleService(item.id) },
                      ]);
                    }}
                  >
                    <MaterialIcons name="delete-outline" size={18} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Modal Calendario para Fecha Personalizada */}
      <Modal visible={showCalendarModal} transparent animationType="fade" onRequestClose={() => setShowCalendarModal(false)}>
        <View style={styles.calModalBackdrop}>
          <View style={[styles.calModalBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setCalViewDate(new Date(calViewDate.getFullYear(), calViewDate.getMonth() - 1, 1))}
              >
                <MaterialIcons name="chevron-left" size={24} color={textPrimary} />
              </TouchableOpacity>
              <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 15 }}>
                {MONTH_NAMES[calViewDate.getMonth()]} {calViewDate.getFullYear()}
              </Text>
              <TouchableOpacity
                onPress={() => setCalViewDate(new Date(calViewDate.getFullYear(), calViewDate.getMonth() + 1, 1))}
              >
                <MaterialIcons name="chevron-right" size={24} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', marginBottom: 6 }}>
              {WEEK_DAYS.map(wd => (
                <Text key={wd} style={{ width: '14.28%', textAlign: 'center', fontFamily: F.bold, fontSize: 11, color: textSecondary }}>
                  {wd}
                </Text>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: new Date(calViewDate.getFullYear(), calViewDate.getMonth(), 1).getDay() }).map((_, i) => (
                <View key={`e-${i}`} style={{ width: '14.28%', height: 38 }} />
              ))}
              {Array.from({ length: new Date(calViewDate.getFullYear(), calViewDate.getMonth() + 1, 0).getDate() }).map((_, i) => {
                const day = i + 1;
                const ymd = `${calViewDate.getFullYear()}-${String(calViewDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const isSel = customDate === ymd;
                return (
                  <TouchableOpacity
                    key={day}
                    onPress={() => {
                      setCustomDate(ymd);
                      setShowCalendarModal(false);
                    }}
                    style={{ width: '14.28%', height: 38, justifyContent: 'center', alignItems: 'center' }}
                  >
                    <View
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        justifyContent: 'center',
                        alignItems: 'center',
                        backgroundColor: isSel ? colors.primary : 'transparent',
                      }}
                    >
                      <Text style={{ fontFamily: isSel ? F.bold : F.regular, fontSize: 12, color: isSel ? '#FFFFFF' : textPrimary }}>
                        {day}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => setShowCalendarModal(false)}
              style={[styles.calCloseBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={{ fontFamily: F.bold, color: colors.onPrimary, fontSize: 12 }}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  statsRow: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  statBox: { flex: 1, borderRadius: 14, padding: 12, borderWidth: 1, alignItems: 'center' },
  formCard: { borderRadius: 20, padding: 16, borderWidth: 1 },
  stepLabel: { fontFamily: 'Montserrat_700Bold', fontSize: 10.5, letterSpacing: 0.7, marginBottom: 6 },
  compPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  dateToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  presetBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
    borderWidth: 1,
  },
  inputField: { flex: 1, height: 48, marginLeft: 8, fontSize: 13.5 },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 14,
    marginTop: 18,
  },
  emptyCard: { borderRadius: 16, padding: 24, borderWidth: 1, alignItems: 'center' },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  histIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  calModalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  calModalBox: { width: '100%', maxWidth: 360, borderRadius: 22, padding: 18, borderWidth: 1 },
  calCloseBtn: { marginTop: 14, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
});
