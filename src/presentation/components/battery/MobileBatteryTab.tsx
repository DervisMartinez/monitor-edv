import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../../context/ThemeContext';
import { useMyMoto } from '../../context/MotoContext';
import {
  BatteryChargeMode,
  BatteryModuleReading,
  BatteryPercentageReport,
  InverterSystem,
} from '../../../domain/entities/InverterBattery';
import {
  CHARGE_MODE_META,
  INVERTER_STATUS_META,
  getBatteryHealthTone,
  getExpectedVoltageRange,
  getLocalDateKey,
} from '../../../constants/inverterBattery';
import {
  isStoredLocalPath,
  resolveMediaUri,
  uploadImageToPredefinedPath,
} from '../../../services/localMediaService';

const F = {
  extrabold: 'Montserrat_800ExtraBold',
  bold: 'Montserrat_700Bold',
  semibold: 'Montserrat_600SemiBold',
  medium: 'Montserrat_500Medium',
  regular: 'Montserrat_400Regular',
};

const SOC_QUICK_PRESETS = [100, 85, 70, 50, 25, 15];

const formatTimeHHMM = (d: Date = new Date()): string => {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const getRoleLabel = (role?: string): string => {
  if (role === 'superadmin') return 'Super Admin';
  if (role === 'tecnico') return 'Técnico';
  return 'Operador';
};

const buildModuleRows = (count: number, fallbackSoc = 100): BatteryModuleReading[] => {
  const safeCount = Math.max(1, Math.min(20, count || 1));
  return Array.from({ length: safeCount }, (_, idx) => ({
    moduleIndex: idx + 1,
    moduleLabel: `Módulo LP1600 #${idx + 1}`,
    socPct: fallbackSoc,
    status: 'normal',
  }));
};

interface MobileBatteryTabProps {
  captureOpen?: boolean;
  onCloseCapture?: () => void;
}

export const MobileBatteryTab: React.FC<MobileBatteryTabProps> = ({
  captureOpen = false,
  onCloseCapture,
}) => {
  const { colors, isDark } = useTheme();
  const {
    inverters,
    batteryReports,
    addBatteryReport,
    currentUser,
    isSuperUser,
  } = useMyMoto();

  // Filter inverters accessible to the signed-in user
  const visibleInverters = useMemo<InverterSystem[]>(() => {
    if (isSuperUser || !currentUser?.companyId) return inverters;
    const companyMatches = inverters.filter(
      (inv) => !inv.companyId || inv.companyId === currentUser.companyId
    );
    return companyMatches.length > 0 ? companyMatches : inverters;
  }, [inverters, isSuperUser, currentUser]);

  const [selectedInverterId, setSelectedInverterId] = useState<string>('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'photo' | 'today'>('all');
  const [localCaptureOpen, setLocalCaptureOpen] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [zoomReport, setZoomReport] = useState<BatteryPercentageReport | null>(null);

  const activeInverter = useMemo(() => {
    if (visibleInverters.length === 0) return null;
    return visibleInverters.find((inv) => inv.id === selectedInverterId) || visibleInverters[0];
  }, [visibleInverters, selectedInverterId]);

  const todayKey = getLocalDateKey();

  const inverterReports = useMemo(() => {
    const visibleIds = new Set(visibleInverters.map((i) => i.id));
    const list = batteryReports.filter((r) =>
      activeInverter ? r.inverterId === activeInverter.id : visibleIds.has(r.inverterId)
    );
    return [...list].sort(
      (a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime()
    );
  }, [batteryReports, activeInverter, visibleInverters]);

  const filteredReports = useMemo(() => {
    if (historyFilter === 'photo') {
      return inverterReports.filter((r) => Boolean(r.evidenceImageUrl));
    }
    if (historyFilter === 'today') {
      return inverterReports.filter(
        (r) => (r.reportDate || r.reportedAt.slice(0, 10)) === todayKey
      );
    }
    return inverterReports;
  }, [inverterReports, historyFilter, todayKey]);

  const latestReport = inverterReports[0] || null;

  const reportedTodayCount = useMemo(() => {
    return inverterReports.filter(
      (r) => (r.reportDate || r.reportedAt.slice(0, 10)) === todayKey
    ).length;
  }, [inverterReports, todayKey]);

  const isCaptureOpen = Boolean(captureOpen || localCaptureOpen);

  const handleOpenLocalCapture = () => {
    if (visibleInverters.length === 0) {
      Alert.alert(
        'Sin inversores registrados',
        'Aún no hay inversores Must configurados en el sistema. Regístralo primero desde el Panel Web.'
      );
      return;
    }
    setLocalCaptureOpen(true);
  };

  const handleCloseCapture = () => {
    setLocalCaptureOpen(false);
    onCloseCapture?.();
  };

  // Visual theme tokens
  const rootBg = isDark ? '#0B0F19' : '#F4F7FA';
  const cardBg = colors.surface;
  const subBg = isDark ? '#1A202E' : '#F1F5F9';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : '#E2E8F0';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const primaryAccent = isDark ? '#60A5FA' : '#001136';

  const signerDisplayName = currentUser?.fullName?.trim() || 'Operador Autenticado';

  return (
    <View style={[styles.root, { backgroundColor: rootBg }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Mobile Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerTitleWrap}>
            <View style={[styles.brandBadge, { backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : '#001136' }]}>
              <MaterialCommunityIcons
                name="battery-charging-high"
                size={20}
                color={isDark ? '#38BDF8' : '#FFFFFF'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.pageTitle, { color: textPrimary, fontFamily: F.extrabold }]} numberOfLines={1}>
                Baterías Must LP1600
              </Text>
              <Text style={[styles.pageSubtitle, { color: textSecondary, fontFamily: F.medium }]} numberOfLines={1}>
                Control fotográfico de carga LiFePO4 · {signerDisplayName}
              </Text>
            </View>
          </View>
        </View>

        {/* Success Confirmation Toast Banner */}
        {successBanner && (
          <View style={[styles.successBanner, { backgroundColor: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.35)' }]}>
            <MaterialIcons name="check-circle" size={18} color="#10B981" />
            <Text style={[styles.successText, { color: isDark ? '#6EE7B7' : '#065F46', fontFamily: F.semibold }]}>
              {successBanner}
            </Text>
            <TouchableOpacity onPress={() => setSuccessBanner(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialIcons name="close" size={16} color="#10B981" />
            </TouchableOpacity>
          </View>
        )}

        {/* Empty State if no inverters are registered yet */}
        {visibleInverters.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={[styles.emptyIconCircle, { backgroundColor: subBg }]}>
              <MaterialCommunityIcons name="battery-off-outline" size={34} color={textSecondary} />
            </View>
            <Text style={[styles.emptyTitle, { color: textPrimary, fontFamily: F.bold }]}>
              Sin inversores Must configurados
            </Text>
            <Text style={[styles.emptyDesc, { color: textSecondary, fontFamily: F.regular }]}>
              Cuando el administrador registre un inversor Must y banco LP1600 en el Panel Web Administrativo, podrás tomar la foto de carga y firmar los reportes diarios desde aquí.
            </Text>
          </View>
        ) : (
          <>
            {/* Horizontal Inverter Selector Pills when multiple exist */}
            {visibleInverters.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.invSelectorRow}
              >
                {visibleInverters.map((inv) => {
                  const selected = inv.id === activeInverter?.id;
                  const tone = getBatteryHealthTone(
                    inv.currentSocPct,
                    inv.lowBatteryThresholdPct,
                    inv.criticalBatteryThresholdPct
                  );
                  return (
                    <TouchableOpacity
                      key={inv.id}
                      onPress={() => setSelectedInverterId(inv.id)}
                      activeOpacity={0.85}
                      style={[
                        styles.invPill,
                        {
                          backgroundColor: selected ? primaryAccent : cardBg,
                          borderColor: selected ? primaryAccent : borderCol,
                        },
                      ]}
                    >
                      <View style={[styles.dotSmall, { backgroundColor: tone.color }]} />
                      <Text
                        style={{
                          fontFamily: F.bold,
                          fontSize: 12,
                          color: selected ? (isDark ? '#001136' : '#FFFFFF') : textPrimary,
                        }}
                        numberOfLines={1}
                      >
                        {inv.name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: F.extrabold,
                          fontSize: 12,
                          fontVariant: ['tabular-nums'],
                          color: selected ? (isDark ? '#001136' : '#E0F2FE') : tone.color,
                        }}
                      >
                        {Math.round(inv.currentSocPct)}%
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {/* Active Inverter Hero Telemetry + Camera CTA Card */}
            {activeInverter && (() => {
              const tone = getBatteryHealthTone(
                activeInverter.currentSocPct,
                activeInverter.lowBatteryThresholdPct,
                activeInverter.criticalBatteryThresholdPct
              );
              const statusMeta = INVERTER_STATUS_META[activeInverter.status] || INVERTER_STATUS_META.online;
              const safePct = Math.max(0, Math.min(100, activeInverter.currentSocPct || 0));

              return (
                <View style={[styles.heroCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.heroTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.invName, { color: textPrimary, fontFamily: F.extrabold }]}>
                        {activeInverter.name}
                      </Text>
                      <Text style={[styles.invModel, { color: textSecondary, fontFamily: F.medium }]}>
                        {activeInverter.brand} {activeInverter.inverterModel} · {activeInverter.batteryModel}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusMeta.bgColor }]}>
                      <Text style={[styles.statusBadgeText, { color: statusMeta.color, fontFamily: F.bold }]}>
                        {statusMeta.label}
                      </Text>
                    </View>
                  </View>

                  {/* Location & Bank Specs Chips */}
                  <View style={styles.specChipsRow}>
                    <View style={[styles.specChip, { backgroundColor: subBg }]}>
                      <MaterialCommunityIcons name="battery-sync" size={14} color={textSecondary} />
                      <Text style={[styles.specChipText, { color: textPrimary, fontFamily: F.semibold }]}>
                        {activeInverter.batteryCount} × {activeInverter.unitCapacityAh}Ah ({activeInverter.totalCapacityKwh.toFixed(2)} kWh)
                      </Text>
                    </View>
                    <View style={[styles.specChip, { backgroundColor: isDark ? 'rgba(96, 165, 250, 0.14)' : '#EFF6FF' }]}>
                      <MaterialIcons name="autorenew" size={14} color={primaryAccent} />
                      <Text style={[styles.specChipText, { color: primaryAccent, fontFamily: F.bold, fontVariant: ['tabular-nums'] }]}>
                        {activeInverter.currentCycles !== undefined
                          ? `${activeInverter.currentCycles.toLocaleString()} / ${(activeInverter.ratedCycleLife || 6000).toLocaleString()} ciclos`
                          : `Ciclos: -- / ${(activeInverter.ratedCycleLife || 6000).toLocaleString()}`}
                      </Text>
                    </View>
                    {activeInverter.companyName ? (
                      <View style={[styles.specChip, { backgroundColor: subBg }]}>
                        <MaterialIcons name="business" size={14} color={textSecondary} />
                        <Text style={[styles.specChipText, { color: textSecondary, fontFamily: F.semibold }]}>
                          {activeInverter.companyName}
                        </Text>
                      </View>
                    ) : null}
                    <View
                      style={[
                        styles.specChip,
                        {
                          backgroundColor:
                            reportedTodayCount > 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={reportedTodayCount > 0 ? 'verified' : 'schedule'}
                        size={14}
                        color={reportedTodayCount > 0 ? '#10B981' : '#F59E0B'}
                      />
                      <Text
                        style={[
                          styles.specChipText,
                          {
                            color: reportedTodayCount > 0 ? '#10B981' : '#F59E0B',
                            fontFamily: F.bold,
                          },
                        ]}
                      >
                        {reportedTodayCount > 0 ? `${reportedTodayCount} rev. hoy` : 'Pendiente hoy'}
                      </Text>
                    </View>
                  </View>

                  {/* Big Live SoC Display & Bar */}
                  <View style={[styles.socPanel, { backgroundColor: subBg, borderColor: borderCol }]}>
                    <View style={styles.socValueRow}>
                      <View>
                        <Text style={[styles.socLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                          ÚLTIMO PORCENTAJE REGISTRADO
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
                          <Text
                            style={[
                              styles.socBigNumber,
                              { color: tone.color, fontFamily: F.extrabold },
                            ]}
                          >
                            {Math.round(safePct)}%
                          </Text>
                          {activeInverter.currentVoltageV !== undefined && (
                            <Text
                              style={[
                                styles.voltageInline,
                                { color: textPrimary, fontFamily: F.bold },
                              ]}
                            >
                              {activeInverter.currentVoltageV.toFixed(1)} V DC
                            </Text>
                          )}
                        </View>
                      </View>

                      <View style={[styles.healthPill, { backgroundColor: tone.bgColor }]}>
                        <MaterialIcons name={tone.icon as any} size={16} color={tone.color} />
                        <Text style={[styles.healthPillText, { color: tone.color, fontFamily: F.bold }]}>
                          {tone.label}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.progressTrack, { backgroundColor: isDark ? '#0B0F19' : '#E2E8F0' }]}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${safePct}%`, backgroundColor: tone.color },
                        ]}
                      />
                    </View>

                    {latestReport ? (
                      <Text style={[styles.lastSyncCaption, { color: textSecondary, fontFamily: F.medium }]}>
                        Última revisión: {latestReport.reportDate} · {formatTimeHHMM(new Date(latestReport.reportedAt))} · Firmado por {latestReport.reportedByName || 'Operador'}
                      </Text>
                    ) : (
                      <Text style={[styles.lastSyncCaption, { color: textSecondary, fontFamily: F.medium }]}>
                        Sin reportes previos. Registra la primera fotografía de carga.
                      </Text>
                    )}
                  </View>

                  {/* Primary Mobile Camera Report CTA */}
                  <TouchableOpacity
                    onPress={handleOpenLocalCapture}
                    activeOpacity={0.88}
                    style={[
                      styles.primaryCaptureCta,
                      { backgroundColor: isDark ? '#38BDF8' : '#001136' },
                    ]}
                  >
                    <MaterialIcons
                      name="photo-camera"
                      size={22}
                      color={isDark ? '#001136' : '#FFFFFF'}
                    />
                    <Text
                      style={[
                        styles.primaryCaptureCtaText,
                        { color: isDark ? '#001136' : '#FFFFFF', fontFamily: F.extrabold },
                      ]}
                    >
                      Tomar Foto de Carga y Reportar
                    </Text>
                    <MaterialIcons
                      name="arrow-forward"
                      size={18}
                      color={isDark ? '#001136' : '#FFFFFF'}
                    />
                  </TouchableOpacity>
                </View>
              );
            })()}

            {/* History Feed Header + Filter Pills */}
            <View style={styles.historySectionHeader}>
              <Text style={[styles.historyTitle, { color: textPrimary, fontFamily: F.extrabold }]}>
                Bitácora Fotográfica ({filteredReports.length})
              </Text>
              <View style={styles.filterPillsRow}>
                {([
                  { key: 'all', label: 'Todos' },
                  { key: 'photo', label: 'Con Foto' },
                  { key: 'today', label: 'Hoy' },
                ] as const).map((item) => {
                  const active = historyFilter === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      onPress={() => setHistoryFilter(item.key)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: active ? primaryAccent : cardBg,
                          borderColor: active ? primaryAccent : borderCol,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: F.bold,
                          fontSize: 11,
                          color: active ? (isDark ? '#001136' : '#FFFFFF') : textSecondary,
                        }}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Report Feed Items */}
            {filteredReports.length === 0 ? (
              <View style={[styles.emptyFeedBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <MaterialIcons name="photo-library" size={28} color={textSecondary} />
                <Text style={{ fontFamily: F.semibold, color: textPrimary, fontSize: 14, marginTop: 8 }}>
                  No hay reportes en este filtro
                </Text>
                <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
                  Toca «Tomar Foto de Carga y Reportar» para subir la lectura con firma de tu usuario.
                </Text>
              </View>
            ) : (
              <View style={styles.feedList}>
                {filteredReports.map((rep) => {
                  const tone = getBatteryHealthTone(
                    rep.socPct,
                    activeInverter?.lowBatteryThresholdPct ?? 25,
                    activeInverter?.criticalBatteryThresholdPct ?? 15
                  );
                  const modeMeta = CHARGE_MODE_META[rep.chargeMode] || CHARGE_MODE_META.float_standby;
                  const dt = new Date(rep.reportedAt);
                  const timeText = Number.isNaN(dt.getTime()) ? '--:--' : formatTimeHHMM(dt);
                  const imgUri = resolveMediaUri(rep.evidenceImageUrl);

                  return (
                    <View
                      key={rep.id}
                      style={[styles.reportCard, { backgroundColor: cardBg, borderColor: borderCol }]}
                    >
                      <View style={styles.reportCardRow}>
                        {/* Thumbnail / Photo */}
                        {imgUri ? (
                          <TouchableOpacity
                            onPress={() => setZoomReport(rep)}
                            activeOpacity={0.85}
                            style={styles.thumbWrapper}
                          >
                            <Image source={{ uri: imgUri }} style={styles.thumbImg} resizeMode="cover" />
                            <View style={styles.thumbZoomOverlay}>
                              <MaterialIcons name="zoom-in" size={14} color="#FFFFFF" />
                            </View>
                          </TouchableOpacity>
                        ) : (
                          <View style={[styles.thumbPlaceholder, { backgroundColor: subBg, borderColor: borderCol }]}>
                            <MaterialIcons name="no-photography" size={20} color={textSecondary} />
                            <Text style={{ fontFamily: F.semibold, fontSize: 9.5, color: textSecondary, marginTop: 2 }}>
                              Sin foto
                            </Text>
                          </View>
                        )}

                        {/* Telemetry & Notes */}
                        <View style={styles.reportBody}>
                          <View style={styles.reportTopLine}>
                            <View style={[styles.socBadgeSmall, { backgroundColor: tone.bgColor }]}>
                              <Text style={[styles.socBadgeSmallText, { color: tone.color, fontFamily: F.extrabold }]}>
                                {Math.round(rep.socPct)}% SoC
                              </Text>
                            </View>

                            <View style={[styles.modeBadgeSmall, { backgroundColor: modeMeta.bgColor }]}>
                              <MaterialIcons name={modeMeta.icon as any} size={12} color={modeMeta.color} />
                              <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: modeMeta.color }}>
                                {modeMeta.shortLabel}
                              </Text>
                            </View>

                            {rep.cyclesCount !== undefined && (
                              <View style={[styles.modeBadgeSmall, { backgroundColor: isDark ? 'rgba(96, 165, 250, 0.14)' : '#EFF6FF' }]}>
                                <MaterialIcons name="autorenew" size={12} color={primaryAccent} />
                                <Text style={{ fontFamily: F.bold, fontSize: 10.5, fontVariant: ['tabular-nums'], color: primaryAccent }}>
                                  {rep.cyclesCount} ciclos
                                </Text>
                              </View>
                            )}
                          </View>

                          <View style={styles.reportMetaRow}>
                            <MaterialIcons name="event" size={13} color={textSecondary} />
                            <Text style={[styles.reportMetaText, { color: textPrimary, fontFamily: F.bold }]}>
                              {rep.reportDate} · {timeText}
                            </Text>
                            {rep.voltageV !== undefined && (
                              <Text style={[styles.reportVoltageText, { color: textSecondary, fontFamily: F.semibold }]}>
                                · {rep.voltageV.toFixed(1)}V
                              </Text>
                            )}
                          </View>

                          {rep.notes ? (
                            <Text
                              style={[styles.reportNotes, { color: textSecondary, fontFamily: F.regular }]}
                              numberOfLines={3}
                            >
                              {rep.notes}
                            </Text>
                          ) : null}

                          <View style={[styles.signedFooter, { borderTopColor: borderCol }]}>
                            <MaterialIcons name="verified-user" size={13} color="#10B981" />
                            <Text
                              style={[styles.signedFooterText, { color: textSecondary, fontFamily: F.semibold }]}
                              numberOfLines={1}
                            >
                              Firmado: {rep.reportedByName || 'Operador'}
                              {rep.reportedByEmail ? ` (${rep.reportedByEmail})` : ''}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {isCaptureOpen && visibleInverters.length > 0 && (
        <BatteryCaptureModal
          visibleInverters={visibleInverters}
          initialInverter={activeInverter || visibleInverters[0]}
          currentUser={currentUser}
          addBatteryReport={addBatteryReport}
          isDark={isDark}
          cardBg={cardBg}
          subBg={subBg}
          borderCol={borderCol}
          textPrimary={textPrimary}
          textSecondary={textSecondary}
          primaryAccent={primaryAccent}
          onClose={handleCloseCapture}
          onSaved={(savedInvId, message) => {
            setSelectedInverterId(savedInvId);
            setSuccessBanner(message);
            handleCloseCapture();
          }}
        />
      )}

      {isCaptureOpen && visibleInverters.length === 0 && (
        <Modal visible transparent animationType="fade" onRequestClose={handleCloseCapture}>
          <View style={styles.zoomBackdrop}>
            <View style={[styles.zoomCard, { backgroundColor: cardBg, borderColor: borderCol, padding: 20 }]}>
              <Text style={{ fontFamily: F.bold, fontSize: 16, color: textPrimary, textAlign: 'center' }}>
                Sin inversores Must configurados
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 13, color: textSecondary, textAlign: 'center', marginTop: 8 }}>
                Registra primero un inversor Must y banco LP1600 desde el Panel Web Administrativo.
              </Text>
              <TouchableOpacity
                onPress={handleCloseCapture}
                style={[styles.primaryCaptureCta, { backgroundColor: primaryAccent, marginTop: 16 }]}
              >
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: isDark ? '#001136' : '#FFFFFF' }}>
                  Entendido
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* =================================================================== */}
      {/* MODAL DE ZOOM DE EVIDENCIA FOTOGRÁFICA                              */}
      {/* =================================================================== */}
      <Modal
        visible={Boolean(zoomReport)}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomReport(null)}
      >
        <View style={styles.zoomBackdrop}>
          <View style={[styles.zoomCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={[styles.zoomHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.extrabold, fontSize: 14, color: textPrimary }} numberOfLines={1}>
                  Evidencia · {zoomReport?.socPct}% SoC{zoomReport?.cyclesCount !== undefined ? ` · ${zoomReport.cyclesCount} ciclos` : ''}
                </Text>
                <Text style={{ fontFamily: F.medium, fontSize: 11.5, color: textSecondary }} numberOfLines={1}>
                  {zoomReport?.reportDate} · Firmado por {zoomReport?.reportedByName || 'Operador'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setZoomReport(null)}
                style={[styles.modalCloseBtn, { backgroundColor: subBg }]}
              >
                <MaterialIcons name="close" size={20} color={textPrimary} />
              </TouchableOpacity>
            </View>

            {zoomReport?.evidenceImageUrl ? (
              <Image
                source={{ uri: resolveMediaUri(zoomReport.evidenceImageUrl) }}
                style={styles.zoomImage}
                resizeMode="contain"
              />
            ) : null}

            {zoomReport?.notes ? (
              <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: textPrimary, padding: 14 }}>
                {zoomReport.notes}
              </Text>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
};

interface BatteryCaptureModalProps {
  visibleInverters: InverterSystem[];
  initialInverter: InverterSystem;
  currentUser: any;
  addBatteryReport: (
    report: Omit<BatteryPercentageReport, 'id' | 'createdAt'>
  ) => Promise<BatteryPercentageReport>;
  isDark: boolean;
  cardBg: string;
  subBg: string;
  borderCol: string;
  textPrimary: string;
  textSecondary: string;
  primaryAccent: string;
  onClose: () => void;
  onSaved: (inverterId: string, message: string) => void;
}

const BatteryCaptureModal: React.FC<BatteryCaptureModalProps> = ({
  visibleInverters,
  initialInverter,
  currentUser,
  addBatteryReport,
  isDark,
  cardBg,
  subBg,
  borderCol,
  textPrimary,
  textSecondary,
  primaryAccent,
  onClose,
  onSaved,
}) => {
  const initialSoc = Number.isFinite(initialInverter.currentSocPct)
    ? Math.round(initialInverter.currentSocPct)
    : 100;

  const [formInverterId, setFormInverterId] = useState<string>(initialInverter.id);
  const [socInput, setSocInput] = useState<string>(String(initialSoc));
  const [cyclesInput, setCyclesInput] = useState<string>(
    initialInverter.currentCycles !== undefined ? String(initialInverter.currentCycles) : ''
  );
  const [voltageInput, setVoltageInput] = useState<string>(
    initialInverter.currentVoltageV !== undefined ? String(initialInverter.currentVoltageV) : ''
  );
  const [loadInput, setLoadInput] = useState<string>('');
  const [wattsInput, setWattsInput] = useState<string>('');
  const [tempInput, setTempInput] = useState<string>('');
  const [chargeMode, setChargeMode] = useState<BatteryChargeMode>(() =>
    initialInverter.status === 'discharging'
      ? 'discharging'
      : initialInverter.status === 'charging'
      ? 'charging_solar'
      : initialInverter.status === 'offline'
      ? 'fault'
      : 'float_standby'
  );
  const [reportDate, setReportDate] = useState<string>(() => getLocalDateKey());
  const [reportTime, setReportTime] = useState<string>(() => formatTimeHHMM());
  const [photoCapturedAtLabel, setPhotoCapturedAtLabel] = useState<string | null>(null);
  const [evidenceImageUrl, setEvidenceImageUrl] = useState<string>('');
  const [notesInput, setNotesInput] = useState<string>('');
  const [showTechExtras, setShowTechExtras] = useState(false);
  const [enableModules, setEnableModules] = useState(false);
  const [moduleReadings, setModuleReadings] = useState<BatteryModuleReading[]>(() =>
    buildModuleRows(initialInverter.batteryCount, initialSoc)
  );

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const formInverter = useMemo(() => {
    return (
      visibleInverters.find((inv) => inv.id === formInverterId) ||
      initialInverter ||
      visibleInverters[0]
    );
  }, [visibleInverters, formInverterId, initialInverter]);

  const handleSyncNowTimestamp = () => {
    const now = new Date();
    setReportDate(getLocalDateKey(now));
    setReportTime(formatTimeHHMM(now));
    setFormError(null);
  };

  const saveCapturedDataUrl = async (dataUrl: string, fileName?: string) => {
    setIsUploadingPhoto(true);
    setPhotoUploadError(null);
    setFormError(null);
    try {
      const saved = await uploadImageToPredefinedPath(dataUrl, {
        folder: 'battery-reports',
        fileName: fileName || `lp1600-carga-${Date.now()}.jpg`,
        compressOnWeb: true,
      });
      const now = new Date();
      const dateStr = getLocalDateKey(now);
      const timeStr = formatTimeHHMM(now);
      setEvidenceImageUrl(saved.relativePath);
      setReportDate(dateStr);
      setReportTime(timeStr);
      setPhotoCapturedAtLabel(`${dateStr} · ${timeStr}`);
    } catch (err: any) {
      setPhotoUploadError(
        err?.message ||
          'No se pudo guardar la fotografía en la ruta local /uploads/battery-reports.'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handlePickPhoto = async (source: 'camera' | 'gallery') => {
    setPhotoUploadError(null);
    setFormError(null);

    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (source === 'camera') {
        input.setAttribute('capture', 'environment');
      }
      input.onchange = (e: any) => {
        const file = e.target?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const result = ev.target?.result as string;
          if (result) {
            await saveCapturedDataUrl(result, file.name);
          }
        };
        reader.readAsDataURL(file);
      };
      input.click();
      return;
    }

    try {
      if (source === 'camera') {
        const camPerm = await ImagePicker.requestCameraPermissionsAsync();
        if (!camPerm.granted) {
          Alert.alert(
            'Permiso de cámara requerido',
            'Habilita el acceso a la cámara para fotografiar la carga de las baterías Must LP1600.'
          );
          return;
        }
      } else {
        const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!libPerm.granted) {
          Alert.alert(
            'Permiso de galería requerido',
            'Habilita el acceso a tus fotos para adjuntar la evidencia de carga.'
          );
          return;
        }
      }

      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.78,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.78,
              base64: true,
            });

      if (!pickerResult.canceled && pickerResult.assets?.[0]) {
        const asset = pickerResult.assets[0];
        if (asset.base64) {
          const mime = asset.mimeType || 'image/jpeg';
          await saveCapturedDataUrl(
            `data:${mime};base64,${asset.base64}`,
            asset.fileName || undefined
          );
        } else if (asset.uri) {
          const now = new Date();
          setEvidenceImageUrl(asset.uri);
          setReportDate(getLocalDateKey(now));
          setReportTime(formatTimeHHMM(now));
          setPhotoCapturedAtLabel(`${getLocalDateKey(now)} · ${formatTimeHHMM(now)}`);
        }
      }
    } catch (err: any) {
      setPhotoUploadError(err?.message || 'Ocurrió un error al capturar o leer la fotografía.');
    }
  };

  const handleAdjustSoc = (delta: number) => {
    const current = parseFloat(socInput);
    const base = Number.isFinite(current) ? current : 50;
    const next = Math.max(0, Math.min(100, Math.round(base + delta)));
    setSocInput(String(next));
    setFormError(null);
  };

  const handleSubmitReport = async () => {
    setFormError(null);
    if (!formInverter) {
      setFormError('Selecciona un inversor Must válido.');
      return;
    }

    if (isUploadingPhoto) {
      setFormError('Espera un momento a que termine de guardarse la fotografía.');
      return;
    }

    if (!evidenceImageUrl.trim()) {
      setFormError(
        'Toma o adjunta la fotografía del porcentaje de carga antes de firmar el reporte.'
      );
      return;
    }

    const parsedSoc = parseFloat(socInput.replace(',', '.'));
    if (!Number.isFinite(parsedSoc) || parsedSoc < 0 || parsedSoc > 100) {
      setFormError('Ingresa un porcentaje de batería (SoC) válido entre 0% y 100%.');
      return;
    }

    const cleanCyclesStr = cyclesInput.trim();
    if (!cleanCyclesStr) {
      setFormError('Ingresa la cantidad de ciclos actuales de la batería Must LP1600.');
      return;
    }
    const parsedCycles = Number(cleanCyclesStr);
    if (!Number.isInteger(parsedCycles) || parsedCycles < 0) {
      setFormError('Ingresa un número entero válido de ciclos (0 o mayor).');
      return;
    }

    const trimmedDate = reportDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      setFormError('Ingresa una fecha de revisión válida en formato AAAA-MM-DD.');
      return;
    }

    const trimmedTime = reportTime.trim();
    if (!/^\d{2}:\d{2}$/.test(trimmedTime)) {
      setFormError('Ingresa una hora de revisión válida en formato HH:MM (ej. 14:30).');
      return;
    }

    const localDt = new Date(`${trimmedDate}T${trimmedTime}:00`);
    const reportedAtIso = Number.isNaN(localDt.getTime())
      ? new Date().toISOString()
      : localDt.toISOString();

    const parsedVoltage = voltageInput.trim() ? parseFloat(voltageInput.replace(',', '.')) : undefined;
    const parsedLoad = loadInput.trim() ? parseFloat(loadInput.replace(',', '.')) : undefined;
    const parsedWatts = wattsInput.trim() ? parseFloat(wattsInput.replace(',', '.')) : undefined;
    const parsedTemp = tempInput.trim() ? parseFloat(tempInput.replace(',', '.')) : undefined;

    const finalModules = enableModules
      ? moduleReadings.map((m) => ({
          ...m,
          status: (m.socPct <= formInverter.criticalBatteryThresholdPct
            ? 'alarm'
            : m.socPct <= formInverter.lowBatteryThresholdPct
            ? 'warning'
            : 'normal') as 'normal' | 'warning' | 'alarm',
        }))
      : undefined;

    const signerName = currentUser?.fullName?.trim() || currentUser?.email || 'Operador Móvil';
    const signerEmail = currentUser?.email?.trim() || undefined;

    setIsSubmitting(true);
    try {
      await addBatteryReport({
        inverterId: formInverter.id,
        inverterName: formInverter.name,
        companyId: formInverter.companyId,
        companyName: formInverter.companyName,
        departmentId: formInverter.departmentId,
        departmentName: formInverter.departmentName,
        reportDate: trimmedDate,
        reportedAt: reportedAtIso,
        socPct: Math.round(parsedSoc * 10) / 10,
        cyclesCount: parsedCycles,
        voltageV: parsedVoltage !== undefined && Number.isFinite(parsedVoltage) ? parsedVoltage : undefined,
        chargeMode,
        loadPct: parsedLoad !== undefined && Number.isFinite(parsedLoad) ? parsedLoad : undefined,
        powerWatts: parsedWatts !== undefined && Number.isFinite(parsedWatts) ? parsedWatts : undefined,
        temperatureC: parsedTemp !== undefined && Number.isFinite(parsedTemp) ? parsedTemp : undefined,
        moduleReadings: finalModules,
        evidenceImageUrl: evidenceImageUrl.trim(),
        reportedByUserId: currentUser?.id,
        reportedByName: signerName,
        reportedByEmail: signerEmail,
        notes: notesInput.trim() || undefined,
      });

      onSaved(
        formInverter.id,
        `Reporte guardado (${Math.round(parsedSoc)}% SoC · ${parsedCycles} ciclos · ${trimmedDate} ${trimmedTime}) firmado por ${signerName}.`
      );
    } catch (err: any) {
      setFormError(err?.message || 'No se pudo guardar el reporte. Intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const signerDisplayName = currentUser?.fullName?.trim() || 'Operador Autenticado';
  const signerDisplayEmail = currentUser?.email?.trim() || 'sin-correo@edv.local';
  const signerRoleLabel = getRoleLabel(currentUser?.role);

  const formParsedSoc = parseFloat(socInput.replace(',', '.'));
  const formValidSoc = Number.isFinite(formParsedSoc)
    ? Math.max(0, Math.min(100, formParsedSoc))
    : 0;
  const formHealth = getBatteryHealthTone(
    formValidSoc,
    formInverter.lowBatteryThresholdPct ?? 25,
    formInverter.criticalBatteryThresholdPct ?? 15
  );
  const formVoltageHint = getExpectedVoltageRange(formInverter.systemVoltage);
  const previewMediaUri = resolveMediaUri(evidenceImageUrl);

  return (
      <Modal
        visible
        animationType="slide"
        transparent
        onRequestClose={onClose}
      >
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[styles.modalSheet, { backgroundColor: cardBg, borderColor: borderCol }]}
          >
            {/* Modal Header */}
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={[styles.modalHeaderIcon, { backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : '#E0F2FE' }]}>
                  <MaterialIcons name="photo-camera" size={20} color="#0284C7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalTitle, { color: textPrimary, fontFamily: F.extrabold }]} numberOfLines={1}>
                    Reporte de Carga LP1600
                  </Text>
                  <Text style={[styles.modalSubtitle, { color: textSecondary, fontFamily: F.medium }]} numberOfLines={1}>
                    {formInverter ? `${formInverter.name} · ${formInverter.inverterModel}` : 'Inversor Must'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.modalCloseBtn, { backgroundColor: subBg }]}
              >
                <MaterialIcons name="close" size={20} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={styles.modalBodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Inverter Selector inside Modal when > 1 inverter */}
              {visibleInverters.length > 1 && (
                <View style={styles.formBlock}>
                  <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                    EQUIPO / INVERSOR MUST
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 6 }}>
                    {visibleInverters.map((inv) => {
                      const active = inv.id === formInverter?.id;
                      return (
                        <TouchableOpacity
                          key={inv.id}
                          onPress={() => {
                            setFormInverterId(inv.id);
                            setCyclesInput(inv.currentCycles !== undefined ? String(inv.currentCycles) : '');
                            setVoltageInput(inv.currentVoltageV !== undefined ? String(inv.currentVoltageV) : '');
                            setModuleReadings(buildModuleRows(inv.batteryCount, formValidSoc));
                          }}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: active ? primaryAccent : subBg,
                              borderColor: active ? primaryAccent : borderCol,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: F.bold,
                              fontSize: 12,
                              color: active ? (isDark ? '#001136' : '#FFFFFF') : textPrimary,
                            }}
                          >
                            {inv.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {/* STEP 1: FOTO DE LA CARGA ACTUAL */}
              <View style={styles.formBlock}>
                <View style={styles.fieldLabelRow}>
                  <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                    FOTO DE LA CARGA ACTUAL (PANTALLA / BMS) *
                  </Text>
                  {photoCapturedAtLabel ? (
                    <View style={[styles.syncBadge, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
                      <MaterialIcons name="schedule" size={11} color="#10B981" />
                      <Text style={{ fontFamily: F.bold, fontSize: 10, color: '#10B981' }}>
                        Foto {photoCapturedAtLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.cameraCard,
                    {
                      backgroundColor: subBg,
                      borderColor: photoUploadError ? '#EF4444' : evidenceImageUrl ? '#10B981' : borderCol,
                    },
                  ]}
                >
                  {isUploadingPhoto ? (
                    <View style={styles.cameraLoadingBox}>
                      <ActivityIndicator size="large" color={primaryAccent} />
                      <Text style={{ fontFamily: F.semibold, fontSize: 12.5, color: textPrimary, marginTop: 10 }}>
                        Guardando foto en /uploads/battery-reports...
                      </Text>
                    </View>
                  ) : previewMediaUri ? (
                    <View style={styles.photoPreviewWrap}>
                      <Image
                        source={{ uri: previewMediaUri }}
                        style={styles.photoPreviewImg}
                        resizeMode="cover"
                      />
                      <TouchableOpacity
                        onPress={() => {
                          setEvidenceImageUrl('');
                          setPhotoCapturedAtLabel(null);
                          setPhotoUploadError(null);
                        }}
                        style={styles.removePhotoBtn}
                        activeOpacity={0.85}
                      >
                        <MaterialIcons name="close" size={16} color="#FFFFFF" />
                      </TouchableOpacity>

                      {isStoredLocalPath(evidenceImageUrl) && (
                        <View style={styles.storedPathOverlay}>
                          <MaterialIcons name="folder" size={13} color="#10B981" />
                          <Text style={styles.storedPathOverlayText} numberOfLines={1}>
                            {evidenceImageUrl}
                          </Text>
                        </View>
                      )}
                    </View>
                  ) : (
                    <View style={styles.cameraEmptyBox}>
                      <View style={[styles.cameraIconCircle, { backgroundColor: isDark ? '#252E42' : '#E2E8F0' }]}>
                        <MaterialIcons name="add-a-photo" size={28} color={primaryAccent} />
                      </View>
                      <Text style={[styles.cameraEmptyTitle, { color: textPrimary, fontFamily: F.bold }]}>
                        Captura el display del inversor o batería
                      </Text>
                      <Text style={[styles.cameraEmptySub, { color: textSecondary, fontFamily: F.regular }]}>
                        Se guarda automáticamente en /uploads/battery-reports/
                      </Text>
                    </View>
                  )}

                  {/* Camera + Gallery Buttons */}
                  <View style={styles.photoActionBtns}>
                    <TouchableOpacity
                      onPress={() => handlePickPhoto('camera')}
                      disabled={isUploadingPhoto}
                      activeOpacity={0.88}
                      style={[
                        styles.photoSourceBtn,
                        { backgroundColor: primaryAccent, opacity: isUploadingPhoto ? 0.6 : 1 },
                      ]}
                    >
                      <MaterialIcons
                        name="photo-camera"
                        size={18}
                        color={isDark ? '#001136' : '#FFFFFF'}
                      />
                      <Text
                        style={{
                          fontFamily: F.bold,
                          fontSize: 12.5,
                          color: isDark ? '#001136' : '#FFFFFF',
                        }}
                      >
                        {previewMediaUri ? 'Repetir Foto' : 'Tomar Foto'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handlePickPhoto('gallery')}
                      disabled={isUploadingPhoto}
                      activeOpacity={0.88}
                      style={[
                        styles.photoSourceBtn,
                        {
                          backgroundColor: cardBg,
                          borderWidth: 1,
                          borderColor: borderCol,
                          opacity: isUploadingPhoto ? 0.6 : 1,
                        },
                      ]}
                    >
                      <MaterialIcons name="photo-library" size={18} color={textPrimary} />
                      <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }}>
                        Galería
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {photoUploadError && (
                  <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: '#EF4444', marginTop: 6 }}>
                    {photoUploadError}
                  </Text>
                )}
              </View>

              {/* STEP 2: PORCENTAJE ACTUAL AL MOMENTO DE LA FOTO */}
              <View style={styles.formBlock}>
                <View style={styles.fieldLabelRow}>
                  <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                    PORCENTAJE ACTUAL AL MOMENTO DE LA FOTO (SoC %) *
                  </Text>
                  <View style={[styles.healthMiniBadge, { backgroundColor: formHealth.bgColor }]}>
                    <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: formHealth.color }}>
                      {formHealth.label}
                    </Text>
                  </View>
                </View>

                <View style={[styles.socStepperRow, { backgroundColor: subBg, borderColor: borderCol }]}>
                  <TouchableOpacity
                    onPress={() => handleAdjustSoc(-5)}
                    style={[styles.stepBtn, { backgroundColor: cardBg, borderColor: borderCol }]}
                  >
                    <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: textPrimary }}>-5%</Text>
                  </TouchableOpacity>

                  <View style={styles.socInputCenter}>
                    <TextInput
                      value={socInput}
                      onChangeText={(t) => {
                        setSocInput(t);
                        setFormError(null);
                      }}
                      keyboardType="decimal-pad"
                      placeholder="100"
                      placeholderTextColor={textSecondary}
                      maxLength={5}
                      style={[
                        styles.socBigInput,
                        { color: formHealth.color, fontFamily: F.extrabold },
                      ]}
                    />
                    <Text style={[styles.socPercentSign, { color: textSecondary, fontFamily: F.extrabold }]}>
                      %
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => handleAdjustSoc(5)}
                    style={[styles.stepBtn, { backgroundColor: cardBg, borderColor: borderCol }]}
                  >
                    <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: textPrimary }}>+5%</Text>
                  </TouchableOpacity>
                </View>

                {/* Live SoC Progress Bar */}
                <View style={[styles.progressTrack, { backgroundColor: isDark ? '#0B0F19' : '#E2E8F0', marginTop: 8 }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${formValidSoc}%`, backgroundColor: formHealth.color },
                    ]}
                  />
                </View>

                {/* Quick SoC Presets */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, marginTop: 10 }}
                >
                  {SOC_QUICK_PRESETS.map((preset) => {
                    const active = Math.round(formValidSoc) === preset;
                    return (
                      <TouchableOpacity
                        key={preset}
                        onPress={() => {
                          setSocInput(String(preset));
                          setFormError(null);
                        }}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: active ? primaryAccent : subBg,
                            borderColor: active ? primaryAccent : borderCol,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontFamily: F.bold,
                            fontSize: 12,
                            fontVariant: ['tabular-nums'],
                            color: active ? (isDark ? '#001136' : '#FFFFFF') : textPrimary,
                          }}
                        >
                          {preset}%
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* CICLOS ACTUALES DE LA BATERÍA MUST LP1600 */}
              <View style={styles.formBlock}>
                <View style={styles.fieldLabelRow}>
                  <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                    CICLOS DE BATERÍA (BMS) *
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      const base = parseInt(cyclesInput, 10);
                      const next = Number.isFinite(base)
                        ? base + 1
                        : (formInverter.currentCycles ?? 0) + 1;
                      setCyclesInput(String(Math.max(0, next)));
                      setFormError(null);
                    }}
                    style={[styles.nowBtn, { backgroundColor: subBg, borderColor: borderCol }]}
                  >
                    <MaterialIcons name="add" size={13} color={primaryAccent} />
                    <Text style={{ fontFamily: F.bold, fontSize: 11, color: primaryAccent }}>
                      +1 ciclo
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={[styles.inputBox, { backgroundColor: subBg, borderColor: borderCol, marginTop: 4 }]}>
                  <MaterialIcons name="autorenew" size={18} color={primaryAccent} />
                  <TextInput
                    value={cyclesInput}
                    onChangeText={(txt) => {
                      setCyclesInput(txt.replace(/[^0-9]/g, ''));
                      setFormError(null);
                    }}
                    keyboardType="number-pad"
                    placeholder={
                      formInverter.currentCycles !== undefined
                        ? `Último: ${formInverter.currentCycles} ciclos`
                        : 'Ej. 142 ciclos'
                    }
                    placeholderTextColor={textSecondary}
                    maxLength={6}
                    style={[
                      styles.textInputInner,
                      { color: textPrimary, fontFamily: F.bold, fontVariant: ['tabular-nums'] },
                    ]}
                  />
                  <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
                    / {(formInverter.ratedCycleLife || 6000).toLocaleString()}
                  </Text>
                </View>
                <Text style={{ fontFamily: F.medium, fontSize: 11, color: textSecondary, marginTop: 3 }}>
                  Banco {formInverter.batteryCount} × {formInverter.unitCapacityAh}Ah Must LP1600 ({(formInverter.ratedCycleLife || 6000).toLocaleString()} ciclos nominales)
                </Text>
              </View>

              {/* MODO DE CARGA / OPERACIÓN */}
              <View style={styles.formBlock}>
                <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                  ESTADO DE CARGA DEL BANCO
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, marginTop: 8 }}
                >
                  {(Object.keys(CHARGE_MODE_META) as BatteryChargeMode[]).map((modeKey) => {
                    const meta = CHARGE_MODE_META[modeKey];
                    const active = chargeMode === modeKey;
                    return (
                      <TouchableOpacity
                        key={modeKey}
                        onPress={() => setChargeMode(modeKey)}
                        style={[
                          styles.modeChipBtn,
                          {
                            backgroundColor: active ? meta.bgColor : subBg,
                            borderColor: active ? meta.color : borderCol,
                          },
                        ]}
                      >
                        <MaterialIcons name={meta.icon as any} size={15} color={active ? meta.color : textSecondary} />
                        <Text
                          style={{
                            fontFamily: F.bold,
                            fontSize: 11.5,
                            color: active ? meta.color : textPrimary,
                          }}
                        >
                          {meta.shortLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* STEP 3: FECHA Y HORA DE REVISIÓN */}
              <View style={styles.formBlock}>
                <View style={styles.fieldLabelRow}>
                  <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                    FECHA Y HORA DE REVISIÓN *
                  </Text>
                  <TouchableOpacity
                    onPress={handleSyncNowTimestamp}
                    style={[styles.nowBtn, { backgroundColor: subBg, borderColor: borderCol }]}
                  >
                    <MaterialIcons name="schedule" size={13} color={primaryAccent} />
                    <Text style={{ fontFamily: F.bold, fontSize: 11, color: primaryAccent }}>
                      Ahora
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.dateTimeRow}>
                  <View style={{ flex: 1.25 }}>
                    <Text style={[styles.subFieldLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                      Fecha (AAAA-MM-DD)
                    </Text>
                    <View style={[styles.inputBox, { backgroundColor: subBg, borderColor: borderCol }]}>
                      <MaterialIcons name="event" size={17} color={textSecondary} />
                      <TextInput
                        value={reportDate}
                        onChangeText={setReportDate}
                        placeholder="2026-12-04"
                        placeholderTextColor={textSecondary}
                        maxLength={10}
                        style={[
                          styles.textInputInner,
                          { color: textPrimary, fontFamily: F.bold, fontVariant: ['tabular-nums'] },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.subFieldLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                      Hora (HH:MM)
                    </Text>
                    <View style={[styles.inputBox, { backgroundColor: subBg, borderColor: borderCol }]}>
                      <MaterialIcons name="access-time" size={17} color={textSecondary} />
                      <TextInput
                        value={reportTime}
                        onChangeText={setReportTime}
                        placeholder="14:30"
                        placeholderTextColor={textSecondary}
                        maxLength={5}
                        style={[
                          styles.textInputInner,
                          { color: textPrimary, fontFamily: F.bold, fontVariant: ['tabular-nums'] },
                        ]}
                      />
                    </View>
                  </View>
                </View>
              </View>

              {/* STEP 4: COMENTARIO / OBSERVACIONES */}
              <View style={styles.formBlock}>
                <Text style={[styles.fieldLabel, { color: textSecondary, fontFamily: F.bold }]}>
                  COMENTARIO / OBSERVACIONES
                </Text>
                <TextInput
                  value={notesInput}
                  onChangeText={setNotesInput}
                  placeholder="Ej. Batería Must LP1600 cargando estable, display sin alarmas..."
                  placeholderTextColor={textSecondary}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  style={[
                    styles.notesInput,
                    {
                      backgroundColor: subBg,
                      borderColor: borderCol,
                      color: textPrimary,
                      fontFamily: F.regular,
                    },
                  ]}
                />
              </View>

              {/* OPCIONAL: TELEMETRÍA ADICIONAL Y MÓDULOS PARALELOS */}
              <TouchableOpacity
                onPress={() => setShowTechExtras((prev) => !prev)}
                style={[styles.accordionToggle, { backgroundColor: subBg, borderColor: borderCol }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons name="tune" size={17} color={primaryAccent} />
                  <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }}>
                    Datos Técnicos Opcionales (Voltaje / Carga / Temp / Módulos)
                  </Text>
                </View>
                <MaterialIcons
                  name={showTechExtras ? 'expand-less' : 'expand-more'}
                  size={20}
                  color={textSecondary}
                />
              </TouchableOpacity>

              {showTechExtras && (
                <View style={[styles.extrasCard, { backgroundColor: subBg, borderColor: borderCol }]}>
                  <View style={styles.extrasGrid}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.subFieldLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                        Voltaje V (nom. {formVoltageHint.nominalV}V)
                      </Text>
                      <TextInput
                        value={voltageInput}
                        onChangeText={setVoltageInput}
                        keyboardType="decimal-pad"
                        placeholder={String(formVoltageHint.nominalV)}
                        placeholderTextColor={textSecondary}
                        style={[
                          styles.extraInput,
                          { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.subFieldLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                        Carga Salida (%)
                      </Text>
                      <TextInput
                        value={loadInput}
                        onChangeText={setLoadInput}
                        keyboardType="decimal-pad"
                        placeholder="0 - 100"
                        placeholderTextColor={textSecondary}
                        style={[
                          styles.extraInput,
                          { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={[styles.extrasGrid, { marginTop: 10 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.subFieldLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                        Potencia (W)
                      </Text>
                      <TextInput
                        value={wattsInput}
                        onChangeText={setWattsInput}
                        keyboardType="decimal-pad"
                        placeholder="Ej. 1250"
                        placeholderTextColor={textSecondary}
                        style={[
                          styles.extraInput,
                          { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.subFieldLabel, { color: textSecondary, fontFamily: F.semibold }]}>
                        Temp. Banco (°C)
                      </Text>
                      <TextInput
                        value={tempInput}
                        onChangeText={setTempInput}
                        keyboardType="decimal-pad"
                        placeholder="Ej. 28"
                        placeholderTextColor={textSecondary}
                        style={[
                          styles.extraInput,
                          { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold },
                        ]}
                      />
                    </View>
                  </View>

                  {formInverter && formInverter.batteryCount > 1 && (
                    <View style={{ marginTop: 12 }}>
                      <TouchableOpacity
                        onPress={() => setEnableModules((prev) => !prev)}
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                      >
                        <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                          Desglose por módulo LP1600 ({formInverter.batteryCount})
                        </Text>
                        <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: primaryAccent }}>
                          {enableModules ? 'Ocultar' : 'Activar'}
                        </Text>
                      </TouchableOpacity>

                      {enableModules && (
                        <View style={{ gap: 8, marginTop: 8 }}>
                          {moduleReadings.map((mod, idx) => (
                            <View key={mod.moduleIndex} style={styles.moduleMiniRow}>
                              <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textPrimary, flex: 1 }}>
                                {mod.moduleLabel}
                              </Text>
                              <TextInput
                                value={String(mod.socPct)}
                                onChangeText={(val) => {
                                  const num = parseFloat(val);
                                  setModuleReadings((prev) =>
                                    prev.map((row, rIdx) =>
                                      rIdx === idx
                                        ? {
                                            ...row,
                                            socPct: Number.isFinite(num)
                                              ? Math.max(0, Math.min(100, num))
                                              : 0,
                                          }
                                        : row
                                    )
                                  );
                                }}
                                keyboardType="decimal-pad"
                                style={[
                                  styles.moduleMiniInput,
                                  { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold },
                                ]}
                              />
                              <Text style={{ fontFamily: F.bold, fontSize: 12, color: textSecondary }}>%</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}

              {/* STEP 5: FIRMA AUTOMÁTICA CON EL USUARIO AUTENTICADO */}
              <View
                style={[
                  styles.signatureCard,
                  {
                    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.10)' : '#ECFDF5',
                    borderColor: isDark ? 'rgba(16, 185, 129, 0.30)' : '#A7F3D0',
                  },
                ]}
              >
                <View style={styles.signatureTopRow}>
                  <View style={[styles.signatureIconBox, { backgroundColor: '#10B981' }]}>
                    <MaterialIcons name="verified-user" size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.signatureLabel, { color: isDark ? '#6EE7B7' : '#065F46', fontFamily: F.extrabold }]}>
                      FIRMA DEL RESPONSABLE (SESIÓN ACTIVA)
                    </Text>
                    <Text style={[styles.signatureName, { color: textPrimary, fontFamily: F.extrabold }]}>
                      {signerDisplayName}
                    </Text>
                    <Text style={[styles.signatureMeta, { color: textSecondary, fontFamily: F.medium }]}>
                      {signerDisplayEmail} · {signerRoleLabel}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.signatureNote, { color: isDark ? '#A7F3D0' : '#047857', fontFamily: F.medium }]}>
                  Al guardar, este reporte queda firmado electrónicamente con tu usuario autenticado y se sincroniza en tiempo real con el Panel Web.
                </Text>
              </View>

              {formError && (
                <View style={styles.errorBox}>
                  <MaterialIcons name="error-outline" size={17} color="#EF4444" />
                  <Text style={{ fontFamily: F.semibold, fontSize: 12, color: '#EF4444', flex: 1 }}>
                    {formError}
                  </Text>
                </View>
              )}
            </ScrollView>

            {/* Modal Sticky Submit Footer */}
            <View style={[styles.modalFooter, { borderTopColor: borderCol, backgroundColor: cardBg }]}>
              <TouchableOpacity
                onPress={onClose}
                disabled={isSubmitting}
                style={[styles.cancelFooterBtn, { borderColor: borderCol }]}
              >
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: textSecondary }}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSubmitReport}
                disabled={isSubmitting || isUploadingPhoto}
                activeOpacity={0.88}
                style={[
                  styles.submitFooterBtn,
                  {
                    backgroundColor: primaryAccent,
                    opacity: isSubmitting || isUploadingPhoto ? 0.65 : 1,
                  },
                ]}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={isDark ? '#001136' : '#FFFFFF'} />
                ) : (
                  <MaterialIcons
                    name="verified"
                    size={18}
                    color={isDark ? '#001136' : '#FFFFFF'}
                  />
                )}
                <Text
                  style={{
                    fontFamily: F.extrabold,
                    fontSize: 13.5,
                    color: isDark ? '#001136' : '#FFFFFF',
                  }}
                >
                  {isSubmitting ? 'Guardando...' : 'Firmar y Guardar Reporte'}
                </Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  brandBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pageTitle: {
    fontSize: 18,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  invSelectorRow: {
    gap: 8,
    paddingVertical: 2,
  },
  invPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  dotSmall: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: '#001136',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  invName: {
    fontSize: 16.5,
  },
  invModel: {
    fontSize: 12,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 10,
    letterSpacing: 0.3,
  },
  specChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  specChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  specChipText: {
    fontSize: 11.5,
  },
  socPanel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  socValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  socLabel: {
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  socBigNumber: {
    fontSize: 34,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
  },
  voltageInline: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  healthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  healthPillText: {
    fontSize: 11,
  },
  progressTrack: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
  },
  lastSyncCaption: {
    fontSize: 11,
  },
  primaryCaptureCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  primaryCaptureCtaText: {
    fontSize: 14,
  },
  historySectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  historyTitle: {
    fontSize: 15,
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  emptyFeedBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  feedList: {
    gap: 10,
  },
  reportCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  reportCardRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  thumbWrapper: {
    width: 82,
    height: 82,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  thumbZoomOverlay: {
    position: 'absolute',
    right: 5,
    bottom: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbPlaceholder: {
    width: 82,
    height: 82,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reportBody: {
    flex: 1,
    gap: 6,
  },
  reportTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  socBadgeSmall: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
  },
  socBadgeSmallText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  modeBadgeSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  reportMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  reportMetaText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  reportVoltageText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  reportNotes: {
    fontSize: 12,
    lineHeight: 17,
  },
  signedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 6,
    borderTopWidth: 1,
    marginTop: 2,
  },
  signedFooterText: {
    fontSize: 11,
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '94%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  modalHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 15.5,
  },
  modalSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBody: {
    flexShrink: 1,
  },
  modalBodyContent: {
    padding: 18,
    gap: 16,
    paddingBottom: 24,
  },
  formBlock: {
    gap: 4,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 11,
    letterSpacing: 0.4,
  },
  subFieldLabel: {
    fontSize: 11.5,
    marginBottom: 5,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  cameraCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    padding: 12,
    gap: 12,
    marginTop: 4,
  },
  cameraLoadingBox: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraEmptyBox: {
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  cameraIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  cameraEmptyTitle: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  cameraEmptySub: {
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 4,
  },
  photoPreviewWrap: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
  },
  photoPreviewImg: {
    width: '100%',
    height: '100%',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  storedPathOverlay: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  storedPathOverlayText: {
    fontFamily: F.semibold,
    fontSize: 10.5,
    color: '#6EE7B7',
    flex: 1,
  },
  photoActionBtns: {
    flexDirection: 'row',
    gap: 10,
  },
  photoSourceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 11,
  },
  healthMiniBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  socStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 8,
    marginTop: 4,
  },
  stepBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  socInputCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    flex: 1,
  },
  socBigInput: {
    fontSize: 32,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minWidth: 74,
    paddingVertical: 4,
  },
  socPercentSign: {
    fontSize: 22,
  },
  presetChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  modeChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  nowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  textInputInner: {
    flex: 1,
    fontSize: 13.5,
    padding: 0,
  },
  notesInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    minHeight: 78,
    marginTop: 4,
  },
  accordionToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  extrasCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  extrasGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  extraInput: {
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  moduleMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  moduleMiniInput: {
    width: 68,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    textAlign: 'center',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  signatureCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  signatureTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  signatureIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signatureLabel: {
    fontSize: 10,
    letterSpacing: 0.4,
  },
  signatureName: {
    fontSize: 14.5,
    marginTop: 1,
  },
  signatureMeta: {
    fontSize: 11.5,
  },
  signatureNote: {
    fontSize: 11,
    lineHeight: 16,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 10,
    padding: 10,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
  },
  cancelFooterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitFooterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  zoomBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  zoomCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  zoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
  },
  zoomImage: {
    width: '100%',
    height: 320,
    backgroundColor: '#000',
  },
});
