import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import {
  BatteryChargeMode,
  BatteryModuleReading,
  BatteryPercentageReport,
  InverterSystem,
  InverterSystemVoltage,
} from '../../../domain/entities/InverterBattery';
import { Company, Department } from '../../../domain/entities/Generator';
import {
  CHARGE_MODE_META,
  INVERTER_STATUS_META,
  MUST_INVERTER_PRESETS,
  MUST_LP1600_PRESETS,
  getBatteryHealthTone,
  getExpectedVoltageRange,
  getLocalDateKey,
} from '../../../constants/inverterBattery';
import { ImageUploader } from './ImageUploader';
import { resolveMediaUri } from '../../../services/localMediaService';
import { printStandaloneHtml, resolveAssetAsDataUri } from '../../utils/webPrint';
import { generateInverterBatteryReportHTML } from './inverterPrintTemplate';
import { getResponsiveColumns, getWebGridStyle, tableColStyle } from '../../utils/webLayout';
import { SafeMediaImage } from './SafeMediaImage';
import { ResponsiveTableScroll } from './ResponsiveTableScroll';

const EDV_LOGO_ASSET = require('../../../../assets/images/EMPRESASDELVALLE-AZUL.png');
const INVERTER_PRINT_IFRAME_ID = 'edv-inverter-battery-print-iframe';

interface InverterBatterySectionProps {
  inverters: InverterSystem[];
  batteryReports: BatteryPercentageReport[];
  companies: Company[];
  departments: Department[];
  currentUser?: any;
  onSaveInverter: (inverter: InverterSystem) => Promise<void>;
  onUpdateInverter: (id: string, updates: Partial<InverterSystem>) => Promise<void>;
  onDeleteInverter: (id: string) => Promise<{ success: boolean; error?: string }>;
  onAddBatteryReport: (
    report: Omit<BatteryPercentageReport, 'id' | 'createdAt'>
  ) => Promise<BatteryPercentageReport>;
  onUpdateBatteryReport: (id: string, updates: Partial<BatteryPercentageReport>) => Promise<void>;
  onDeleteBatteryReport: (id: string) => Promise<void>;
  isDark: boolean;
  colors: {
    primary: string;
    onSurface: string;
    onSurfaceVariant: string;
    surface: string;
  };
  onNotify?: (title: string, message: string) => void;
}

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

const buildInitialModuleRows = (
  count: number,
  fallbackSoc = 100,
  existing?: BatteryModuleReading[]
): BatteryModuleReading[] => {
  const safeCount = Math.max(1, Math.min(20, count || 1));
  return Array.from({ length: safeCount }, (_, idx) => {
    const match = existing?.find((m) => m.moduleIndex === idx + 1);
    return {
      moduleIndex: idx + 1,
      moduleLabel: match?.moduleLabel || `Módulo LP1600 #${idx + 1}`,
      socPct: match?.socPct ?? fallbackSoc,
      voltageV: match?.voltageV,
      temperatureC: match?.temperatureC,
      status: match?.status || 'normal',
    };
  });
};

