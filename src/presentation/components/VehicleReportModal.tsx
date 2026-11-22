import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Share,
} from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useMyMoto, isCarVehicle } from '../context/MotoContext';
import { Vehicle } from '../../domain/entities/Vehicle';
import {
  VEHICLE_COMPONENT_NAMES,
  getVehicleComponents,
  getVehicleComponentLifespan,
  calculateVehicleWearPercentage,
} from '../../constants/vehicleTelemetry';
import { getVehicleSpecs } from '../../data/specs';

interface VehicleReportModalProps {
  visible: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
}

export const VehicleReportModal: React.FC<VehicleReportModalProps> = ({
  visible,
  onClose,
  vehicle: vehicleProp,
}) => {
  const { colors, isDark } = useTheme();
  const { activeVehicle, vehicleServices, currentUser } = useMyMoto();
  const [generating, setGenerating] = useState(false);

  const targetVehicle = vehicleProp || activeVehicle;
  const isCar = isCarVehicle(targetVehicle);

  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const now = new Date();
  const reportDate = now.toLocaleDateString('es-VE', { year: 'numeric', month: 'long', day: 'numeric' });
  const reportTime = now.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
  const reportFolio = `EDV-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const scopedServices = useMemo(() => {
    if (!targetVehicle) return [];
    return vehicleServices.filter(s => s.vehicleId === targetVehicle.id);
  }, [vehicleServices, targetVehicle]);

  const specs = useMemo(() => {
    if (!targetVehicle) return null;
    return getVehicleSpecs(targetVehicle.brand, targetVehicle.model, isCar);
  }, [targetVehicle, isCar]);

  const componentsAnalysis = useMemo(() => {
    if (!targetVehicle) return [];
    const list = getVehicleComponents(isCar);
    return list.map(comp => {
      const recs = scopedServices.filter(r => r.type === comp);
      const isConf = recs.length > 0 || Boolean(targetVehicle.isFromAgency);
      const lastRec = recs.length > 0
        ? recs.reduce((p, c) => (p.odometer > c.odometer ? p : c))
        : null;
      const lastOdo = lastRec ? lastRec.odometer : 0;
      const lifespan = getVehicleComponentLifespan(comp, isCar);
      const wear = isConf
        ? calculateVehicleWearPercentage(targetVehicle.currentOdometer, lastOdo, comp, isCar, lifespan)
        : 0;
      const kmSince = isConf ? Math.max(0, targetVehicle.currentOdometer - lastOdo) : 0;
      const kmRemaining = isConf ? Math.max(0, lastOdo + lifespan - targetVehicle.currentOdometer) : lifespan;
      const status = !isConf ? 'SIN REG.' : (wear >= 60 ? 'ÓPTIMO' : wear >= 30 ? 'PREVENTIVO' : 'CRÍTICO');
      const statusColor = !isConf ? '#F59E0B' : (wear >= 60 ? '#10B981' : wear >= 30 ? '#F59E0B' : '#EF4444');
      return {
        id: comp,
        name: VEHICLE_COMPONENT_NAMES[comp] || comp,
        wear,
        isConf,
        kmSince,
        kmRemaining,
        status,
        statusColor,
      };
    });
  }, [targetVehicle, scopedServices, isCar]);

  const generalHealth = useMemo(() => {
    const conf = componentsAnalysis.filter(c => c.isConf);
    if (conf.length === 0) return 0;
    return Math.round(conf.reduce((acc, c) => acc + c.wear, 0) / conf.length);
  }, [componentsAnalysis]);

  const financialStats = useMemo(() => {
    const fuelRecs = scopedServices.filter(r => r.type === 'fuel');
    const maintRecs = scopedServices.filter(r => r.type !== 'fuel');
    const totalFuelUSD = fuelRecs.reduce((acc, r) => acc + (r.costUSD || 0), 0);
    const totalServicesUSD = maintRecs.reduce((acc, r) => acc + (r.costUSD || 0), 0);
    return {
      totalFuelUSD,
      totalServicesUSD,
      totalCostUSD: totalFuelUSD + totalServicesUSD,
      fuelCount: fuelRecs.length,
      maintCount: maintRecs.length,
    };
  }, [scopedServices]);

  const ownerName = targetVehicle?.assignedUserName || currentUser?.fullName || 'Conductor EDV';
  const ownerDni = targetVehicle?.driverDni || currentUser?.dni || 'No registrada';
  const ownerPhone = targetVehicle?.driverPhone || currentUser?.phone || 'No registrado';
  const ownerBlood = targetVehicle?.driverBloodType || currentUser?.bloodType || 'O+';

  const generateHTML = () => {
    if (!targetVehicle) return '';
    const rows = componentsAnalysis.map(c => `
      <tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:8px; font-weight:600;">${c.name}</td>
        <td style="padding:8px; text-align:center;"><span style="background:${c.statusColor}; color:#fff; padding:2px 8px; border-radius:99px; font-size:10px; font-weight:700;">${c.status}</span></td>
        <td style="padding:8px; text-align:center; font-weight:700;">${c.isConf ? `${c.wear}%` : 'N/D'}</td>
        <td style="padding:8px; text-align:right;">${c.isConf ? `${c.kmSince.toLocaleString()} km` : '—'}</td>
        <td style="padding:8px; text-align:right;">${c.kmRemaining.toLocaleString()} km</td>
      </tr>
    `).join('');

    const logs = scopedServices.slice(0, 35).map(r => `
      <tr style="border-bottom:1px solid #edf2f7; font-size:11px;">
        <td style="padding:7px;">${r.date}</td>
        <td style="padding:7px; font-weight:700;">${VEHICLE_COMPONENT_NAMES[r.type] || r.type}</td>
        <td style="padding:7px; text-align:right;">${r.odometer.toLocaleString()} km</td>
        <td style="padding:7px; text-align:right; font-weight:700;">$${(r.costUSD || 0).toFixed(2)}</td>
        <td style="padding:7px;">${r.notes || '—'}</td>
      </tr>
    `).join('');

    return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Expediente ${targetVehicle.brand} ${targetVehicle.model}</title>
    <style>body{font-family:Arial,sans-serif;padding:24px;color:#1e293b}table{width:100%;border-collapse:collapse;margin-top:8px}th{background:#f1f5f9;padding:8px;text-align:left;font-size:11px}@media print{.noprint{display:none}}</style></head>
    <body>
      <div class="noprint" style="text-align:right;margin-bottom:12px;"><button onclick="window.print()" style="padding:10px 16px;background:#2563eb;color:#fff;border:none;border-radius:8px;cursor:pointer;">Imprimir / Guardar PDF</button></div>
      <h2>EMPRESAS DEL VALLE • EXPEDIENTE VEHICULAR (${reportFolio})</h2>
      <p><b>Unidad:</b> ${targetVehicle.brand} ${targetVehicle.model} (${targetVehicle.year}) | <b>Placa:</b> ${targetVehicle.plate || 'N/D'} | <b>Odómetro:</b> ${targetVehicle.currentOdometer.toLocaleString()} km</p>
      <p><b>Conductor:</b> ${ownerName} | <b>C.I.:</b> ${ownerDni} | <b>Tel:</b> ${ownerPhone} | <b>Sangre:</b> ${ownerBlood}</p>
      <p><b>Combustible:</b> $${financialStats.totalFuelUSD.toFixed(2)} | <b>Mantenimiento:</b> $${financialStats.totalServicesUSD.toFixed(2)} | <b>Total:</b> $${financialStats.totalCostUSD.toFixed(2)} USD</p>
      <h3>Telemetría de Componentes (Salud: ${generalHealth}%)</h3>
      <table><thead><tr><th>Componente</th><th>Estado</th><th>Vida</th><th>Recorrido</th><th>Restante</th></tr></thead><tbody>${rows}</tbody></table>
      <h3 style="margin-top:20px;">Bitácora de Servicios</h3>
      <table><thead><tr><th>Fecha</th><th>Servicio</th><th>Odómetro</th><th>Costo</th><th>Notas</th></tr></thead><tbody>${logs || '<tr><td colspan="5">Sin registros</td></tr>'}</tbody></table>
    </body></html>`;
  };

  const handlePrintOrShare = async () => {
    if (!targetVehicle) return;
    setGenerating(true);
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(generateHTML());
          win.document.close();
          setTimeout(() => {
            win.focus();
            win.print();
          }, 350);
        }
      } else {
        const textReport =
          `EXPEDIENTE VEHICULAR EDV (${reportFolio})\n` +
          `Unidad: ${targetVehicle.brand} ${targetVehicle.model} (${targetVehicle.year})\n` +
          `Placa: ${targetVehicle.plate || 'N/D'} | Odómetro: ${targetVehicle.currentOdometer.toLocaleString()} km\n` +
          `Piloto: ${ownerName} (${ownerDni})\n` +
          `Salud General: ${generalHealth}%\n` +
          `Gasto Combustible: $${financialStats.totalFuelUSD.toFixed(2)} USD | Mantenimiento: $${financialStats.totalServicesUSD.toFixed(2)} USD\n` +
          `Emitido: ${reportDate} ${reportTime}`;
        await Share.share({ message: textReport, title: `Expediente ${targetVehicle.brand} ${targetVehicle.model}` });
      }
    } finally {
      setGenerating(false);
    }
  };

  if (!targetVehicle) return null;

  const cardBg = isDark ? '#151E32' : '#FFFFFF';

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }}>
        <View style={[styles.topBar, { backgroundColor: cardBg, borderBottomColor: colors.outlineVariant }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <View style={styles.pdfBadge}>
              <MaterialIcons name="picture-as-pdf" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.bold, color: colors.onSurface, fontSize: 15 }} numberOfLines={1}>
                Expediente Ejecutivo Vehicular
              </Text>
              <Text style={{ fontFamily: F.medium, color: colors.onSurfaceVariant, fontSize: 10.5 }}>
                {reportFolio}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={handlePrintOrShare} style={[styles.primaryBtn, { backgroundColor: colors.primary }]} disabled={generating}>
              {generating ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <>
                  <MaterialIcons name={Platform.OS === 'web' ? 'print' : 'share'} size={16} color={colors.onPrimary} />
                  <Text style={{ fontFamily: F.bold, color: colors.onPrimary, fontSize: 11.5 }}>
                    {Platform.OS === 'web' ? 'PDF / Imprimir' : 'Compartir'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: isDark ? '#0B111E' : '#F1F5F9' }]}>
              <MaterialIcons name="close" size={20} color={colors.onSurface} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <View style={[styles.paperCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.outlineVariant, paddingBottom: 12 }}>
              <View>
                <Text style={{ fontFamily: F.extrabold, fontSize: 18, color: colors.onSurface }}>
                  EDV GARAGE<Text style={{ color: colors.primary }}>.</Text>
                </Text>
                <Text style={{ fontFamily: F.medium, fontSize: 11, color: colors.onSurfaceVariant }}>
                  {reportDate} • {reportTime}
                </Text>
              </View>
              <Text style={{ fontFamily: F.extrabold, fontSize: 18, color: '#10B981' }}>
                {generalHealth}% SALUD
              </Text>
            </View>

            <View style={{ marginTop: 14, gap: 4 }}>
              <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 11 }}>UNIDAD Y PILOTO ASIGNADO</Text>
              <Text style={{ fontFamily: F.extrabold, color: colors.onSurface, fontSize: 16 }}>
                {targetVehicle.brand} {targetVehicle.model} ({targetVehicle.year})
              </Text>
              <Text style={{ fontFamily: F.medium, color: colors.onSurfaceVariant, fontSize: 12 }}>
                Placa: {targetVehicle.plate || 'Sin placa'} • Odómetro: {targetVehicle.currentOdometer.toLocaleString()} km
              </Text>
              <Text style={{ fontFamily: F.medium, color: colors.onSurfaceVariant, fontSize: 12 }}>
                Piloto: {ownerName} • C.I.: {ownerDni} • Sangre: {ownerBlood}
              </Text>
              {specs && (
                <Text style={{ fontFamily: F.regular, color: colors.onSurfaceVariant, fontSize: 11.5 }}>
                  Aceite OEM: {specs.oilTypeRecommended || 'Estándar'} ({specs.oilCapacity || 'N/D'})
                </Text>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <View style={[styles.finBox, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }]}>
                <Text style={{ fontFamily: F.medium, fontSize: 10, color: colors.onSurfaceVariant }}>COMBUSTIBLE</Text>
                <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: '#F59E0B' }}>
                  ${financialStats.totalFuelUSD.toFixed(2)}
                </Text>
              </View>
              <View style={[styles.finBox, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }]}>
                <Text style={{ fontFamily: F.medium, fontSize: 10, color: colors.onSurfaceVariant }}>SERVICIOS</Text>
                <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: '#3B82F6' }}>
                  ${financialStats.totalServicesUSD.toFixed(2)}
                </Text>
              </View>
              <View style={[styles.finBox, { backgroundColor: isDark ? '#0B111E' : '#F8FAFC' }]}>
                <Text style={{ fontFamily: F.medium, fontSize: 10, color: colors.onSurfaceVariant }}>TOTAL</Text>
                <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: '#10B981' }}>
                  ${financialStats.totalCostUSD.toFixed(2)}
                </Text>
              </View>
            </View>

            <Text style={{ fontFamily: F.bold, color: colors.onSurface, fontSize: 13, marginTop: 18, marginBottom: 8 }}>
              ESTADO DE COMPONENTES
            </Text>
            <View style={{ gap: 8 }}>
              {componentsAnalysis.map(c => (
                <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: colors.outlineVariant }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.bold, color: colors.onSurface, fontSize: 12 }}>{c.name}</Text>
                    <Text style={{ fontFamily: F.regular, color: colors.onSurfaceVariant, fontSize: 10.5 }}>
                      Restante: ~{c.kmRemaining.toLocaleString()} km
                    </Text>
                  </View>
                  <Text style={{ fontFamily: F.extrabold, color: c.statusColor, fontSize: 12 }}>
                    {c.isConf ? `${c.wear}% (${c.status})` : c.status}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 48 : 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  pdfBadge: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center' },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  paperCard: { borderRadius: 20, padding: 18, borderWidth: 1 },
  finBox: { flex: 1, padding: 10, borderRadius: 12 },
});
