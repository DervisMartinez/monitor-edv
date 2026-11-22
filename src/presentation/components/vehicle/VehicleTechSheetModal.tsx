import React from 'react';
import { Modal, View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto, isCarVehicle } from '../../context/MotoContext';
import { Vehicle } from '../../../domain/entities/Vehicle';
import { getVehicleSpecs } from '../../../data/specs';

interface VehicleTechSheetModalProps {
  visible: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
}

export const VehicleTechSheetModal: React.FC<VehicleTechSheetModalProps> = ({
  visible,
  onClose,
  vehicle: vehicleProp,
}) => {
  const { colors, isDark } = useTheme();
  const { activeVehicle } = useMyMoto();
  const targetVehicle = vehicleProp || activeVehicle;

  if (!targetVehicle) return null;

  const isCar = isCarVehicle(targetVehicle);
  const specs = getVehicleSpecs(targetVehicle.brand, targetVehicle.model, isCar);

  const F = {
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const sheetItems = [
    { label: 'Tipo de Motor', value: specs.engineType || (isCar ? '4 Cilindros Gasolina' : '4 Tiempos OHC'), icon: 'engineering' },
    { label: 'Cilindrada', value: specs.displacement || 'N/D', icon: 'speed' },
    { label: 'Potencia Máxima', value: specs.hp || 'N/D', icon: 'bolt' },
    { label: 'Torque Máximo', value: specs.torque || 'N/D', icon: 'sync' },
    { label: 'Transmisión', value: specs.transmission || 'Manual / Sincrónica', icon: 'settings' },
    { label: 'Aceite Recomendado', value: specs.oilTypeRecommended || (isCar ? '10W-30 / 15W-40' : '20W-50 4T'), icon: 'opacity' },
    { label: 'Capacidad de Aceite', value: specs.oilCapacity || (isCar ? '4.0 Litros' : '1.0 Litro'), icon: 'water-drop' },
    { label: 'Combustible', value: specs.fuelType || 'Gasolina', icon: 'local-gas-station' },
    { label: 'Capacidad de Tanque', value: specs.fuelCapacity || 'N/D', icon: 'local-gas-station' },
    { label: 'Frenos Delantero / Trasero', value: `${specs.brakesFront || 'N/D'} / ${specs.brakesRear || 'N/D'}`, icon: 'build' },
    { label: 'Bujía OEM', value: specs.sparkPlug || 'N/D', icon: 'flash-on' },
    { label: 'Batería', value: specs.battery || '12V', icon: 'battery-charging-full' },
    { label: 'Caucho Delantero', value: `${specs.frontTireSize || 'N/D'} (${specs.frontTirePressure || 'N/D'})`, icon: 'album' },
    { label: 'Caucho Trasero', value: `${specs.rearTireSize || 'N/D'} (${specs.rearTirePressure || 'N/D'})`, icon: 'album' },
    { label: 'Intervalo Aceite', value: specs.maintenanceIntervalOil || (isCar ? 'Cada 5,000 - 7,500 km' : 'Cada 2,500 - 3,000 km'), icon: 'schedule' },
    ...(isCar && specs.coolantCapacity ? [{ label: 'Refrigerante', value: specs.coolantCapacity, icon: 'ac-unit' }] : []),
    ...(isCar && specs.timingBeltType ? [{ label: 'Correa de Tiempo', value: specs.timingBeltType, icon: 'precision-manufacturing' }] : []),
    ...(!isCar && specs.chainType ? [{ label: 'Kit de Arrastre', value: specs.chainType, icon: 'link' }] : []),
  ];

  const cardBg = isDark ? '#151E32' : '#FFFFFF';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheetBox, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC', borderColor: colors.outlineVariant }]}>
          <View style={[styles.header, { borderBottomColor: colors.outlineVariant }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={[styles.badgeIcon, { backgroundColor: isDark ? 'rgba(56,189,248,0.14)' : '#EFF6FF' }]}>
                <MaterialCommunityIcons name={isCar ? 'car-cog' : 'motorbike'} size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.bold, fontSize: 10, color: colors.primary, letterSpacing: 1 }}>
                  FICHA TÉCNICA OEM
                </Text>
                <Text style={{ fontFamily: F.bold, fontSize: 17, color: colors.onSurface }} numberOfLines={1}>
                  {targetVehicle.brand} {targetVehicle.model} ({targetVehicle.year})
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: cardBg }]}>
              <MaterialIcons name="close" size={20} color={colors.onSurface} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }} showsVerticalScrollIndicator={false}>
            {sheetItems.map((item, idx) => (
              <View
                key={idx}
                style={[styles.specRow, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <MaterialIcons name={item.icon as any} size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.medium, fontSize: 11, color: colors.onSurfaceVariant }}>
                      {item.label}
                    </Text>
                    <Text style={{ fontFamily: F.bold, fontSize: 13.5, color: colors.onSurface, marginTop: 2 }}>
                      {item.value}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    maxHeight: '88%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    borderBottomWidth: 1,
  },
  badgeIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  specRow: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
});
