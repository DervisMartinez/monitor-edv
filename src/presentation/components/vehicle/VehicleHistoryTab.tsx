import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto } from '../../context/MotoContext';
import { VEHICLE_COMPONENT_NAMES, VEHICLE_COMPONENT_ICONS } from '../../../constants/vehicleTelemetry';

type HistoryFilter = 'all' | 'fuel' | 'service' | 'odometer';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export const VehicleHistoryTab: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { activeVehicle, vehicleServices, vehicleOdometerLogs } = useMyMoto();
  const { width: windowWidth } = useWindowDimensions();
  const isSmallPhone = windowWidth < 365;

  const [filter, setFilter] = useState<HistoryFilter>('all');

  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  const timelineEvents = useMemo(() => {
    if (!activeVehicle) return [];
    const list: {
      id: string;
      category: 'fuel' | 'service' | 'odometer';
      title: string;
      subtitle: string;
      dateIso: string;
      costUSD: number;
      liters: number;
      deltaKm: number;
      icon: string;
      color: string;
    }[] = [];

    vehicleServices
      .filter(s => s.vehicleId === activeVehicle.id)
      .forEach(s => {
        const isFuel = s.type === 'fuel';
        list.push({
          id: `vs-${s.id}`,
          category: isFuel ? 'fuel' : 'service',
          title: VEHICLE_COMPONENT_NAMES[s.type] || s.type,
          subtitle: `${s.odometer.toLocaleString()} km${s.liters ? ` • ${s.liters} L` : ''}${s.performedBy ? ` • ${s.performedBy}` : ''}${s.notes ? `\n${s.notes}` : ''}`,
          dateIso: s.date || s.createdAt || new Date().toISOString(),
          costUSD: Number(s.costUSD || 0),
          liters: Number(s.liters || 0),
          deltaKm: 0,
          icon: VEHICLE_COMPONENT_ICONS[s.type] || (isFuel ? 'local-gas-station' : 'build'),
          color: isFuel ? '#F59E0B' : '#3B82F6',
        });
      });

    vehicleOdometerLogs
      .filter(o => o.vehicleId === activeVehicle.id)
      .forEach(o => {
        list.push({
          id: `vo-${o.id}`,
          category: 'odometer',
          title: `Odómetro: ${o.odometer.toLocaleString()} km`,
          subtitle: `+${(o.deltaKm || 0).toLocaleString()} km registrados${o.notes ? ` • ${o.notes}` : ''}`,
          dateIso: o.date || o.createdAt || new Date().toISOString(),
          costUSD: 0,
          liters: 0,
          deltaKm: Number(o.deltaKm || 0),
          icon: 'speed',
          color: '#10B981',
        });
      });

    return list.sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime());
  }, [activeVehicle, vehicleServices, vehicleOdometerLogs]);

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return timelineEvents;
    return timelineEvents.filter(e => e.category === filter);
  }, [timelineEvents, filter]);

  const totals = useMemo(() => {
    return filteredEvents.reduce(
      (acc, e) => ({
        usd: acc.usd + e.costUSD,
        liters: acc.liters + e.liters,
        km: acc.km + e.deltaKm,
      }),
      { usd: 0, liters: 0, km: 0 }
    );
  }, [filteredEvents]);

  const groupedByMonth = useMemo(() => {
    const groups: { monthLabel: string; totalUsd: number; items: typeof filteredEvents }[] = [];
    const map = new Map<string, { totalUsd: number; items: typeof filteredEvents }>();

    filteredEvents.forEach(item => {
      const d = new Date(item.dateIso);
      const valid = !isNaN(d.getTime());
      const label = valid ? `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}` : 'Reciente';
      if (!map.has(label)) map.set(label, { totalUsd: 0, items: [] });
      const g = map.get(label)!;
      g.totalUsd += item.costUSD;
      g.items.push(item);
    });

    map.forEach((v, k) => groups.push({ monthLabel: k, totalUsd: v.totalUsd, items: v.items }));
    return groups;
  }, [filteredEvents]);

  const cardBg = isDark ? '#151E32' : '#FFFFFF';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;

  if (!activeVehicle) return null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ padding: isSmallPhone ? 12 : 16, paddingBottom: 110 }}
      showsVerticalScrollIndicator={false}
    >
      <Text style={{ fontFamily: F.bold, color: colors.primary, fontSize: 10.5, letterSpacing: 1 }}>
        HISTORIAL DE UNIDAD ASIGNADA
      </Text>
      <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontSize: 19, marginTop: 2 }}>
        Bitácora de {activeVehicle.brand} {activeVehicle.model}
      </Text>

      {/* Summary Banner */}
      <View style={[styles.summaryCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10.5 }}>Inversión</Text>
          <Text style={{ fontFamily: F.extrabold, color: '#10B981', fontSize: 16 }}>
            ${totals.usd.toFixed(2)} USD
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10.5 }}>Combustible</Text>
          <Text style={{ fontFamily: F.extrabold, color: '#F59E0B', fontSize: 16 }}>
            {totals.liters.toFixed(1)} L
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 10.5 }}>Km Bitácora</Text>
          <Text style={{ fontFamily: F.extrabold, color: colors.primary, fontSize: 16 }}>
            +{totals.km.toLocaleString()} km
          </Text>
        </View>
      </View>

      {/* Filters */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 16 }}>
        {([
          { id: 'all', label: 'Todos' },
          { id: 'fuel', label: 'Combustible' },
          { id: 'service', label: 'Mantenimiento' },
          { id: 'odometer', label: 'Odómetros' },
        ] as { id: HistoryFilter; label: string }[]).map(f => {
          const isSel = filter === f.id;
          return (
            <TouchableOpacity
              key={f.id}
              onPress={() => setFilter(f.id)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: isSel ? colors.primary : cardBg,
                  borderColor: isSel ? colors.primary : colors.outlineVariant,
                },
              ]}
            >
              <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: isSel ? colors.onPrimary : textSecondary }}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {groupedByMonth.length === 0 ? (
        <View style={[styles.emptyBox, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
          <MaterialIcons name="history" size={40} color={textSecondary} />
          <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 14, marginTop: 8 }}>
            Sin eventos en esta bitácora
          </Text>
        </View>
      ) : (
        <View style={{ gap: 18 }}>
          {groupedByMonth.map(group => (
            <View key={group.monthLabel}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={{ fontFamily: F.bold, color: textSecondary, fontSize: 12, textTransform: 'uppercase' }}>
                  {group.monthLabel}
                </Text>
                {group.totalUsd > 0 && (
                  <Text style={{ fontFamily: F.bold, color: '#10B981', fontSize: 12 }}>
                    ${group.totalUsd.toFixed(2)} USD
                  </Text>
                )}
              </View>

              <View style={{ gap: 10 }}>
                {group.items.map(ev => (
                  <View key={ev.id} style={[styles.eventCard, { backgroundColor: cardBg, borderColor: colors.outlineVariant }]}>
                    <View style={[styles.eventIcon, { backgroundColor: `${ev.color}20` }]}>
                      <MaterialIcons name={ev.icon as any} size={18} color={ev.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontFamily: F.bold, color: textPrimary, fontSize: 13, flex: 1 }}>
                          {ev.title}
                        </Text>
                        {ev.costUSD > 0 && (
                          <Text style={{ fontFamily: F.extrabold, color: '#10B981', fontSize: 12.5 }}>
                            ${ev.costUSD.toFixed(2)}
                          </Text>
                        )}
                      </View>
                      <Text style={{ fontFamily: F.medium, color: textSecondary, fontSize: 11, marginTop: 2 }}>
                        {ev.subtitle}
                      </Text>
                      <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 10, marginTop: 4 }}>
                        {new Date(ev.dateIso).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  summaryCard: { flexDirection: 'row', borderRadius: 16, padding: 14, borderWidth: 1, marginVertical: 14, gap: 8 },
  filterPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  emptyBox: { borderRadius: 18, padding: 28, borderWidth: 1, alignItems: 'center' },
  eventCard: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, alignItems: 'flex-start' },
  eventIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 2 },
});