export const InverterBatterySection: React.FC<InverterBatterySectionProps> = ({
  inverters,
  batteryReports,
  companies,
  departments,
  currentUser,
  onSaveInverter,
  onDeleteInverter,
  onAddBatteryReport,
  onUpdateBatteryReport,
  onDeleteBatteryReport,
  isDark,
  colors,
  onNotify,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1180;

  const logoDataUriRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      resolveAssetAsDataUri(EDV_LOGO_ASSET, ['edv-inverter-logo-prefetch']).then((uri) => {
        if (!cancelled && uri) logoDataUriRef.current = uri;
      });
    }, 50);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (typeof document !== 'undefined') {
        const old = document.getElementById(INVERTER_PRINT_IFRAME_ID);
        if (old) old.remove();
      }
    };
  }, []);

  // Navigation & Filters
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'reports' | 'trends'>('overview');
  const [filterCompany, setFilterCompany] = useState<string>('all');
  const [filterCompliance, setFilterCompliance] = useState<'all' | 'today_ok' | 'pending_today' | 'low_alert'>('all');
  const [filterReportInverterId, setFilterReportInverterId] = useState<string>('all');
  const [filterReportMode, setFilterReportMode] = useState<'all' | BatteryChargeMode>('all');
  const [filterReportRange, setFilterReportRange] = useState<'all' | 'today' | '7d'>('all');
  const [trendInverterId, setTrendInverterId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals State
  const [showReportModal, setShowReportModal] = useState(false);
  const [editingReport, setEditingReport] = useState<BatteryPercentageReport | null>(null);
  const [showInverterModal, setShowInverterModal] = useState(false);
  const [editingInverter, setEditingInverter] = useState<InverterSystem | null>(null);
  const [previewEvidenceReport, setPreviewEvidenceReport] = useState<BatteryPercentageReport | null>(null);
  const [inverterToDelete, setInverterToDelete] = useState<InverterSystem | null>(null);
  const [reportToDelete, setReportToDelete] = useState<BatteryPercentageReport | null>(null);

  // Report Form State (Subir lectura diaria del % de batería + captura)
  const [repInverterId, setRepInverterId] = useState<string>('');
  const [repDate, setRepDate] = useState<string>(getLocalDateKey());
  const [repTime, setRepTime] = useState<string>(formatTimeHHMM());
  const [repSocPct, setRepSocPct] = useState<string>('100');
  const [repCyclesCount, setRepCyclesCount] = useState<string>('');
  const [repVoltageV, setRepVoltageV] = useState<string>('52.8');
  const [repChargeMode, setRepChargeMode] = useState<BatteryChargeMode>('float_standby');
  const [repLoadPct, setRepLoadPct] = useState<string>('');
  const [repPowerWatts, setRepPowerWatts] = useState<string>('');
  const [repTempC, setRepTempC] = useState<string>('');
  const [repEnableModules, setRepEnableModules] = useState<boolean>(false);
  const [repModuleReadings, setRepModuleReadings] = useState<BatteryModuleReading[]>([]);
  const [repEvidenceImg, setRepEvidenceImg] = useState<string>('');
  const [repNotes, setRepNotes] = useState<string>('');

  // Inverter System Form State (Must + Banco LP1600 LiFePO4)
  const [invName, setInvName] = useState<string>('');
  const [invBrand, setInvBrand] = useState<string>('MUST');
  const [invModel, setInvModel] = useState<string>(MUST_INVERTER_PRESETS[0].model);
  const [invCapacityKw, setInvCapacityKw] = useState<string>(String(MUST_INVERTER_PRESETS[0].capacityKw));
  const [invSerial, setInvSerial] = useState<string>('');
  const [invBatPresetId, setInvBatPresetId] = useState<string>(MUST_LP1600_PRESETS[0].id);
  const [invBatModel, setInvBatModel] = useState<string>(MUST_LP1600_PRESETS[0].model);
  const [invSysVoltage, setInvSysVoltage] = useState<InverterSystemVoltage>(48);
  const [invNominalVoltage, setInvNominalVoltage] = useState<string>('51.2');
  const [invBatCount, setInvBatCount] = useState<string>('1');
  const [invUnitAh, setInvUnitAh] = useState<string>('200');
  const [invRatedCycles, setInvRatedCycles] = useState<string>('6000');
  const [invLowThreshold, setInvLowThreshold] = useState<string>('25');
  const [invCritThreshold, setInvCritThreshold] = useState<string>('15');
  const [invCompanyId, setInvCompanyId] = useState<string>(companies[0]?.id || '');
  const [invDeptId, setInvDeptId] = useState<string>(departments[0]?.id || '');
  const [invLocation, setInvLocation] = useState<string>('');
  const [invCustomImg, setInvCustomImg] = useState<string>('');
  const [invNotes, setInvNotes] = useState<string>('');

  // Theme tokens matching AdminDashboard & VehiclesSection
  const cardBg = isDark ? '#111114' : '#FFFFFF';
  const subSurfaceBg = isDark ? '#18181D' : '#F4F6FA';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.09)';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const accentPrimary = colors.primary;

  const todayKey = getLocalDateKey();

  // Latest report map per inverter
  const latestReportByInverter = useMemo(() => {
    const map = new Map<string, BatteryPercentageReport>();
    for (const r of batteryReports) {
      const existing = map.get(r.inverterId);
      if (!existing || new Date(r.reportedAt).getTime() > new Date(existing.reportedAt).getTime()) {
        map.set(r.inverterId, r);
      }
    }
    return map;
  }, [batteryReports]);

  // Set of inverterIds with at least one report dated today
  const reportedTodayInverterIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of batteryReports) {
      if (r.reportDate === todayKey) {
        set.add(r.inverterId);
      }
    }
    return set;
  }, [batteryReports, todayKey]);

  // Overall KPI metrics
  const stats = useMemo(() => {
    const totalInverters = inverters.length;
    const totalModules = inverters.reduce((acc, inv) => acc + (inv.batteryCount || 1), 0);
    const totalKwh = inverters.reduce((acc, inv) => acc + (inv.totalCapacityKwh || 0), 0);
    const avgSocPct =
      totalInverters > 0
        ? inverters.reduce((acc, inv) => acc + (inv.currentSocPct ?? 0), 0) / totalInverters
        : 0;
    const reportsTodayCount = batteryReports.filter((r) => r.reportDate === todayKey).length;
    const sitesReportedToday = inverters.filter((inv) => reportedTodayInverterIds.has(inv.id)).length;
    const lowOrAlertCount = inverters.filter((inv) => {
      const latest = latestReportByInverter.get(inv.id);
      const isFault = inv.status === 'offline' || latest?.chargeMode === 'fault';
      const isLow = inv.currentSocPct <= (inv.lowBatteryThresholdPct || 25);
      return isFault || isLow;
    }).length;
    const withPhotoCount = batteryReports.filter((r) => Boolean(r.evidenceImageUrl)).length;

    return {
      totalInverters,
      totalModules,
      totalKwh,
      avgSocPct,
      reportsTodayCount,
      sitesReportedToday,
      lowOrAlertCount,
      withPhotoCount,
    };
  }, [inverters, batteryReports, todayKey, reportedTodayInverterIds, latestReportByInverter]);

  // Filtered inverters for Overview
  const filteredInverters = useMemo(() => {
    return inverters.filter((inv) => {
      if (filterCompany !== 'all' && inv.companyId !== filterCompany) return false;
      const hasToday = reportedTodayInverterIds.has(inv.id);
      const isLow =
        inv.currentSocPct <= (inv.lowBatteryThresholdPct || 25) || inv.status === 'offline';
      if (filterCompliance === 'today_ok' && !hasToday) return false;
      if (filterCompliance === 'pending_today' && hasToday) return false;
      if (filterCompliance === 'low_alert' && !isLow) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          (inv.name || '').toLowerCase().includes(q) ||
          (inv.inverterModel || '').toLowerCase().includes(q) ||
          (inv.batteryModel || '').toLowerCase().includes(q) ||
          (inv.serialNumber || '').toLowerCase().includes(q) ||
          (inv.companyName || '').toLowerCase().includes(q) ||
          (inv.location || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [inverters, filterCompany, filterCompliance, searchQuery, reportedTodayInverterIds]);

  // Filtered reports for Audit Table
  const filteredReports = useMemo(() => {
    const endOfTodayMs = new Date(`${todayKey}T23:59:59`).getTime();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    return batteryReports.filter((rep) => {
      if (filterCompany !== 'all' && rep.companyId !== filterCompany) return false;
      if (filterReportInverterId !== 'all' && rep.inverterId !== filterReportInverterId) return false;
      if (filterReportMode !== 'all' && rep.chargeMode !== filterReportMode) return false;
      if (filterReportRange === 'today' && rep.reportDate !== todayKey) return false;
      if (filterReportRange === '7d') {
        const t = new Date(rep.reportedAt).getTime();
        if (isNaN(t) || endOfTodayMs - t > sevenDaysMs) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          (rep.inverterName || '').toLowerCase().includes(q) ||
          (rep.companyName || '').toLowerCase().includes(q) ||
          (rep.reportedByName || '').toLowerCase().includes(q) ||
          (rep.notes || '').toLowerCase().includes(q) ||
          (rep.reportDate || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    batteryReports,
    filterCompany,
    filterReportInverterId,
    filterReportMode,
    filterReportRange,
    searchQuery,
    todayKey,
  ]);

  // Trend series for last 14 reported days
  const trendData = useMemo(() => {
    const scoped = batteryReports.filter((r) => {
      if (filterCompany !== 'all' && r.companyId !== filterCompany) return false;
      if (trendInverterId !== 'all' && r.inverterId !== trendInverterId) return false;
      return true;
    });

    const grouped = new Map<
      string,
      { dateKey: string; values: number[]; min: number; max: number; count: number; withPhoto: number }
    >();

    for (const r of scoped) {
      const k = r.reportDate || r.reportedAt.slice(0, 10);
      const cur = grouped.get(k);
      if (!cur) {
        grouped.set(k, {
          dateKey: k,
          values: [r.socPct],
          min: r.socPct,
          max: r.socPct,
          count: 1,
          withPhoto: r.evidenceImageUrl ? 1 : 0,
        });
      } else {
        cur.values.push(r.socPct);
        cur.min = Math.min(cur.min, r.socPct);
        cur.max = Math.max(cur.max, r.socPct);
        cur.count += 1;
        if (r.evidenceImageUrl) cur.withPhoto += 1;
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-14)
      .map((item) => ({
        ...item,
        avg: item.values.reduce((acc, v) => acc + v, 0) / item.values.length,
      }));
  }, [batteryReports, filterCompany, trendInverterId]);

  // =========================================================================
  // HANDLERS: INVERTER SYSTEM MODAL
  // =========================================================================
  const handleSelectBatteryPreset = (presetId: string) => {
    setInvBatPresetId(presetId);
    const p = MUST_LP1600_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setInvBatModel(p.model);
    setInvSysVoltage(p.systemVoltage);
    setInvNominalVoltage(String(p.nominalVoltageV));
    setInvUnitAh(String(p.unitCapacityAh));
  };

  const handleOpenInverterModal = (existing?: InverterSystem) => {
    if (existing) {
      setEditingInverter(existing);
      setInvName(existing.name);
      setInvBrand(existing.brand || 'MUST');
      setInvModel(existing.inverterModel);
      setInvCapacityKw(String(existing.inverterCapacityKw || 5.5));
      setInvSerial(existing.serialNumber || '');
      const matchedPreset = MUST_LP1600_PRESETS.find((p) => p.model === existing.batteryModel);
      setInvBatPresetId(matchedPreset?.id || 'custom');
      setInvBatModel(existing.batteryModel);
      setInvSysVoltage(existing.systemVoltage);
      setInvNominalVoltage(String(existing.nominalVoltageV));
      setInvBatCount(String(existing.batteryCount || 1));
      setInvUnitAh(String(existing.unitCapacityAh || 200));
      setInvRatedCycles(String(existing.ratedCycleLife || 6000));
      setInvLowThreshold(String(existing.lowBatteryThresholdPct ?? 25));
      setInvCritThreshold(String(existing.criticalBatteryThresholdPct ?? 15));
      setInvCompanyId(existing.companyId || companies[0]?.id || '');
      setInvDeptId(existing.departmentId || departments[0]?.id || '');
      setInvLocation(existing.location || '');
      setInvCustomImg(existing.customImageUri || '');
      setInvNotes(existing.notes || '');
    } else {
      setEditingInverter(null);
      const defInv = MUST_INVERTER_PRESETS[0];
      const defBat = MUST_LP1600_PRESETS[0];
      setInvName('');
      setInvBrand('MUST');
      setInvModel(defInv.model);
      setInvCapacityKw(String(defInv.capacityKw));
      setInvSerial('');
      setInvBatPresetId(defBat.id);
      setInvBatModel(defBat.model);
      setInvSysVoltage(defBat.systemVoltage);
      setInvNominalVoltage(String(defBat.nominalVoltageV));
      setInvBatCount('1');
      setInvUnitAh(String(defBat.unitCapacityAh));
      setInvRatedCycles('6000');
      setInvLowThreshold('25');
      setInvCritThreshold('15');
      setInvCompanyId(companies[0]?.id || '');
      setInvDeptId(departments[0]?.id || '');
      setInvLocation('');
      setInvCustomImg('');
      setInvNotes('');
    }
    setShowInverterModal(true);
  };

  const computedBankCapacityKwh = useMemo(() => {
    const v = parseFloat(invNominalVoltage) || (invSysVoltage === 24 ? 25.6 : 51.2);
    const ah = parseFloat(invUnitAh) || 200;
    const cnt = Math.max(1, parseInt(invBatCount, 10) || 1);
    return Number(((v * ah * cnt) / 1000).toFixed(2));
  }, [invNominalVoltage, invSysVoltage, invUnitAh, invBatCount]);

  const handleSaveInverterSubmit = async () => {
    if (!invName.trim()) {
      onNotify?.('Nombre Requerido', 'Ingresa un nombre identificativo para el inversor Must.');
      return;
    }

    const matchComp = companies.find((c) => c.id === invCompanyId);
    const matchDept = departments.find((d) => d.id === invDeptId);
    const batCount = Math.max(1, parseInt(invBatCount, 10) || 1);
    const unitAh = Math.max(10, parseFloat(invUnitAh) || 200);
    const ratedCycleLife = Math.max(500, parseInt(invRatedCycles, 10) || 6000);
    const nomV = parseFloat(invNominalVoltage) || (invSysVoltage === 24 ? 25.6 : 51.2);
    const lowPct = Math.max(5, Math.min(80, parseFloat(invLowThreshold) || 25));
    const critPct = Math.max(1, Math.min(lowPct, parseFloat(invCritThreshold) || 15));

    const payload: InverterSystem = {
      id: editingInverter?.id || `inv-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: invName.trim(),
      brand: invBrand.trim() || 'MUST',
      inverterModel: invModel.trim() || MUST_INVERTER_PRESETS[0].model,
      inverterCapacityKw: parseFloat(invCapacityKw) || 5.5,
      serialNumber: invSerial.trim() || undefined,
      batteryBrand: 'MUST',
      batteryModel: invBatModel.trim() || MUST_LP1600_PRESETS[0].model,
      systemVoltage: invSysVoltage,
      nominalVoltageV: nomV,
      batteryCount: batCount,
      unitCapacityAh: unitAh,
      totalCapacityKwh: Number(((nomV * unitAh * batCount) / 1000).toFixed(2)),
      lowBatteryThresholdPct: lowPct,
      criticalBatteryThresholdPct: critPct,
      ratedCycleLife,
      status: editingInverter?.status || 'online',
      currentSocPct: editingInverter?.currentSocPct ?? 100,
      currentVoltageV: editingInverter?.currentVoltageV,
      currentCycles: editingInverter?.currentCycles,
      lastReportAt: editingInverter?.lastReportAt,
      companyId: matchComp?.id,
      companyName: matchComp?.name,
      departmentId: matchDept?.id,
      departmentName: matchDept?.name,
      location: invLocation.trim() || 'Sala Técnica / UPS',
      customImageUri: invCustomImg.trim() || undefined,
      notes: invNotes.trim() || undefined,
      createdAt: editingInverter?.createdAt || new Date().toISOString(),
    };

    await onSaveInverter(payload);
    setShowInverterModal(false);
    onNotify?.(
      editingInverter ? 'Inversor Actualizado' : 'Inversor Must Registrado',
      `Se guardó "${payload.name}" con banco de ${batCount}x LP1600 (${payload.totalCapacityKwh.toFixed(2)} kWh).`
    );
  };

  // =========================================================================
  // HANDLERS: BATTERY PERCENTAGE REPORT MODAL
  // =========================================================================
  const handleOpenReportModal = (targetInverter?: InverterSystem, existingReport?: BatteryPercentageReport) => {
    if (!existingReport && inverters.length === 0) {
      onNotify?.(
        'Registra un Inversor Primero',
        'Crea primero el equipo Inversor Must + Banco LP1600 para poder subir reportes diarios de porcentaje.'
      );
      handleOpenInverterModal();
      return;
    }

    if (existingReport) {
      const inv = inverters.find((i) => i.id === existingReport.inverterId) || inverters[0];
      const dt = new Date(existingReport.reportedAt);
      setEditingReport(existingReport);
      setRepInverterId(existingReport.inverterId);
      setRepDate(existingReport.reportDate || getLocalDateKey(dt));
      setRepTime(isNaN(dt.getTime()) ? formatTimeHHMM() : formatTimeHHMM(dt));
      setRepSocPct(String(existingReport.socPct));
      setRepCyclesCount(existingReport.cyclesCount !== undefined ? String(existingReport.cyclesCount) : '');
      setRepVoltageV(existingReport.voltageV !== undefined ? String(existingReport.voltageV) : '');
      setRepChargeMode(existingReport.chargeMode);
      setRepLoadPct(existingReport.loadPct !== undefined ? String(existingReport.loadPct) : '');
      setRepPowerWatts(existingReport.powerWatts !== undefined ? String(existingReport.powerWatts) : '');
      setRepTempC(existingReport.temperatureC !== undefined ? String(existingReport.temperatureC) : '');
      const hasMods = Boolean(existingReport.moduleReadings && existingReport.moduleReadings.length > 0);
      setRepEnableModules(hasMods);
      setRepModuleReadings(
        buildInitialModuleRows(
          inv?.batteryCount || existingReport.moduleReadings?.length || 1,
          existingReport.socPct,
          existingReport.moduleReadings
        )
      );
      setRepEvidenceImg(existingReport.evidenceImageUrl || '');
      setRepNotes(existingReport.notes || '');
    } else {
      const inv = targetInverter || inverters[0];
      const now = new Date();
      const suggestedVoltage =
        inv?.currentVoltageV !== undefined
          ? String(inv.currentVoltageV)
          : String(inv?.nominalVoltageV || 51.2);
      const startSoc = inv?.currentSocPct ?? 100;

      setEditingReport(null);
      setRepInverterId(inv?.id || '');
      setRepDate(getLocalDateKey(now));
      setRepTime(formatTimeHHMM(now));
      setRepSocPct(String(startSoc));
      setRepCyclesCount(inv?.currentCycles !== undefined ? String(inv.currentCycles) : '');
      setRepVoltageV(suggestedVoltage);
      setRepChargeMode('float_standby');
      setRepLoadPct('');
      setRepPowerWatts('');
      setRepTempC('');
      setRepEnableModules(false);
      setRepModuleReadings(buildInitialModuleRows(inv?.batteryCount || 1, startSoc));
      setRepEvidenceImg('');
      setRepNotes('');
    }

    setShowReportModal(true);
  };

  const selectedReportInverter = useMemo(
    () => inverters.find((i) => i.id === repInverterId) || inverters[0] || null,
    [inverters, repInverterId]
  );

  const handleChangeReportInverter = (nextId: string) => {
    setRepInverterId(nextId);
    const inv = inverters.find((i) => i.id === nextId);
    if (!inv) return;
    if (!editingReport) {
      setRepVoltageV(String(inv.currentVoltageV ?? inv.nominalVoltageV));
      setRepCyclesCount(inv.currentCycles !== undefined ? String(inv.currentCycles) : '');
    }
    const baseSoc = parseFloat(repSocPct);
    const safeSoc = isNaN(baseSoc) ? inv.currentSocPct : baseSoc;
    setRepModuleReadings(buildInitialModuleRows(inv.batteryCount || 1, safeSoc));
  };

  const handleToggleModulesBreakdown = (enabled: boolean) => {
    setRepEnableModules(enabled);
    if (enabled && selectedReportInverter) {
      const baseSoc = parseFloat(repSocPct);
      const safeSoc = isNaN(baseSoc) ? 100 : Math.max(0, Math.min(100, baseSoc));
      setRepModuleReadings((prev) =>
        buildInitialModuleRows(
          selectedReportInverter.batteryCount || 1,
          safeSoc,
          prev.length === (selectedReportInverter.batteryCount || 1) ? prev : undefined
        )
      );
    }
  };

  const handleUpdateModuleSoc = (moduleIndex: number, value: string) => {
    const clean = value.replace(/[^0-9.]/g, '');
    const parsed = clean === '' ? 0 : Math.max(0, Math.min(100, parseFloat(clean)));
    setRepModuleReadings((prev) =>
      prev.map((m) => (m.moduleIndex === moduleIndex ? { ...m, socPct: isNaN(parsed) ? 0 : parsed } : m))
    );
  };

  const handleUpdateModuleVoltage = (moduleIndex: number, value: string) => {
    const clean = value.replace(/[^0-9.]/g, '');
    const parsed = clean === '' ? undefined : parseFloat(clean);
    setRepModuleReadings((prev) =>
      prev.map((m) =>
        m.moduleIndex === moduleIndex
          ? { ...m, voltageV: parsed !== undefined && !isNaN(parsed) ? parsed : undefined }
          : m
      )
    );
  };

  const handleApplyModulesAverage = () => {
    if (repModuleReadings.length === 0) return;
    const avg =
      repModuleReadings.reduce((acc, m) => acc + (Number(m.socPct) || 0), 0) /
      repModuleReadings.length;
    setRepSocPct(String(Math.round(avg * 10) / 10));
  };

  const voltageCheck = useMemo(() => {
    if (!selectedReportInverter || !repVoltageV.trim()) return null;
    const v = parseFloat(repVoltageV);
    if (isNaN(v)) return null;
    const range = getExpectedVoltageRange(selectedReportInverter.systemVoltage);
    if (v < range.minV || v > range.maxV) {
      return `El voltaje ${v.toFixed(1)}V está fuera del rango esperado LP1600 ${selectedReportInverter.systemVoltage}V (${range.minV}V–${range.maxV}V). Verifica si es correcto antes de guardar.`;
    }
    return null;
  }, [selectedReportInverter, repVoltageV]);

  const handleSaveReportSubmit = async () => {
    const targetInv = selectedReportInverter;
    if (!targetInv) {
      onNotify?.('Inversor Requerido', 'Selecciona un inversor Must para asociar el reporte.');
      return;
    }

    const parsedSoc = parseFloat(repSocPct);
    if (isNaN(parsedSoc) || parsedSoc < 0 || parsedSoc > 100) {
      onNotify?.('Porcentaje Inválido', 'Ingresa un porcentaje de batería (SoC) válido entre 0% y 100%.');
      return;
    }

    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(repDate.trim())
      ? repDate.trim()
      : getLocalDateKey();
    const cleanTime = /^\d{2}:\d{2}$/.test(repTime.trim()) ? repTime.trim() : formatTimeHHMM();
    const localDt = new Date(`${cleanDate}T${cleanTime}:00`);
    const reportedAtIso = isNaN(localDt.getTime())
      ? new Date().toISOString()
      : localDt.toISOString();

    const parsedVoltage = repVoltageV.trim() ? parseFloat(repVoltageV) : undefined;
    const parsedCycles = repCyclesCount.trim() ? parseInt(repCyclesCount, 10) : undefined;
    const parsedLoad = repLoadPct.trim() ? parseFloat(repLoadPct) : undefined;
    const parsedWatts = repPowerWatts.trim() ? parseFloat(repPowerWatts) : undefined;
    const parsedTemp = repTempC.trim() ? parseFloat(repTempC) : undefined;

    const finalModules = repEnableModules
      ? repModuleReadings.map((m) => ({
          ...m,
          status: (m.socPct <= targetInv.criticalBatteryThresholdPct
            ? 'alarm'
            : m.socPct <= targetInv.lowBatteryThresholdPct
            ? 'warning'
            : 'normal') as 'normal' | 'warning' | 'alarm',
        }))
      : undefined;

    if (editingReport) {
      await onUpdateBatteryReport(editingReport.id, {
        inverterId: targetInv.id,
        inverterName: targetInv.name,
        companyId: targetInv.companyId,
        companyName: targetInv.companyName,
        departmentId: targetInv.departmentId,
        departmentName: targetInv.departmentName,
        reportDate: cleanDate,
        reportedAt: reportedAtIso,
        socPct: Math.round(parsedSoc * 10) / 10,
        cyclesCount: parsedCycles !== undefined && !isNaN(parsedCycles) ? parsedCycles : undefined,
        voltageV: parsedVoltage !== undefined && !isNaN(parsedVoltage) ? parsedVoltage : undefined,
        chargeMode: repChargeMode,
        loadPct: parsedLoad !== undefined && !isNaN(parsedLoad) ? parsedLoad : undefined,
        powerWatts: parsedWatts !== undefined && !isNaN(parsedWatts) ? parsedWatts : undefined,
        temperatureC: parsedTemp !== undefined && !isNaN(parsedTemp) ? parsedTemp : undefined,
        moduleReadings: finalModules,
        evidenceImageUrl: repEvidenceImg.trim() || undefined,
        notes: repNotes.trim() || undefined,
      });
      onNotify?.(
        'Reporte Actualizado',
        `Se actualizó la lectura de ${targetInv.name} a ${parsedSoc.toFixed(0)}% SoC.`
      );
    } else {
      await onAddBatteryReport({
        inverterId: targetInv.id,
        inverterName: targetInv.name,
        companyId: targetInv.companyId,
        companyName: targetInv.companyName,
        departmentId: targetInv.departmentId,
        departmentName: targetInv.departmentName,
        reportDate: cleanDate,
        reportedAt: reportedAtIso,
        socPct: Math.round(parsedSoc * 10) / 10,
        cyclesCount: parsedCycles !== undefined && !isNaN(parsedCycles) ? parsedCycles : undefined,
        voltageV: parsedVoltage !== undefined && !isNaN(parsedVoltage) ? parsedVoltage : undefined,
        chargeMode: repChargeMode,
        loadPct: parsedLoad !== undefined && !isNaN(parsedLoad) ? parsedLoad : undefined,
        powerWatts: parsedWatts !== undefined && !isNaN(parsedWatts) ? parsedWatts : undefined,
        temperatureC: parsedTemp !== undefined && !isNaN(parsedTemp) ? parsedTemp : undefined,
        moduleReadings: finalModules,
        evidenceImageUrl: repEvidenceImg.trim() || undefined,
        reportedByUserId: currentUser?.id,
        reportedByName: currentUser?.fullName || 'Super Administrador',
        reportedByEmail: currentUser?.email || 'admin@empresasdelvalle.com',
        notes: repNotes.trim() || undefined,
      });
      onNotify?.(
        'Reporte Subido al Panel',
        `Lectura de ${parsedSoc.toFixed(0)}% registrada para ${targetInv.name} (${cleanDate}).`
      );
    }

    setShowReportModal(false);
  };

  // =========================================================================
  // EXPORT CSV & PRINT BITÁCORA
  // =========================================================================
  const handleExportCsv = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof Blob === 'undefined') {
      onNotify?.('Exportar CSV', 'La descarga CSV directa está disponible desde el Panel Web.');
      return;
    }

    const headers = [
      'Fecha',
      'Hora',
      'Inversor',
      'Modelo Must',
      'Empresa',
      'Ubicacion',
      'Porcentaje SoC (%)',
      'Ciclos BMS',
      'Voltaje DC (V)',
      'Modo Operativo',
      'Carga Inversor (%)',
      'Potencia (W)',
      'Temperatura BMS (C)',
      'Desglose Modulos LP1600',
      'Captura Adjunta',
      'Reportado Por',
      'Observaciones',
    ];

    const escCsv = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = filteredReports.map((rep) => {
      const inv = inverters.find((i) => i.id === rep.inverterId);
      const dt = new Date(rep.reportedAt);
      const timeStr = isNaN(dt.getTime()) ? '--:--' : formatTimeHHMM(dt);
      const modSummary =
        rep.moduleReadings && rep.moduleReadings.length > 0
          ? rep.moduleReadings.map((m) => `M${m.moduleIndex}:${m.socPct}%`).join(' | ')
          : 'Global';
      return [
        rep.reportDate,
        timeStr,
        inv?.name || rep.inverterName || 'Inversor Must',
        inv?.inverterModel || '',
        rep.companyName || inv?.companyName || '',
        inv?.location || '',
        rep.socPct,
        rep.cyclesCount ?? '',
        rep.voltageV ?? '',
        CHARGE_MODE_META[rep.chargeMode]?.label || rep.chargeMode,
        rep.loadPct ?? '',
        rep.powerWatts ?? '',
        rep.temperatureC ?? '',
        modSummary,
        rep.evidenceImageUrl ? 'SI' : 'NO',
        rep.reportedByName || rep.reportedByEmail || '',
        rep.notes || '',
      ]
        .map(escCsv)
        .join(',');
    });

    const csv = `\uFEFF${headers.map(escCsv).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `edv-baterias-must-lp1600-${todayKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.('CSV Exportado', `Se descargaron ${filteredReports.length} reportes de baterías Must LP1600.`);
  };

  const handlePrint = async () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const resolvedLogo =
      logoDataUriRef.current ||
      (await resolveAssetAsDataUri(EDV_LOGO_ASSET, ['edv-inverter-logo-prefetch']));
    if (resolvedLogo) logoDataUriRef.current = resolvedLogo;

    const compLabel =
      filterCompany === 'all'
        ? `Todas (${filteredInverters.length} equipos)`
        : companies.find((c) => c.id === filterCompany)?.name || 'Empresa';
    const reportCode = `EDV-BAT-${Date.now().toString().slice(-5)}`;

    const html = generateInverterBatteryReportHTML({
      inverters: filteredInverters,
      reports: filteredReports,
      companyFilterLabel: compLabel,
      logoSrc: resolvedLogo,
      reportCode,
      generatedBy: currentUser?.fullName || currentUser?.email || 'Super Administrador',
    });

    printStandaloneHtml({
      iframeId: INVERTER_PRINT_IFRAME_ID,
      html,
      documentTitle: `EDV_Baterias_Must_LP1600_${reportCode}`,
    });
  };

  const parsedRepSoc = Math.max(0, Math.min(100, parseFloat(repSocPct) || 0));
  const repPreviewTone = getBatteryHealthTone(
    parsedRepSoc,
    selectedReportInverter?.lowBatteryThresholdPct ?? 25,
    selectedReportInverter?.criticalBatteryThresholdPct ?? 15
  );

  return (
    <View style={{ gap: 20 }}>
      {Platform.OS === 'web' && (
        <View
          id="edv-inverter-logo-prefetch"
          pointerEvents="none"
          style={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' }}
        >
          <Image source={EDV_LOGO_ASSET} style={{ width: 1, height: 1 }} resizeMode="contain" />
        </View>
      )}

      {/* HEADER & PRIMARY ACTIONS */}
      <View
        style={{
          flexDirection: isMobile || isTablet ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isMobile || isTablet ? 'flex-start' : 'center',
          gap: 12,
        }}
      >
        <View style={{ flex: isMobile || isTablet ? undefined : 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <MaterialIcons name="battery-charging-full" size={24} color={accentPrimary} style={{ flexShrink: 0 }} />
            <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontSize: isMobile ? 20 : 24, flexShrink: 1 }}>
              Inversores Must & Baterías LP1600 LiFePO4
            </Text>
          </View>
          <Text style={{ fontFamily: F.regular, color: textSecondary, fontSize: 13, marginTop: 4 }}>
            Registro diario del porcentaje de carga (SoC %), voltaje DC, módulos LP1600 en paralelo y captura del inversor desde el Panel Web.
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <TouchableOpacity
            onPress={() => handleOpenReportModal()}
            style={[styles.primaryActionBtn, { backgroundColor: '#10B981' }]}
            activeOpacity={0.85}
          >
            <MaterialIcons name="file-upload" size={18} color="#FFFFFF" />
            <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: '#FFFFFF' }}>
              Subir Reporte de Batería
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => handleOpenInverterModal()}
            style={[styles.primaryActionBtn, { backgroundColor: accentPrimary }]}
            activeOpacity={0.85}
          >
            <MaterialIcons name="add" size={18} color={isDark ? '#09090B' : '#FFFFFF'} />
            <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: isDark ? '#09090B' : '#FFFFFF' }}>
              Registrar Inversor Must
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleExportCsv}
            style={[styles.secondaryActionBtn, { backgroundColor: cardBg, borderColor: borderCol }]}
            activeOpacity={0.85}
          >
            <MaterialIcons name="download" size={16} color={accentPrimary} />
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>CSV</Text>
          </TouchableOpacity>

          {Platform.OS === 'web' && (
            <TouchableOpacity
              onPress={handlePrint}
              style={[styles.secondaryActionBtn, { backgroundColor: cardBg, borderColor: borderCol }]}
              activeOpacity={0.85}
            >
              <MaterialIcons name="print" size={16} color={textPrimary} />
              <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>Imprimir</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* KPI STRIP (4 CARDS - FLUSH GRID) */}
      <View style={getWebGridStyle(isMobile ? 1 : isTablet ? 2 : 4, 12)}>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: cardBg, borderColor: borderCol, width: '100%' },
          ]}
        >
          <View style={styles.kpiTopRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>INVERSORES & BANCOS MUST</Text>
            <View style={[styles.kpiIconCircle, { backgroundColor: isDark ? 'rgba(56,189,248,0.14)' : 'rgba(31,46,84,0.08)' }]}>
              <MaterialCommunityIcons name="solar-power-variant" size={18} color={accentPrimary} />
            </View>
          </View>
          <Text style={[styles.kpiValue, styles.tabularText, { color: textPrimary }]}>
            {stats.totalInverters} {stats.totalInverters === 1 ? 'equipo' : 'equipos'}
          </Text>
          <Text style={[styles.kpiSub, styles.tabularText, { color: textSecondary }]}>
            {stats.totalModules} módulos LP1600 · {stats.totalKwh.toFixed(2)} kWh instalados
          </Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            { backgroundColor: cardBg, borderColor: borderCol, width: '100%' },
          ]}
        >
          <View style={styles.kpiTopRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>PROMEDIO GLOBAL SoC</Text>
            <View style={[styles.kpiIconCircle, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
              <MaterialIcons name="battery-charging-full" size={18} color="#10B981" />
            </View>
          </View>
          <Text
            style={[
              styles.kpiValue,
              styles.tabularText,
              { color: stats.totalInverters > 0 ? getBatteryHealthTone(stats.avgSocPct).color : textPrimary },
            ]}
          >
            {stats.totalInverters > 0 ? `${stats.avgSocPct.toFixed(0)}%` : '--%'}
          </Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>
            {stats.totalInverters > 0
              ? getBatteryHealthTone(stats.avgSocPct).label
              : 'Sin bancos registrados aún'}
          </Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            { backgroundColor: cardBg, borderColor: borderCol, width: '100%' },
          ]}
        >
          <View style={styles.kpiTopRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>REPORTES DE HOY</Text>
            <View style={[styles.kpiIconCircle, { backgroundColor: 'rgba(59,130,246,0.14)' }]}>
              <MaterialIcons name="today" size={18} color="#3B82F6" />
            </View>
          </View>
          <Text style={[styles.kpiValue, styles.tabularText, { color: textPrimary }]}>
            {stats.reportsTodayCount} {stats.reportsTodayCount === 1 ? 'lectura' : 'lecturas'}
          </Text>
          <Text style={[styles.kpiSub, styles.tabularText, { color: textSecondary }]}>
            {stats.sitesReportedToday}/{stats.totalInverters} sedes al día · {stats.withPhotoCount} con captura
          </Text>
        </View>

        <View
          style={[
            styles.kpiCard,
            { backgroundColor: cardBg, borderColor: stats.lowOrAlertCount > 0 ? '#EF4444' : borderCol, width: '100%' },
          ]}
        >
          <View style={styles.kpiTopRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>ALERTAS RESERVA / BMS</Text>
            <View
              style={[
                styles.kpiIconCircle,
                { backgroundColor: stats.lowOrAlertCount > 0 ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.14)' },
              ]}
            >
              <MaterialIcons
                name={stats.lowOrAlertCount > 0 ? 'battery-alert' : 'verified'}
                size={18}
                color={stats.lowOrAlertCount > 0 ? '#EF4444' : '#10B981'}
              />
            </View>
          </View>
          <Text
            style={[
              styles.kpiValue,
              styles.tabularText,
              { color: stats.lowOrAlertCount > 0 ? '#EF4444' : textPrimary },
            ]}
          >
            {stats.lowOrAlertCount} {stats.lowOrAlertCount === 1 ? 'alerta' : 'alertas'}
          </Text>
          <Text style={[styles.kpiSub, { color: stats.lowOrAlertCount > 0 ? '#EF4444' : textSecondary }]}>
            {stats.lowOrAlertCount > 0
              ? 'Bancos bajo umbral o alarma BMS'
              : 'Todos los bancos en rango saludable'}
          </Text>
        </View>
      </View>

      {/* SUB-TABS & FILTER BAR */}
      <View style={[styles.panelCard, { backgroundColor: cardBg, borderColor: borderCol, padding: 16, gap: 14 }]}>
        <View
          style={{
            flexDirection: isMobile || isTablet ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isMobile || isTablet ? 'stretch' : 'center',
            gap: 12,
          }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: subSurfaceBg, borderRadius: 10, padding: 4, gap: 4 }}>
            {[
              { id: 'overview' as const, label: `Inversores Must (${inverters.length})`, icon: 'battery-charging-full' },
              { id: 'reports' as const, label: `Bitácora de Reportes (${batteryReports.length})`, icon: 'assignment' },
              { id: 'trends' as const, label: 'Tendencia Diaria', icon: 'trending-up' },
            ].map((tab) => {
              const active = activeSubTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => setActiveSubTab(tab.id)}
                  style={[styles.subTabBtn, active && { backgroundColor: accentPrimary }]}
                  activeOpacity={0.85}
                >
                  <MaterialIcons
                    name={tab.icon as any}
                    size={15}
                    color={active ? (isDark ? '#09090B' : '#FFFFFF') : textSecondary}
                  />
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.medium,
                      fontSize: 12,
                      color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                    }}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: subSurfaceBg,
                borderColor: borderCol,
                minWidth: isMobile ? 0 : 260,
                width: isMobile || isTablet ? '100%' : 320,
              },
            ]}
          >
            <MaterialIcons name="search" size={18} color={textSecondary} />
            <TextInput
              style={{ flex: 1, minWidth: 0, fontFamily: F.medium, fontSize: 13, color: textPrimary }}
              placeholder="Buscar inversor, sede u operador..."
              placeholderTextColor={textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialIcons name="close" size={16} color={textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Company & Compliance Filters (Cleanly separated rows, zero orphan dividers) */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 11, color: textSecondary }}>EMPRESA:</Text>
            <TouchableOpacity
              onPress={() => setFilterCompany('all')}
              style={[
                styles.filterChip,
                { backgroundColor: filterCompany === 'all' ? '#059669' : subSurfaceBg, borderColor: borderCol },
              ]}
            >
              <Text
                style={{
                  fontFamily: filterCompany === 'all' ? F.bold : F.medium,
                  fontSize: 11.5,
                  color: filterCompany === 'all' ? '#FFFFFF' : textPrimary,
                }}
              >
                Todas ({inverters.length})
              </Text>
            </TouchableOpacity>
            {companies.map((c) => {
              const active = filterCompany === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setFilterCompany(c.id)}
                  style={[
                    styles.filterChip,
                    { backgroundColor: active ? '#059669' : subSurfaceBg, borderColor: borderCol },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.medium,
                      fontSize: 11.5,
                      color: active ? '#FFFFFF' : textPrimary,
                    }}
                  >
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeSubTab === 'overview' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: borderCol }}>
              <Text style={{ fontFamily: F.bold, fontSize: 11, color: textSecondary }}>REPORTE DIARIO:</Text>
              {[
                { id: 'all' as const, label: 'Todos' },
                { id: 'today_ok' as const, label: 'Al día hoy' },
                { id: 'pending_today' as const, label: 'Pendiente hoy' },
                { id: 'low_alert' as const, label: 'Reserva Baja' },
              ].map((opt) => {
                const active = filterCompliance === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    onPress={() => setFilterCompliance(opt.id)}
                    style={[
                      styles.filterChip,
                      { backgroundColor: active ? accentPrimary : subSurfaceBg, borderColor: borderCol },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: active ? F.bold : F.medium,
                        fontSize: 11.5,
                        color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* ================================================================= */}
      {/* VIEW 1: INVERSORES MUST & BANCOS LP1600 CARDS                     */}
      {/* ================================================================= */}
      {activeSubTab === 'overview' && (
        <View style={{ gap: 16 }}>
          {inverters.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <View style={[styles.emptyIconCircle, { backgroundColor: isDark ? 'rgba(56,189,248,0.14)' : 'rgba(31,46,84,0.08)' }]}>
                <MaterialIcons name="battery-charging-full" size={38} color={accentPrimary} />
              </View>
              <Text style={{ fontFamily: F.extrabold, fontSize: 17, color: textPrimary, textAlign: 'center', marginTop: 12 }}>
                Configura tu primer Inversor Must + Banco LP1600 LiFePO4
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 13, color: textSecondary, textAlign: 'center', maxWidth: 540, marginTop: 6, lineHeight: 20 }}>
                Registra cada inversor Must instalado por empresa o sede (24V o 48V, con uno o varios módulos LP1600 en paralelo) para subir reportes diarios del porcentaje de carga y capturas de pantalla.
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 18 }}>
                <TouchableOpacity
                  onPress={() => handleOpenInverterModal()}
                  style={[styles.primaryActionBtn, { backgroundColor: accentPrimary, paddingHorizontal: 18, paddingVertical: 11 }]}
                  activeOpacity={0.85}
                >
                  <MaterialIcons name="add" size={18} color={isDark ? '#09090B' : '#FFFFFF'} />
                  <Text style={{ fontFamily: F.bold, fontSize: 13, color: isDark ? '#09090B' : '#FFFFFF' }}>
                    Registrar Primer Inversor Must + LP1600
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : filteredInverters.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <MaterialIcons name="filter-list-off" size={34} color={textSecondary} />
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: textPrimary, marginTop: 8 }}>
                No hay inversores que coincidan con los filtros actuales
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setFilterCompany('all');
                  setFilterCompliance('all');
                  setSearchQuery('');
                }}
                style={[styles.primaryActionBtn, { backgroundColor: accentPrimary, marginTop: 12 }]}
              >
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: isDark ? '#09090B' : '#FFFFFF' }}>
                  Restablecer Filtros
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={getWebGridStyle(
                getResponsiveColumns(width, {
                  mobile: 1,
                  tablet: 2,
                  desktop: 2,
                  tabletBreakpoint: 960,
                  desktopBreakpoint: 1180,
                  itemCount: filteredInverters.length,
                }),
                16
              )}
            >
              {filteredInverters.map((inv) => {
                const latest = latestReportByInverter.get(inv.id);
                const socTone = getBatteryHealthTone(
                  inv.currentSocPct,
                  inv.lowBatteryThresholdPct,
                  inv.criticalBatteryThresholdPct
                );
                const statusMeta = INVERTER_STATUS_META[inv.status] || INVERTER_STATUS_META.online;
                const reportedToday = reportedTodayInverterIds.has(inv.id);

                return (
                  <View
                    key={inv.id}
                    style={[
                      styles.inverterCard,
                      {
                        backgroundColor: cardBg,
                        borderColor: socTone.level === 'critical' ? '#EF4444' : borderCol,
                        width: '100%',
                      },
                    ]}
                  >
                    {/* Card Top Header */}
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 190 }}>
                        <View style={[styles.invThumb, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                          <SafeMediaImage
                            uri={inv.customImageUri ? resolveMediaUri(inv.customImageUri) : null}
                            style={{ width: '100%', height: '100%', borderRadius: 10 }}
                            resizeMode="cover"
                            fallback={<MaterialIcons name="battery-charging-full" size={26} color={socTone.color} />}
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ fontFamily: F.extrabold, fontSize: 15.5, color: textPrimary }} numberOfLines={2}>
                            {inv.name}
                          </Text>
                          <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textSecondary, marginTop: 2 }} numberOfLines={1}>
                            {inv.brand} {inv.inverterModel} · {inv.inverterCapacityKw} kW
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: isMobile ? 'row' : 'column', flexWrap: 'wrap', alignItems: isMobile ? 'center' : 'flex-end', gap: 4, flexShrink: 0 }}>
                        <View style={[styles.inlinePill, { backgroundColor: statusMeta.bgColor }]}>
                          <Text style={{ fontFamily: F.bold, fontSize: 9.5, color: statusMeta.color }}>
                            {statusMeta.label}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.inlinePill,
                            {
                              backgroundColor: reportedToday
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'rgba(245, 158, 11, 0.15)',
                            },
                          ]}
                        >
                          <MaterialIcons
                            name={reportedToday ? 'check-circle' : 'schedule'}
                            size={11}
                            color={reportedToday ? '#10B981' : '#F59E0B'}
                          />
                          <Text
                            style={{
                              fontFamily: F.bold,
                              fontSize: 9.5,
                              color: reportedToday ? '#10B981' : '#F59E0B',
                            }}
                          >
                            {reportedToday ? 'REPORTADO HOY' : 'PENDIENTE HOY'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Organization & Location Chips */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      <View style={[styles.microTag, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                        <MaterialIcons name="business" size={12} color={accentPrimary} />
                        <Text style={{ fontFamily: F.semibold, fontSize: 11, color: textPrimary }}>
                          {inv.companyName || 'Empresas del Valle'}
                        </Text>
                      </View>
                      {inv.departmentName ? (
                        <View style={[styles.microTag, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                          <MaterialIcons name="folder-special" size={12} color="#10B981" />
                          <Text style={{ fontFamily: F.semibold, fontSize: 11, color: textPrimary }}>
                            {inv.departmentName}
                          </Text>
                        </View>
                      ) : null}
                      {inv.location ? (
                        <View style={[styles.microTag, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                          <MaterialIcons name="location-on" size={12} color={textSecondary} />
                          <Text style={{ fontFamily: F.medium, fontSize: 11, color: textSecondary }}>
                            {inv.location}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Live Battery SoC Telemetry Well */}
                    <View style={[styles.socWell, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }}>
                        <View>
                          <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: textSecondary, letterSpacing: 0.4 }}>
                            PORCENTAJE ACTUAL DE BATERÍA (SoC)
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
                            <Text style={[styles.socBigPct, styles.tabularText, { color: socTone.color }]}>
                              {inv.currentSocPct.toFixed(0)}%
                            </Text>
                            <View style={[styles.inlinePill, { backgroundColor: socTone.bgColor }]}>
                              <MaterialIcons name={socTone.icon as any} size={12} color={socTone.color} />
                              <Text style={{ fontFamily: F.bold, fontSize: 10, color: socTone.color }}>
                                {socTone.label}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: textSecondary }}>VOLTAJE DC</Text>
                          <Text style={[styles.tabularText, { fontFamily: F.extrabold, fontSize: 18, color: textPrimary }]}>
                            {inv.currentVoltageV !== undefined ? `${inv.currentVoltageV.toFixed(1)} V` : `${inv.nominalVoltageV} V`}
                          </Text>
                        </View>
                      </View>

                      {/* Progress Bar */}
                      <View style={[styles.barTrack, { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)' }]}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              width: `${Math.max(2, Math.min(100, inv.currentSocPct))}%`,
                              backgroundColor: socTone.color,
                            },
                          ]}
                        />
                      </View>

                      {/* LP1600 Bank Metadata Strip */}
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
                        <Text style={[styles.tabularText, { fontFamily: F.semibold, fontSize: 11.5, color: textPrimary }]}>
                          Banco LP1600: {inv.batteryCount}x {inv.unitCapacityAh}Ah ({inv.systemVoltage}V · {inv.totalCapacityKwh.toFixed(2)} kWh)
                        </Text>
                        <Text style={[styles.tabularText, { fontFamily: F.bold, fontSize: 11.5, color: accentPrimary }]}>
                          Ciclos BMS: {inv.currentCycles !== undefined ? `${inv.currentCycles.toLocaleString()} / ${(inv.ratedCycleLife || 6000).toLocaleString()}` : `-- / ${(inv.ratedCycleLife || 6000).toLocaleString()}`}
                        </Text>
                        <Text style={[styles.tabularText, { fontFamily: F.medium, fontSize: 11, color: textSecondary }]}>
                          {inv.lastReportAt
                            ? `Últ. reporte: ${new Date(inv.lastReportAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}`
                            : 'Sin reportes cargados aún'}
                        </Text>
                      </View>

                      {/* Individual LP1600 Modules Breakdown from latest report */}
                      {latest?.moduleReadings && latest.moduleReadings.length > 0 && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: borderCol }}>
                          {latest.moduleReadings.map((mod) => {
                            const modTone = getBatteryHealthTone(
                              mod.socPct,
                              inv.lowBatteryThresholdPct,
                              inv.criticalBatteryThresholdPct
                            );
                            return (
                              <View
                                key={mod.moduleIndex}
                                style={[styles.moduleChip, { backgroundColor: cardBg, borderColor: borderCol }]}
                              >
                                <Text style={[styles.tabularText, { fontFamily: F.bold, fontSize: 10.5, color: textPrimary }]}>
                                  M{mod.moduleIndex}: <Text style={{ color: modTone.color }}>{mod.socPct}%</Text>
                                  {mod.voltageV !== undefined ? ` (${mod.voltageV.toFixed(1)}V)` : ''}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>

                    {/* Latest Evidence Capture Preview Strip */}
                    {latest?.evidenceImageUrl ? (
                      <TouchableOpacity
                        onPress={() => setPreviewEvidenceReport(latest)}
                        style={[styles.evidenceStrip, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                        activeOpacity={0.85}
                      >
                        <View style={{ width: 46, height: 34, borderRadius: 6, backgroundColor: cardBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                          <SafeMediaImage
                            uri={resolveMediaUri(latest.evidenceImageUrl)}
                            style={{ width: 46, height: 34, borderRadius: 6 }}
                            resizeMode="cover"
                            fallback={<MaterialIcons name="photo-camera" size={18} color={accentPrimary} />}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: accentPrimary }}>
                            Ver captura de pantalla del inversor / BMS
                          </Text>
                          <Text style={[styles.tabularText, { fontFamily: F.regular, fontSize: 10, color: textSecondary }]}>
                            Subida por {latest.reportedByName || 'Operador'} · {latest.reportDate}
                          </Text>
                        </View>
                        <MaterialIcons name="zoom-in" size={18} color={accentPrimary} />
                      </TouchableOpacity>
                    ) : null}

                    {/* Card Action Row */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: borderCol }}>
                      <TouchableOpacity
                        onPress={() => handleOpenReportModal(inv)}
                        style={[styles.cardPrimaryBtn, { backgroundColor: '#10B981', flex: 1 }]}
                        activeOpacity={0.85}
                      >
                        <MaterialIcons name="file-upload" size={16} color="#FFFFFF" />
                        <Text style={{ fontFamily: F.bold, fontSize: 12, color: '#FFFFFF' }}>
                          Subir % Batería
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => {
                          setFilterReportInverterId(inv.id);
                          setActiveSubTab('reports');
                        }}
                        style={[styles.cardSecondaryBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                        activeOpacity={0.85}
                      >
                        <MaterialIcons name="history" size={15} color={textPrimary} />
                        <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: textPrimary }}>
                          Historial
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleOpenInverterModal(inv)}
                        style={[styles.iconActionBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                        accessibilityLabel="Editar inversor"
                      >
                        <MaterialIcons name="edit" size={16} color={accentPrimary} />
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => setInverterToDelete(inv)}
                        style={[styles.iconActionBtn, { backgroundColor: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.2)' }]}
                        accessibilityLabel="Eliminar inversor"
                      >
                        <MaterialIcons name="delete-outline" size={16} color="#EF4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: BITÁCORA AUDITADA DE REPORTES DIARIOS DE BATERÍA          */}
      {/* ================================================================= */}
      {activeSubTab === 'reports' && (
        <View style={[styles.panelCard, { backgroundColor: cardBg, borderColor: borderCol, padding: 18, gap: 14 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 240 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 16, color: textPrimary }}>
                Bitácora de Reportes de Porcentaje de Baterías
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: textSecondary, marginTop: 2 }}>
                Historial diario con porcentaje SoC, voltaje DC, modo del inversor Must y captura fotográfica adjunta.
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => handleOpenReportModal()}
              style={[styles.primaryActionBtn, { backgroundColor: '#10B981' }]}
              activeOpacity={0.85}
            >
              <MaterialIcons name="file-upload" size={17} color="#FFFFFF" />
              <Text style={{ fontFamily: F.bold, fontSize: 12, color: '#FFFFFF' }}>
                Nuevo Reporte (%)
              </Text>
            </TouchableOpacity>
          </View>

          {/* Report Filters */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 11, color: textSecondary }}>PERÍODO:</Text>
            {[
              { id: 'all' as const, label: 'Todo' },
              { id: 'today' as const, label: 'Hoy' },
              { id: '7d' as const, label: 'Últimos 7 días' },
            ].map((rng) => {
              const active = filterReportRange === rng.id;
              return (
                <TouchableOpacity
                  key={rng.id}
                  onPress={() => setFilterReportRange(rng.id)}
                  style={[
                    styles.filterChip,
                    { backgroundColor: active ? accentPrimary : subSurfaceBg, borderColor: borderCol },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.medium,
                      fontSize: 11.5,
                      color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                    }}
                  >
                    {rng.label}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <View style={{ width: 1, height: 18, backgroundColor: borderCol, marginHorizontal: 4 }} />
            <Text style={{ fontFamily: F.bold, fontSize: 11, color: textSecondary }}>INVERSOR:</Text>
            <TouchableOpacity
              onPress={() => setFilterReportInverterId('all')}
              style={[
                styles.filterChip,
                { backgroundColor: filterReportInverterId === 'all' ? '#3B82F6' : subSurfaceBg, borderColor: borderCol },
              ]}
            >
              <Text
                style={{
                  fontFamily: filterReportInverterId === 'all' ? F.bold : F.medium,
                  fontSize: 11.5,
                  color: filterReportInverterId === 'all' ? '#FFFFFF' : textPrimary,
                }}
              >
                Todos
              </Text>
            </TouchableOpacity>
            {inverters.map((inv) => {
              const active = filterReportInverterId === inv.id;
              return (
                <TouchableOpacity
                  key={inv.id}
                  onPress={() => setFilterReportInverterId(inv.id)}
                  style={[
                    styles.filterChip,
                    { backgroundColor: active ? '#3B82F6' : subSurfaceBg, borderColor: borderCol },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.medium,
                      fontSize: 11.5,
                      color: active ? '#FFFFFF' : textPrimary,
                    }}
                  >
                    {inv.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Charge Mode Filters */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 11, color: textSecondary }}>MODO:</Text>
            <TouchableOpacity
              onPress={() => setFilterReportMode('all')}
              style={[
                styles.filterChip,
                { backgroundColor: filterReportMode === 'all' ? accentPrimary : subSurfaceBg, borderColor: borderCol },
              ]}
            >
              <Text
                style={{
                  fontFamily: filterReportMode === 'all' ? F.bold : F.medium,
                  fontSize: 11,
                  color: filterReportMode === 'all' ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                }}
              >
                Todos
              </Text>
            </TouchableOpacity>
            {(Object.keys(CHARGE_MODE_META) as BatteryChargeMode[]).map((modeKey) => {
              const meta = CHARGE_MODE_META[modeKey];
              const active = filterReportMode === modeKey;
              return (
                <TouchableOpacity
                  key={modeKey}
                  onPress={() => setFilterReportMode(modeKey)}
                  style={[
                    styles.filterChip,
                    { backgroundColor: active ? meta.color : subSurfaceBg, borderColor: borderCol },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.medium,
                      fontSize: 11,
                      color: active ? '#FFFFFF' : textPrimary,
                    }}
                  >
                    {meta.shortLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {filteredReports.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
              <MaterialIcons name="assignment" size={34} color={textSecondary} />
              <Text style={{ fontFamily: F.bold, fontSize: 14.5, color: textPrimary, marginTop: 8 }}>
                No hay reportes de batería registrados con este filtro
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: textSecondary, marginTop: 4, textAlign: 'center', maxWidth: 440 }}>
                Sube el primer reporte diario indicando el porcentaje de carga de las baterías Must LP1600 y la foto del display.
              </Text>
            </View>
          ) : (
            <ResponsiveTableScroll>
              <View style={{ minWidth: 980, width: '100%' }}>
                <View style={[styles.tableHeaderRow, { borderBottomColor: borderCol, gap: 10 }]}>
                  <Text style={[styles.thCell, tableColStyle(1.4), { color: textSecondary }]}>FECHA / HORA</Text>
                  <Text style={[styles.thCell, tableColStyle(2.0), { color: textSecondary }]}>INVERSOR MUST & SEDE</Text>
                  <Text style={[styles.thCell, tableColStyle(1.7), { color: textSecondary }]}>PORCENTAJE (SoC %)</Text>
                  <Text style={[styles.thCell, tableColStyle(1.4), { color: textSecondary }]}>VOLTAJE / CARGA</Text>
                  <Text style={[styles.thCell, tableColStyle(1.4), { color: textSecondary }]}>MODO INVERSOR</Text>
                  <Text style={[styles.thCell, tableColStyle(1.2), { color: textSecondary }]}>CAPTURA</Text>
                  <Text style={[styles.thCell, tableColStyle(2.0), { color: textSecondary }]}>RESPONSABLE / NOTAS</Text>
                  <Text style={[styles.thCell, { width: 84, flexShrink: 0, textAlign: 'right', color: textSecondary }]}>ACCIONES</Text>
                </View>

                {filteredReports.map((rep) => {
                  const inv = inverters.find((i) => i.id === rep.inverterId);
                  const tone = getBatteryHealthTone(
                    rep.socPct,
                    inv?.lowBatteryThresholdPct ?? 25,
                    inv?.criticalBatteryThresholdPct ?? 15
                  );
                  const modeMeta = CHARGE_MODE_META[rep.chargeMode] || CHARGE_MODE_META.float_standby;
                  const dt = new Date(rep.reportedAt);
                  const timeStr = isNaN(dt.getTime()) ? '' : formatTimeHHMM(dt);

                  return (
                    <View key={rep.id} style={[styles.tableDataRow, { borderBottomColor: borderCol, gap: 10 }]}>
                      <View style={tableColStyle(1.4)}>
                        <Text style={[styles.tabularText, { fontFamily: F.bold, fontSize: 12, color: textPrimary }]} numberOfLines={1}>
                          {rep.reportDate}
                        </Text>
                        <Text style={[styles.tabularText, { fontFamily: F.medium, fontSize: 11, color: textSecondary }]} numberOfLines={1}>
                          {timeStr}
                        </Text>
                      </View>

                      <View style={tableColStyle(2.0)}>
                        <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }} numberOfLines={1} ellipsizeMode="tail">
                          {inv?.name || rep.inverterName || 'Inversor Must'}
                        </Text>
                        <Text style={{ fontFamily: F.medium, fontSize: 11, color: textSecondary }} numberOfLines={1} ellipsizeMode="tail">
                          {rep.companyName || inv?.companyName || 'Empresas del Valle'}
                        </Text>
                      </View>

                      <View style={[tableColStyle(1.7), { gap: 4 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={[styles.tabularText, { fontFamily: F.extrabold, fontSize: 15, color: tone.color }]}>
                            {rep.socPct.toFixed(0)}%
                          </Text>
                          <View style={[styles.inlinePill, { backgroundColor: tone.bgColor }]}>
                            <Text style={{ fontFamily: F.bold, fontSize: 9, color: tone.color }}>{tone.label}</Text>
                          </View>
                        </View>
                        <View style={[styles.miniBarTrack, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)' }]}>
                          <View
                            style={{
                              height: '100%',
                              width: `${Math.max(2, Math.min(100, rep.socPct))}%`,
                              backgroundColor: tone.color,
                              borderRadius: 3,
                            }}
                          />
                        </View>
                        {rep.moduleReadings && rep.moduleReadings.length > 0 && (
                          <Text style={[styles.tabularText, { fontFamily: F.medium, fontSize: 10, color: textSecondary }]} numberOfLines={1}>
                            {rep.moduleReadings.map((m) => `M${m.moduleIndex}:${m.socPct}%`).join(' · ')}
                          </Text>
                        )}
                      </View>

                      <View style={tableColStyle(1.4)}>
                        <Text style={[styles.tabularText, { fontFamily: F.bold, fontSize: 12, color: textPrimary }]} numberOfLines={1}>
                          {rep.voltageV !== undefined ? `${rep.voltageV.toFixed(1)} V` : '-- V'}
                          {rep.cyclesCount !== undefined ? ` · ${rep.cyclesCount} ciclos` : ''}
                        </Text>
                        <Text style={[styles.tabularText, { fontFamily: F.medium, fontSize: 10.5, color: textSecondary }]} numberOfLines={1}>
                          {rep.loadPct !== undefined ? `Carga ${rep.loadPct}%` : ''}
                          {rep.powerWatts !== undefined ? ` · ${rep.powerWatts}W` : ''}
                          {rep.temperatureC !== undefined ? ` · ${rep.temperatureC}°C` : ''}
                        </Text>
                      </View>

                      <View style={tableColStyle(1.4)}>
                        <View style={[styles.inlinePill, { backgroundColor: modeMeta.bgColor, alignSelf: 'flex-start' }]}>
                          <MaterialIcons name={modeMeta.icon as any} size={12} color={modeMeta.color} />
                          <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: modeMeta.color }} numberOfLines={1}>
                            {modeMeta.shortLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={tableColStyle(1.2)}>
                        {rep.evidenceImageUrl ? (
                          <TouchableOpacity
                            onPress={() => setPreviewEvidenceReport(rep)}
                            style={[styles.captureThumbBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                          >
                            <View style={{ width: 28, height: 22, borderRadius: 4, backgroundColor: cardBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                              <SafeMediaImage
                                uri={resolveMediaUri(rep.evidenceImageUrl)}
                                style={{ width: 28, height: 22, borderRadius: 4 }}
                                resizeMode="cover"
                                fallback={<MaterialIcons name="photo" size={14} color={accentPrimary} />}
                              />
                            </View>
                            <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: accentPrimary }}>Ver foto</Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={{ fontFamily: F.regular, fontSize: 11, color: textSecondary }}>Sin captura</Text>
                        )}
                      </View>

                      <View style={tableColStyle(2.0)}>
                        <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textPrimary }} numberOfLines={1} ellipsizeMode="tail">
                          {rep.reportedByName || rep.reportedByEmail || 'Operador'}
                        </Text>
                        <Text style={{ fontFamily: F.regular, fontSize: 11, color: textSecondary }} numberOfLines={2}>
                          {rep.notes || 'Lectura diaria regular'}
                        </Text>
                      </View>

                      <View style={{ width: 84, flexShrink: 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => handleOpenReportModal(inv, rep)}
                          style={[styles.iconActionBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                          accessibilityLabel="Editar reporte"
                        >
                          <MaterialIcons name="edit" size={15} color={accentPrimary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setReportToDelete(rep)}
                          style={[styles.iconActionBtn, { backgroundColor: 'rgba(239,68,68,0.1)', borderColor: 'rgba(239,68,68,0.2)' }]}
                          accessibilityLabel="Eliminar reporte"
                        >
                          <MaterialIcons name="delete-outline" size={15} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            </ResponsiveTableScroll>
          )}
        </View>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: TENDENCIA DIARIA & CUMPLIMIENTO                           */}
      {/* ================================================================= */}
      {activeSubTab === 'trends' && (
        <View style={[styles.panelCard, { backgroundColor: cardBg, borderColor: borderCol, padding: 18, gap: 16 }]}>
          <View style={{ flexDirection: isMobile || isTablet ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile || isTablet ? 'flex-start' : 'center', gap: 12 }}>
            <View style={{ flex: isMobile || isTablet ? undefined : 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 16, color: textPrimary }}>
                Tendencia Diaria del Porcentaje de Batería (Últimos 14 Días Reportados)
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: textSecondary, marginTop: 2 }}>
                Promedio diario de SoC (%) y cumplimiento por equipo Must LP1600.
              </Text>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: isMobile || isTablet ? 'flex-start' : 'flex-end' }}>
              <TouchableOpacity
                onPress={() => setTrendInverterId('all')}
                style={[
                  styles.filterChip,
                  { backgroundColor: trendInverterId === 'all' ? accentPrimary : subSurfaceBg, borderColor: borderCol },
                ]}
              >
                <Text
                  style={{
                    fontFamily: trendInverterId === 'all' ? F.bold : F.medium,
                    fontSize: 11.5,
                    color: trendInverterId === 'all' ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                  }}
                >
                  Todos los Inversores
                </Text>
              </TouchableOpacity>
              {inverters.map((inv) => {
                const active = trendInverterId === inv.id;
                return (
                  <TouchableOpacity
                    key={inv.id}
                    onPress={() => setTrendInverterId(inv.id)}
                    style={[
                      styles.filterChip,
                      { backgroundColor: active ? accentPrimary : subSurfaceBg, borderColor: borderCol },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: active ? F.bold : F.medium,
                        fontSize: 11.5,
                        color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                      }}
                    >
                      {inv.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {trendData.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
              <MaterialIcons name="trending-up" size={34} color={textSecondary} />
              <Text style={{ fontFamily: F.bold, fontSize: 14.5, color: textPrimary, marginTop: 8 }}>
                Aún no hay suficientes lecturas diarias para graficar tendencia
              </Text>
            </View>
          ) : (
            <View style={[styles.chartSurface, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
                <View
                  style={{
                    minWidth: '100%',
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    justifyContent: trendData.length <= 12 ? 'space-evenly' : 'flex-start',
                    gap: 14,
                    paddingHorizontal: 10,
                    paddingTop: 14,
                    minHeight: 190,
                  }}
                >
                  {trendData.map((d) => {
                    const tone = getBatteryHealthTone(d.avg);
                    const barHeight = Math.max(10, Math.round((d.avg / 100) * 120));
                    return (
                      <View key={d.dateKey} style={{ alignItems: 'center', width: 64, gap: 6 }}>
                        <Text style={[styles.tabularText, { fontFamily: F.extrabold, fontSize: 12, color: tone.color }]}>
                          {d.avg.toFixed(0)}%
                        </Text>
                        <View style={[styles.trendColTrack, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)' }]}>
                          <View style={[styles.trendColBar, { height: barHeight, backgroundColor: tone.color }]} />
                        </View>
                        <Text style={[styles.tabularText, { fontFamily: F.bold, fontSize: 10.5, color: textPrimary }]}>
                          {d.dateKey.slice(5)}
                        </Text>
                        <Text style={[styles.tabularText, { fontFamily: F.medium, fontSize: 9.5, color: textSecondary }]}>
                          {d.min.toFixed(0)}–{d.max.toFixed(0)}% ({d.count})
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      )}

      {/* ================================================================= */}
      {/* MODAL 1: SUBIR / EDITAR REPORTE DIARIO DEL % DE BATERÍA           */}
      {/* ================================================================= */}
      <Modal
        visible={showReportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReportModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: borderCol, maxWidth: 680 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={[styles.kpiIconCircle, { backgroundColor: 'rgba(16,185,129,0.16)' }]}>
                  <MaterialIcons name="file-upload" size={20} color="#10B981" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.extrabold, fontSize: 16, color: textPrimary }}>
                    {editingReport ? 'Editar Reporte de Batería' : 'Subir Reporte Diario de Batería Must LP1600'}
                  </Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: textSecondary }}>
                    Registra el porcentaje SoC, estado del inversor Must y adjunta foto del display o BMS.
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowReportModal(false)}
                style={[styles.iconActionBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
              >
                <MaterialIcons name="close" size={18} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 20, maxHeight: 540 }} showsVerticalScrollIndicator={false}>
              <View style={{ gap: 16 }}>
                {/* 1. Selección de Inversor Must */}
                <View>
                  <Text style={[styles.formLabel, { color: textSecondary }]}>INVERSOR MUST & BANCO LP1600</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {inverters.map((inv) => {
                        const active = repInverterId === inv.id;
                        return (
                          <TouchableOpacity
                            key={inv.id}
                            onPress={() => handleChangeReportInverter(inv.id)}
                            style={[
                              styles.chipBtn,
                              {
                                backgroundColor: active ? accentPrimary : subSurfaceBg,
                                borderColor: active ? accentPrimary : borderCol,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontFamily: F.bold,
                                fontSize: 12,
                                color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                              }}
                            >
                              {inv.name} ({inv.systemVoltage}V · {inv.batteryCount}x LP1600)
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                  {selectedReportInverter && (
                    <Text style={[styles.tabularText, { fontFamily: F.medium, fontSize: 11, color: textSecondary, marginTop: 5 }]}>
                      {selectedReportInverter.inverterModel} · Banco {selectedReportInverter.batteryCount}x {selectedReportInverter.unitCapacityAh}Ah ({selectedReportInverter.totalCapacityKwh.toFixed(2)} kWh) · Último SoC: {selectedReportInverter.currentSocPct}%
                    </Text>
                  )}
                </View>

                {/* 2. Fecha y Hora */}
                <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>FECHA DEL REPORTE (YYYY-MM-DD)</Text>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.semibold }]}
                      value={repDate}
                      onChangeText={setRepDate}
                      placeholder="2026-12-04"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>HORA (HH:MM)</Text>
                      <TouchableOpacity
                        onPress={() => {
                          const now = new Date();
                          setRepDate(getLocalDateKey(now));
                          setRepTime(formatTimeHHMM(now));
                        }}
                      >
                        <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: accentPrimary }}>Usar hora actual</Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.semibold }]}
                      value={repTime}
                      onChangeText={setRepTime}
                      placeholder="14:30"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                </View>

                {/* 3. Porcentaje de Carga SoC (%) */}
                <View style={[styles.socWell, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  <View style={{ flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>PORCENTAJE DE BATERÍA (SoC %)</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                        <TextInput
                          style={[
                            styles.socNumericInput,
                            styles.tabularText,
                            { backgroundColor: cardBg, borderColor: repPreviewTone.color, color: repPreviewTone.color },
                          ]}
                          value={repSocPct}
                          onChangeText={(t) => setRepSocPct(t.replace(/[^0-9.]/g, ''))}
                          keyboardType="numeric"
                          placeholder="100"
                          placeholderTextColor={textSecondary}
                        />
                        <Text style={{ fontFamily: F.extrabold, fontSize: 22, color: repPreviewTone.color }}>%</Text>
                        <View style={[styles.inlinePill, { backgroundColor: repPreviewTone.bgColor }]}>
                          <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: repPreviewTone.color }}>
                            {repPreviewTone.label}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {SOC_QUICK_PRESETS.map((pct) => (
                        <TouchableOpacity
                          key={pct}
                          onPress={() => setRepSocPct(String(pct))}
                          style={[
                            styles.quickPctChip,
                            {
                              backgroundColor: Number(repSocPct) === pct ? accentPrimary : cardBg,
                              borderColor: borderCol,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.tabularText,
                              {
                                fontFamily: F.bold,
                                fontSize: 11.5,
                                color: Number(repSocPct) === pct ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                              },
                            ]}
                          >
                            {pct}%
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={[styles.barTrack, { marginTop: 10, backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)' }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.max(2, Math.min(100, parsedRepSoc))}%`, backgroundColor: repPreviewTone.color },
                      ]}
                    />
                  </View>
                </View>

                {/* 4. Desglose Opcional por Módulos LP1600 en Paralelo */}
                {selectedReportInverter && (
                  <View style={[styles.modulePanel, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }}>
                          Desglosar módulos LP1600 individuales ({selectedReportInverter.batteryCount})
                        </Text>
                        <Text style={{ fontFamily: F.regular, fontSize: 11, color: textSecondary }}>
                          Opcional: reporta el % y voltaje de cada batería LP1600 conectada en paralelo al inversor Must.
                        </Text>
                      </View>
                      <Switch
                        value={repEnableModules}
                        onValueChange={handleToggleModulesBreakdown}
                        trackColor={{ false: borderCol, true: '#10B981' }}
                        thumbColor="#FFFFFF"
                      />
                    </View>

                    {repEnableModules && (
                      <View style={{ gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: borderCol }}>
                        {repModuleReadings.map((mod) => (
                          <View
                            key={mod.moduleIndex}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                          >
                            <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary, minWidth: 130 }}>
                              {mod.moduleLabel}
                            </Text>
                            <TextInput
                              style={[styles.miniInput, styles.tabularText, { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary }]}
                              value={String(mod.socPct)}
                              onChangeText={(t) => handleUpdateModuleSoc(mod.moduleIndex, t)}
                              keyboardType="numeric"
                              placeholder="% SoC"
                              placeholderTextColor={textSecondary}
                            />
                            <Text style={{ fontFamily: F.bold, fontSize: 12, color: textSecondary }}>%</Text>
                            <TextInput
                              style={[styles.miniInput, styles.tabularText, { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, width: 90 }]}
                              value={mod.voltageV !== undefined ? String(mod.voltageV) : ''}
                              onChangeText={(t) => handleUpdateModuleVoltage(mod.moduleIndex, t)}
                              keyboardType="numeric"
                              placeholder="Volt (V)"
                              placeholderTextColor={textSecondary}
                            />
                          </View>
                        ))}
                        <TouchableOpacity
                          onPress={handleApplyModulesAverage}
                          style={[styles.cardSecondaryBtn, { backgroundColor: cardBg, borderColor: accentPrimary, alignSelf: 'flex-start', marginTop: 4 }]}
                        >
                          <MaterialIcons name="calculate" size={15} color={accentPrimary} />
                          <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: accentPrimary }}>
                            Aplicar promedio de módulos al % Global
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}

                {/* 5. Voltaje DC, Modo del Inversor y Métricas Complementarias */}
                <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>VOLTAJE DC DEL BANCO (V)</Text>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                      value={repVoltageV}
                      onChangeText={(t) => setRepVoltageV(t.replace(/[^0-9.]/g, ''))}
                      keyboardType="numeric"
                      placeholder={selectedReportInverter?.systemVoltage === 24 ? '26.4' : '52.8'}
                      placeholderTextColor={textSecondary}
                    />
                    {selectedReportInverter && (
                      <Text style={{ fontFamily: F.regular, fontSize: 10.5, color: voltageCheck ? '#F59E0B' : textSecondary, marginTop: 4 }}>
                        {voltageCheck ||
                          `Rango LP1600 ${selectedReportInverter.systemVoltage}V: ${getExpectedVoltageRange(selectedReportInverter.systemVoltage).cutoffV}V corte – ${getExpectedVoltageRange(selectedReportInverter.systemVoltage).chargeV}V carga`}
                      </Text>
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>CARGA INVERSOR (%) / POTENCIA (W)</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TextInput
                        style={[styles.inputBox, styles.tabularText, { flex: 1, backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.medium }]}
                        value={repLoadPct}
                        onChangeText={(t) => setRepLoadPct(t.replace(/[^0-9.]/g, ''))}
                        keyboardType="numeric"
                        placeholder="% Carga"
                        placeholderTextColor={textSecondary}
                      />
                      <TextInput
                        style={[styles.inputBox, styles.tabularText, { flex: 1, backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.medium }]}
                        value={repPowerWatts}
                        onChangeText={(t) => setRepPowerWatts(t.replace(/[^0-9.]/g, ''))}
                        keyboardType="numeric"
                        placeholder="Watts"
                        placeholderTextColor={textSecondary}
                      />
                    </View>
                  </View>

                  <View style={{ width: isMobile ? '100%' : 120 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>CICLOS BMS</Text>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                      value={repCyclesCount}
                      onChangeText={(t) => setRepCyclesCount(t.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      placeholder="Ej. 142"
                      placeholderTextColor={textSecondary}
                    />
                  </View>

                  <View style={{ width: isMobile ? '100%' : 110 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>TEMP. BMS (°C)</Text>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.medium }]}
                      value={repTempC}
                      onChangeText={(t) => setRepTempC(t.replace(/[^0-9.-]/g, ''))}
                      keyboardType="numeric"
                      placeholder="28"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                </View>

                {/* Modo Operativo */}
                <View>
                  <Text style={[styles.formLabel, { color: textSecondary }]}>MODO ACTUAL DEL INVERSOR MUST</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                    {(Object.keys(CHARGE_MODE_META) as BatteryChargeMode[]).map((modeKey) => {
                      const meta = CHARGE_MODE_META[modeKey];
                      const active = repChargeMode === modeKey;
                      return (
                        <TouchableOpacity
                          key={modeKey}
                          onPress={() => setRepChargeMode(modeKey)}
                          style={[
                            styles.chipBtn,
                            {
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              backgroundColor: active ? meta.color : subSurfaceBg,
                              borderColor: active ? meta.color : borderCol,
                            },
                          ]}
                        >
                          <MaterialIcons name={meta.icon as any} size={14} color={active ? '#FFFFFF' : meta.color} />
                          <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: active ? '#FFFFFF' : textPrimary }}>
                            {meta.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* 6. Captura / Foto de pantalla del Inversor o BMS LP1600 */}
                <ImageUploader
                  label="Captura o Fotografía de la Pantalla del Inversor Must / BMS LP1600:"
                  imageUri={repEvidenceImg}
                  onImageChange={setRepEvidenceImg}
                  isDark={isDark}
                  folder="battery-reports"
                  compressOnWeb={true}
                  uploadButtonLabel="Subir Foto / Captura de Pantalla"
                  emptyLabel="Sin captura adjunta"
                />

                {/* 7. Observaciones */}
                <View>
                  <Text style={[styles.formLabel, { color: textSecondary }]}>OBSERVACIONES TÉCNICAS</Text>
                  <TextInput
                    style={[
                      styles.inputBox,
                      {
                        height: 70,
                        paddingVertical: 10,
                        backgroundColor: subSurfaceBg,
                        borderColor: borderCol,
                        color: textPrimary,
                        fontFamily: F.regular,
                        textAlignVertical: 'top',
                      },
                    ]}
                    value={repNotes}
                    onChangeText={setRepNotes}
                    multiline
                    placeholder="Ej: Lectura de cierre de turno, banco recuperando con paneles solares..."
                    placeholderTextColor={textSecondary}
                  />
                </View>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: borderCol }]}>
              <TouchableOpacity
                onPress={() => setShowReportModal(false)}
                style={[styles.cancelBtn, { borderColor: borderCol }]}
              >
                <Text style={{ fontFamily: F.semibold, color: textSecondary }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveReportSubmit}
                style={[styles.primaryActionBtn, { backgroundColor: '#10B981', paddingHorizontal: 18 }]}
              >
                <MaterialIcons name="save" size={17} color="#FFFFFF" />
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#FFFFFF' }}>
                  {editingReport ? 'Guardar Cambios' : 'Guardar Reporte (%)'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================================================================= */}
      {/* MODAL 2: REGISTRAR / EDITAR INVERSOR MUST + BANCO LP1600          */}
      {/* ================================================================= */}
      <Modal
        visible={showInverterModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInverterModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: borderCol, maxWidth: 680 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={[styles.kpiIconCircle, { backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : 'rgba(31,46,84,0.08)' }]}>
                  <MaterialCommunityIcons name="solar-power-variant" size={20} color={accentPrimary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.extrabold, fontSize: 16, color: textPrimary }}>
                    {editingInverter ? 'Editar Inversor Must & Banco LP1600' : 'Registrar Inversor Must + Baterías LP1600'}
                  </Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: textSecondary }}>
                    Modela el equipo inversor, tensión 24V/48V y cantidad de módulos LP1600 en paralelo.
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowInverterModal(false)}
                style={[styles.iconActionBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
              >
                <MaterialIcons name="close" size={18} color={textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 20, maxHeight: 540 }} showsVerticalScrollIndicator={false}>
              <View style={{ gap: 16 }}>
                {/* Identificación */}
                <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
                  <View style={{ flex: 2 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>NOMBRE DEL EQUIPO / SEDE *</Text>
                    <TextInput
                      style={[styles.inputBox, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.semibold }]}
                      value={invName}
                      onChangeText={setInvName}
                      placeholder="Ej: Inversor Must DataCenter - Rack 1"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>SERIAL</Text>
                    <TextInput
                      style={[styles.inputBox, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.medium }]}
                      value={invSerial}
                      onChangeText={setInvSerial}
                      placeholder="MUST-2026-001"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                </View>

                {/* Presets de Inversor Must */}
                <View>
                  <Text style={[styles.formLabel, { color: textSecondary }]}>MODELO DE INVERSOR MUST</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {MUST_INVERTER_PRESETS.map((preset) => {
                        const active = invModel === preset.model;
                        return (
                          <TouchableOpacity
                            key={preset.id}
                            onPress={() => {
                              setInvBrand(preset.brand);
                              setInvModel(preset.model);
                              setInvCapacityKw(String(preset.capacityKw));
                              const matchingBat = MUST_LP1600_PRESETS.find((b) => b.systemVoltage === preset.systemVoltage);
                              if (matchingBat) handleSelectBatteryPreset(matchingBat.id);
                            }}
                            style={[
                              styles.chipBtn,
                              {
                                backgroundColor: active ? accentPrimary : subSurfaceBg,
                                borderColor: active ? accentPrimary : borderCol,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontFamily: F.bold,
                                fontSize: 11.5,
                                color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary,
                              }}
                            >
                              {preset.brand} {preset.model}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>

                  <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12, marginTop: 10 }}>
                    <View style={{ flex: 2 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>MODELO EXACTO</Text>
                      <TextInput
                        style={[styles.inputBox, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.medium }]}
                        value={invModel}
                        onChangeText={setInvModel}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>POTENCIA (kW)</Text>
                      <TextInput
                        style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                        value={invCapacityKw}
                        onChangeText={(t) => setInvCapacityKw(t.replace(/[^0-9.]/g, ''))}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                </View>

                {/* Banco de Baterías Must LP1600 Rechargeable LiFePO4 */}
                <View style={[styles.socWell, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  <Text style={[styles.formLabel, { color: textSecondary }]}>
                    BATERÍA MUST LP1600 RECHARGEABLE LiFePO4
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {MUST_LP1600_PRESETS.map((bat) => {
                        const active = invBatPresetId === bat.id;
                        return (
                          <TouchableOpacity
                            key={bat.id}
                            onPress={() => handleSelectBatteryPreset(bat.id)}
                            style={[
                              styles.chipBtn,
                              {
                                backgroundColor: active ? '#10B981' : cardBg,
                                borderColor: active ? '#10B981' : borderCol,
                              },
                            ]}
                          >
                            <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: active ? '#FFFFFF' : textPrimary }}>
                              {bat.id.toUpperCase()} · {bat.nominalVoltageV}V {bat.unitCapacityAh}Ah
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>

                  <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 10, marginTop: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>SISTEMA (V)</Text>
                      <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                        {([48, 24] as InverterSystemVoltage[]).map((v) => {
                          const active = invSysVoltage === v;
                          return (
                            <TouchableOpacity
                              key={v}
                              onPress={() => {
                                setInvSysVoltage(v);
                                setInvNominalVoltage(v === 24 ? '25.6' : '51.2');
                              }}
                              style={[
                                styles.chipBtn,
                                {
                                  flex: 1,
                                  alignItems: 'center',
                                  backgroundColor: active ? accentPrimary : cardBg,
                                  borderColor: active ? accentPrimary : borderCol,
                                },
                              ]}
                            >
                              <Text style={{ fontFamily: F.bold, fontSize: 12, color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary }}>
                                {v}V ({v === 24 ? '25.6V' : '51.2V'})
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>MÓDULOS EN PARALELO</Text>
                      <TextInput
                        style={[styles.inputBox, styles.tabularText, { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                        value={invBatCount}
                        onChangeText={(t) => setInvBatCount(t.replace(/[^0-9]/g, ''))}
                        keyboardType="numeric"
                        placeholder="1"
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>CAPACIDAD C/U (Ah)</Text>
                      <TextInput
                        style={[styles.inputBox, styles.tabularText, { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                        value={invUnitAh}
                        onChangeText={(t) => setInvUnitAh(t.replace(/[^0-9.]/g, ''))}
                        keyboardType="numeric"
                        placeholder="200"
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: textSecondary }]}>VIDA ÚTIL (CICLOS)</Text>
                      <TextInput
                        style={[styles.inputBox, styles.tabularText, { backgroundColor: cardBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                        value={invRatedCycles}
                        onChangeText={(t) => setInvRatedCycles(t.replace(/[^0-9]/g, ''))}
                        keyboardType="numeric"
                        placeholder="6000"
                      />
                    </View>
                  </View>

                  <Text style={[styles.tabularText, { fontFamily: F.bold, fontSize: 12, color: '#10B981', marginTop: 10 }]}>
                    Energía total del banco: {computedBankCapacityKwh.toFixed(2)} kWh nominales ({invBatCount || 1} módulo(s) LP1600)
                  </Text>
                </View>

                {/* Umbrales de Alerta */}
                <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>ALERTA RESERVA BAJA (%)</Text>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                      value={invLowThreshold}
                      onChangeText={(t) => setInvLowThreshold(t.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>ALERTA CRÍTICA / BMS (%)</Text>
                    <TextInput
                      style={[styles.inputBox, styles.tabularText, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.bold }]}
                      value={invCritThreshold}
                      onChangeText={(t) => setInvCritThreshold(t.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1.5 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>UBICACIÓN FÍSICA</Text>
                    <TextInput
                      style={[styles.inputBox, { backgroundColor: subSurfaceBg, borderColor: borderCol, color: textPrimary, fontFamily: F.medium }]}
                      value={invLocation}
                      onChangeText={setInvLocation}
                      placeholder="Cuarto de Servidores / Oficina"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                </View>

                {/* Empresa y Departamento */}
                <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>EMPRESA</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {companies.map((c) => {
                          const active = invCompanyId === c.id;
                          return (
                            <TouchableOpacity
                              key={c.id}
                              onPress={() => setInvCompanyId(c.id)}
                              style={[
                                styles.chipBtn,
                                {
                                  backgroundColor: active ? accentPrimary : subSurfaceBg,
                                  borderColor: active ? accentPrimary : borderCol,
                                },
                              ]}
                            >
                              <Text style={{ fontFamily: F.bold, fontSize: 11, color: active ? (isDark ? '#09090B' : '#FFFFFF') : textPrimary }}>
                                {c.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: textSecondary }]}>DEPARTAMENTO</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {departments.map((d) => {
                          const active = invDeptId === d.id;
                          return (
                            <TouchableOpacity
                              key={d.id}
                              onPress={() => setInvDeptId(d.id)}
                              style={[
                                styles.chipBtn,
                                {
                                  backgroundColor: active ? '#10B981' : subSurfaceBg,
                                  borderColor: active ? '#10B981' : borderCol,
                                },
                              ]}
                            >
                              <Text style={{ fontFamily: F.bold, fontSize: 11, color: active ? '#FFFFFF' : textPrimary }}>
                                {d.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>
                </View>

                {/* Imagen opcional del rack/equipo */}
                <ImageUploader
                  label="Fotografía del Inversor / Rack de Baterías (Opcional):"
                  imageUri={invCustomImg}
                  onImageChange={setInvCustomImg}
                  isDark={isDark}
                  folder="inverters"
                  compressOnWeb={true}
                />
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: borderCol }]}>
              <TouchableOpacity
                onPress={() => setShowInverterModal(false)}
                style={[styles.cancelBtn, { borderColor: borderCol }]}
              >
                <Text style={{ fontFamily: F.semibold, color: textSecondary }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveInverterSubmit}
                style={[styles.primaryActionBtn, { backgroundColor: accentPrimary, paddingHorizontal: 18 }]}
              >
                <MaterialIcons name="save" size={17} color={isDark ? '#09090B' : '#FFFFFF'} />
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: isDark ? '#09090B' : '#FFFFFF' }}>
                  {editingInverter ? 'Guardar Cambios' : 'Registrar Inversor'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================================================================= */}
      {/* MODAL 3: ZOOM DE CAPTURA DEL INVERSOR / BMS LP1600                */}
      {/* ================================================================= */}
      <Modal
        visible={Boolean(previewEvidenceReport)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewEvidenceReport(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: borderCol, maxWidth: 760 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.extrabold, fontSize: 15.5, color: textPrimary }}>
                  Captura del Inversor / BMS — {previewEvidenceReport?.socPct.toFixed(0)}% SoC
                </Text>
                <Text style={[styles.tabularText, { fontFamily: F.regular, fontSize: 11.5, color: textSecondary }]}>
                  {previewEvidenceReport?.inverterName || 'Inversor Must'} · {previewEvidenceReport?.reportDate} · Por {previewEvidenceReport?.reportedByName || 'Operador'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setPreviewEvidenceReport(null)}
                style={[styles.iconActionBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
              >
                <MaterialIcons name="close" size={18} color={textPrimary} />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 16, alignItems: 'center', justifyContent: 'center', minHeight: 220, backgroundColor: isDark ? '#061722' : '#F1F5F9' }}>
              {previewEvidenceReport?.evidenceImageUrl ? (
                <SafeMediaImage
                  uri={resolveMediaUri(previewEvidenceReport.evidenceImageUrl)}
                  style={{ width: '100%', height: 420, borderRadius: 10 }}
                  resizeMode="contain"
                  fallback={
                    <View style={{ alignItems: 'center', gap: 8, padding: 24 }}>
                      <MaterialIcons name="broken-image" size={44} color={textSecondary} />
                      <Text style={{ fontFamily: F.bold, fontSize: 13, color: textPrimary }}>
                        Captura no disponible en el almacenamiento actual
                      </Text>
                      <Text style={{ fontFamily: F.regular, fontSize: 11.5, color: textSecondary, textAlign: 'center' }}>
                        La imagen adjunta a este reporte no se encuentra en la ruta de medios configurada.
                      </Text>
                    </View>
                  }
                />
              ) : null}
            </View>
            {previewEvidenceReport?.notes ? (
              <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: borderCol }}>
                <Text style={{ fontFamily: F.medium, fontSize: 12, color: textSecondary }}>
                  Observación: {previewEvidenceReport.notes}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* ================================================================= */}
      {/* MODAL 4: CONFIRMAR ELIMINACIÓN DE INVERSOR O REPORTE              */}
      {/* ================================================================= */}
      <Modal
        visible={Boolean(inverterToDelete || reportToDelete)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setInverterToDelete(null);
          setReportToDelete(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: '#EF4444', maxWidth: 460 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: borderCol }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={[styles.kpiIconCircle, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
                  <MaterialIcons name="warning" size={20} color="#EF4444" />
                </View>
                <Text style={{ fontFamily: F.extrabold, fontSize: 15.5, color: textPrimary }}>
                  {inverterToDelete ? 'Eliminar Inversor Must' : 'Eliminar Reporte de Batería'}
                </Text>
              </View>
            </View>
            <View style={{ padding: 18 }}>
              <Text style={{ fontFamily: F.regular, fontSize: 13, color: textSecondary, lineHeight: 20 }}>
                {inverterToDelete
                  ? `¿Confirmas eliminar "${inverterToDelete.name}" junto con todos sus reportes históricos de batería LP1600?`
                  : `¿Confirmas eliminar el reporte de ${reportToDelete?.socPct.toFixed(0)}% del ${reportToDelete?.reportDate}?`}
              </Text>
            </View>
            <View style={[styles.modalFooter, { borderTopColor: borderCol }]}>
              <TouchableOpacity
                onPress={() => {
                  setInverterToDelete(null);
                  setReportToDelete(null);
                }}
                style={[styles.cancelBtn, { borderColor: borderCol }]}
              >
                <Text style={{ fontFamily: F.semibold, color: textSecondary }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  if (inverterToDelete) {
                    const name = inverterToDelete.name;
                    await onDeleteInverter(inverterToDelete.id);
                    setInverterToDelete(null);
                    onNotify?.('Inversor Eliminado', `Se eliminó "${name}" y sus reportes asociados.`);
                  } else if (reportToDelete) {
                    await onDeleteBatteryReport(reportToDelete.id);
                    setReportToDelete(null);
                    onNotify?.('Reporte Eliminado', 'La lectura de batería fue eliminada del historial.');
                  }
                }}
                style={[styles.primaryActionBtn, { backgroundColor: '#EF4444' }]}
              >
                <MaterialIcons name="delete" size={16} color="#FFFFFF" />
                <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: '#FFFFFF' }}>Eliminar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    minHeight: 40,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    minHeight: 40,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  kpiTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiLabel: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    flex: 1,
  },
  kpiIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontFamily: F.extrabold,
    fontSize: 22,
  },
  kpiSub: {
    fontFamily: F.medium,
    fontSize: 11.5,
  },
  panelCard: {
    borderRadius: 16,
    borderWidth: 1,
  },
  subTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 260,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inverterCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  invThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  inlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  microTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  socWell: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  socBigPct: {
    fontFamily: F.extrabold,
    fontSize: 30,
    lineHeight: 34,
  },
  barTrack: {
    width: '100%',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
  moduleChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  evidenceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  cardPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    minHeight: 38,
  },
  cardSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 38,
  },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  thCell: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  tableDataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  miniBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  captureThumbBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  chartSurface: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  trendColTrack: {
    width: 24,
    height: 120,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  trendColBar: {
    width: '100%',
    borderRadius: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  formLabel: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  inputBox: {
    height: 42,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    marginTop: 5,
  },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  socNumericInput: {
    width: 96,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    textAlign: 'center',
    fontFamily: F.extrabold,
    fontSize: 22,
  },
  quickPctChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  modulePanel: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  miniInput: {
    width: 72,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontFamily: F.bold,
    fontSize: 13,
    textAlign: 'center',
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
});
