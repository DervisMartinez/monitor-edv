import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import {
  ATTENDANCE_STATUSES,
  combineDateAndTimeToIso,
  formatProgramScheduleLabel,
  formatReceptionDateLabel,
  formatTimeHHMM,
  getEntryHeadcount,
  getLocalDateKey,
  normalizeDniValue,
  VISIT_CATEGORIES,
  VISIT_CATEGORY_MAP,
} from '../../../constants/reception';
import {
  buildReceptionCsv,
  computeReceptionAnalytics,
  filterReceptionEntriesByPeriod,
  ReceptionPeriodKey,
} from '../../../domain/analytics/receptionAnalytics';
import { Department } from '../../../domain/entities/Generator';
import {
  AttendanceStatus,
  ProgramGuestMember,
  RadioProgram,
  ReceptionEntry,
  VisitCategory,
} from '../../../domain/entities/Reception';
import { resolveMediaUri } from '../../../services/localMediaService';
import { getResponsiveColumns, getWebGridStyle, tableColStyle } from '../../utils/webLayout';
import { printStandaloneHtml, resolveAssetAsDataUri } from '../../utils/webPrint';
import { ImageUploader } from './ImageUploader';
import { generateReceptionReportHTML } from './receptionPrintTemplate';
import { ResponsiveTableScroll } from './ResponsiveTableScroll';
import { SafeMediaImage } from './SafeMediaImage';

const EDV_LOGO_ASSET = require('../../../../assets/images/EMPRESASDELVALLE-AZUL.png');
const RECEPTION_PRINT_IFRAME_ID = 'edv-reception-print-iframe';

interface ReceptionSectionProps {
  entries: ReceptionEntry[];
  radioPrograms: RadioProgram[];
  departments: Department[];
  currentUser?: {
    id: string;
    email: string;
    fullName: string;
    role: string;
  } | null;
  onAddEntry: (
    entry: Omit<ReceptionEntry, 'id' | 'createdAt'>
  ) => Promise<ReceptionEntry>;
  onUpdateEntry: (id: string, updates: Partial<ReceptionEntry>) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  isDark: boolean;
  colors: {
    primary: string;
    onSurface: string;
    onSurfaceVariant: string;
    surface: string;
  };
  onNotify: (title: string, msg: string) => void;
}

type ReceptionSubTab = 'logbook' | 'metrics';

interface GuestDraftRow {
  id: string;
  fullName: string;
  dni: string;
  roleOrTopic: string;
}

const F = {
  regular: 'Montserrat_400Regular',
  medium: 'Montserrat_500Medium',
  semibold: 'Montserrat_600SemiBold',
  bold: 'Montserrat_700Bold',
  extrabold: 'Montserrat_800ExtraBold',
};

const PERIOD_OPTIONS: { id: ReceptionPeriodKey; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: '7d', label: 'Últimos 7 días' },
  { id: '30d', label: 'Últimos 30 días' },
  { id: 'month', label: 'Este Mes' },
  { id: 'all', label: 'Todo el Historial' },
];

const createBlankGuestRow = (seed?: number): GuestDraftRow => ({
  id: `guest-${Date.now()}-${seed ?? Math.floor(Math.random() * 10000)}`,
  fullName: '',
  dni: '',
  roleOrTopic: '',
});

const getNowHHMM = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

export const ReceptionSection: React.FC<ReceptionSectionProps> = ({
  entries,
  radioPrograms,
  departments,
  currentUser,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  isDark,
  colors,
  onNotify,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const isMobile = windowWidth < 768;

  const cardBg = isDark ? '#111114' : '#FFFFFF';
  const inputBg = isDark ? '#18181D' : '#F8FAFC';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const primaryTextOnBtn = isDark ? '#09090B' : '#FFFFFF';

  const activePrograms = useMemo(
    () =>
      radioPrograms
        .filter((p) => p.isActive !== false)
        .sort((a, b) =>
          (a.startTime || a.scheduleLabel || a.name).localeCompare(
            b.startTime || b.scheduleLabel || b.name
          )
        ),
    [radioPrograms]
  );

  const [subTab, setSubTab] = useState<ReceptionSubTab>('logbook');
  const [period, setPeriod] = useState<ReceptionPeriodKey>('all');
  const [categoryFilter, setCategoryFilter] = useState<VisitCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<AttendanceStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Form Visibility & Editing State
  const [isFormOpen, setIsFormOpen] = useState(true);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  // Form Fields
  const [visitCategory, setVisitCategory] = useState<VisitCategory>('invitado_programa');
  const [visitorFullName, setVisitorFullName] = useState('');
  const [visitorDni, setVisitorDni] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [entryDate, setEntryDate] = useState(getLocalDateKey());
  const [entryTime, setEntryTime] = useState(getNowHHMM());
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>('en_espera');
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    activePrograms[0]?.id || ''
  );
  const [customProgramName, setCustomProgramName] = useState('');
  const [useCustomProgram, setUseCustomProgram] = useState(false);
  const [programGuests, setProgramGuests] = useState<GuestDraftRow[]>([
    createBlankGuestRow(1),
  ]);
  const [visitReasonDetail, setVisitReasonDetail] = useState('');
  const [targetDepartmentName, setTargetDepartmentName] = useState('');
  const [hostPerson, setHostPerson] = useState('');
  const [evidenceImageUrl, setEvidenceImageUrl] = useState('');
  const [notes, setNotes] = useState('');

  const activeCategoryMeta = VISIT_CATEGORY_MAP[visitCategory] || VISIT_CATEGORY_MAP.otro;
  const effectiveManualProgram = activePrograms.length === 0 || useCustomProgram;

  // Filtered Entries & Live Analytics
  const periodEntries = useMemo(
    () => filterReceptionEntriesByPeriod(entries, period),
    [entries, period]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodEntries.filter((entry) => {
      if (categoryFilter !== 'all' && entry.visitCategory !== categoryFilter) return false;
      if (statusFilter !== 'all' && entry.attendanceStatus !== statusFilter) return false;
      if (!q) return true;

      const guestsStr = Array.isArray(entry.programGuests)
        ? entry.programGuests.map((g) => `${g.fullName} ${g.dni || ''}`).join(' ')
        : '';
      const haystack = [
        entry.visitorFullName,
        entry.visitorDni,
        entry.visitorPhone,
        entry.programName,
        entry.visitReasonDetail,
        entry.targetDepartmentName,
        entry.hostPerson,
        entry.notes,
        guestsStr,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [periodEntries, categoryFilter, statusFilter, searchQuery]);

  const analytics = useMemo(
    () => computeReceptionAnalytics(periodEntries),
    [periodEntries]
  );

  const kpiCols = getResponsiveColumns(windowWidth, {
    mobile: 1,
    tablet: 2,
    desktop: 4,
    tabletBreakpoint: 680,
    desktopBreakpoint: 1180,
  });
  const twoCols = getResponsiveColumns(windowWidth, {
    mobile: 1,
    tablet: 2,
    desktop: 2,
    tabletBreakpoint: 760,
    desktopBreakpoint: 1180,
  });
  const fieldCols = getResponsiveColumns(windowWidth, {
    mobile: 1,
    tablet: 2,
    desktop: 3,
    tabletBreakpoint: 720,
    desktopBreakpoint: 1200,
  });

  const resetForm = (keepCategory?: VisitCategory) => {
    setEditingEntryId(null);
    setFormError(null);
    setVisitCategory(keepCategory || 'invitado_programa');
    setVisitorFullName('');
    setVisitorDni('');
    setVisitorPhone('');
    setEntryDate(getLocalDateKey());
    setEntryTime(getNowHHMM());
    setAttendanceStatus('en_espera');
    setSelectedProgramId(activePrograms[0]?.id || '');
    setCustomProgramName('');
    setUseCustomProgram(false);
    setProgramGuests([createBlankGuestRow(1)]);
    setVisitReasonDetail('');
    setTargetDepartmentName('');
    setHostPerson('');
    setEvidenceImageUrl('');
    setNotes('');
  };

  const handleSelectCategory = (nextCat: VisitCategory) => {
    setVisitCategory(nextCat);
    setFormError(null);
    const meta = VISIT_CATEGORY_MAP[nextCat];
    if (!editingEntryId) {
      setTargetDepartmentName(meta.defaultDepartment);
    }
  };

  const handleAddGuestRow = () => {
    setProgramGuests((prev) => [...prev, createBlankGuestRow(prev.length + 1)]);
  };

  const handleUpdateGuestRow = (
    idx: number,
    field: 'fullName' | 'dni' | 'roleOrTopic',
    value: string
  ) => {
    setProgramGuests((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
    if (idx === 0 && field === 'fullName') {
      setVisitorFullName(value);
    }
    if (idx === 0 && field === 'dni' && !visitorDni.trim()) {
      setVisitorDni(value);
    }
  };

  const handleRemoveGuestRow = (idx: number) => {
    setProgramGuests((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== idx);
      if (idx === 0 && next[0]) {
        setVisitorFullName(next[0].fullName);
      }
      return next;
    });
  };

  const startEditEntry = (entry: ReceptionEntry) => {
    setEditingEntryId(entry.id);
    setFormError(null);
    setVisitCategory(entry.visitCategory);
    setVisitorFullName(entry.visitorFullName);
    setVisitorDni(entry.visitorDni || '');
    setVisitorPhone(entry.visitorPhone || '');
    setEntryDate(entry.entryDate || getLocalDateKey(entry.entryAt));
    setEntryTime(formatTimeHHMM(entry.entryAt));
    setAttendanceStatus(entry.attendanceStatus);

    if (entry.programId && radioPrograms.some((p) => p.id === entry.programId)) {
      setSelectedProgramId(entry.programId);
      setUseCustomProgram(false);
      setCustomProgramName('');
    } else if (entry.programName) {
      setUseCustomProgram(true);
      setCustomProgramName(entry.programName);
    } else {
      setUseCustomProgram(false);
      setSelectedProgramId(activePrograms[0]?.id || '');
      setCustomProgramName('');
    }

    if (Array.isArray(entry.programGuests) && entry.programGuests.length > 0) {
      setProgramGuests(
        entry.programGuests.map((g, idx) => ({
          id: g.id || `guest-${idx}-${Date.now()}`,
          fullName: g.fullName || '',
          dni: g.dni || '',
          roleOrTopic: g.roleOrTopic || '',
        }))
      );
    } else {
      setProgramGuests([
        {
          id: `guest-0-${Date.now()}`,
          fullName: entry.visitorFullName,
          dni: entry.visitorDni || '',
          roleOrTopic: '',
        },
      ]);
    }

    setVisitReasonDetail(entry.visitReasonDetail || '');
    setTargetDepartmentName(entry.targetDepartmentName || '');
    setHostPerson(entry.hostPerson || '');
    setEvidenceImageUrl(entry.evidenceImageUrl || '');
    setNotes(entry.notes || '');
    setIsFormOpen(true);
    setSubTab('logbook');
  };

  const handleSaveEntry = async () => {
    setFormError(null);

    const isProgramGuest = visitCategory === 'invitado_programa';
    const cleanedGuests: ProgramGuestMember[] = isProgramGuest
      ? programGuests
          .map((g) => ({
            id: g.id,
            fullName: g.fullName.trim(),
            dni: normalizeDniValue(g.dni) || undefined,
            roleOrTopic: g.roleOrTopic.trim() || undefined,
          }))
          .filter((g) => g.fullName.length > 0)
      : [];

    const resolvedPrimaryName = isProgramGuest
      ? (visitorFullName.trim() || cleanedGuests[0]?.fullName || '').trim()
      : visitorFullName.trim();

    if (!resolvedPrimaryName || resolvedPrimaryName.length < 3) {
      const msg = isProgramGuest
        ? 'Ingresa al menos el nombre y apellido del invitado principal del programa.'
        : 'Ingresa el nombre y apellido del visitante.';
      setFormError(msg);
      onNotify('Campo Obligatorio', msg);
      return;
    }

    const cleanDni = normalizeDniValue(visitorDni || cleanedGuests[0]?.dni);
    if (activeCategoryMeta.requiresDni && cleanDni.length < 5) {
      const msg = `La Cédula de Identidad es obligatoria para "${activeCategoryMeta.shortLabel}".`;
      setFormError(msg);
      onNotify('Cédula Requerida', msg);
      return;
    }

    let resolvedProgramId: string | undefined;
    let resolvedProgramName: string | undefined;
    let resolvedProgDeptName: string | undefined;

    if (isProgramGuest) {
      if (effectiveManualProgram) {
        resolvedProgramName = customProgramName.trim();
        if (!resolvedProgramName) {
          const msg = 'Escribe el nombre del programa de radio al que fue invitado.';
          setFormError(msg);
          onNotify('Programa Requerido', msg);
          return;
        }
      } else {
        const chosenId = selectedProgramId || activePrograms[0]?.id;
        const progObj = activePrograms.find((p) => p.id === chosenId) || activePrograms[0];
        resolvedProgramId = progObj?.id;
        resolvedProgramName = progObj?.name || customProgramName.trim();
        resolvedProgDeptName = progObj?.departmentName || progObj?.stationName;
        if (!resolvedProgramName) {
          const msg = 'Selecciona un programa de la parrilla o escríbelo manualmente.';
          setFormError(msg);
          onNotify('Programa Requerido', msg);
          return;
        }
      }

      if (cleanedGuests.length === 0) {
        cleanedGuests.push({
          id: `guest-1-${Date.now()}`,
          fullName: resolvedPrimaryName,
          dni: cleanDni || undefined,
        });
      }
    }

    if (
      (visitCategory === 'visita_general' || visitCategory === 'otro') &&
      !visitReasonDetail.trim() &&
      !notes.trim()
    ) {
      const msg = 'Describe brevemente el motivo de la visita externa.';
      setFormError(msg);
      onNotify('Motivo Requerido', msg);
      return;
    }

    const resolvedEntryAt = combineDateAndTimeToIso(entryDate, entryTime);
    const resolvedDeptText =
      targetDepartmentName.trim() ||
      resolvedProgDeptName ||
      activeCategoryMeta.defaultDepartment;
    const matchedDept = departments.find(
      (d) => d.name.toLowerCase() === resolvedDeptText.toLowerCase()
    );

    const payload: Omit<ReceptionEntry, 'id' | 'createdAt'> = {
      visitCategory,
      visitorFullName: resolvedPrimaryName,
      visitorDni: cleanDni || undefined,
      visitorPhone: visitorPhone.trim() || undefined,
      programId: resolvedProgramId,
      programName: resolvedProgramName,
      guestCount: isProgramGuest ? Math.max(1, cleanedGuests.length) : 1,
      programGuests: isProgramGuest ? cleanedGuests : undefined,
      visitReasonDetail: visitReasonDetail.trim() || undefined,
      targetDepartmentId: matchedDept?.id,
      targetDepartmentName: resolvedDeptText,
      hostPerson: hostPerson.trim() || undefined,
      entryDate: entryDate || getLocalDateKey(resolvedEntryAt),
      entryAt: resolvedEntryAt,
      attendanceStatus,
      attended: attendanceStatus === 'atendido',
      evidenceImageUrl: evidenceImageUrl.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    setIsSaving(true);
    try {
      if (editingEntryId) {
        await onUpdateEntry(editingEntryId, payload);
        onNotify(
          'Registro Actualizado',
          `Se actualizó la entrada de ${resolvedPrimaryName}.`
        );
      } else {
        await onAddEntry(payload);
        onNotify(
          'Ingreso Registrado',
          isProgramGuest
            ? `Registrado${cleanedGuests.length > 1 ? `s ${cleanedGuests.length} invitados` : ` ${resolvedPrimaryName}`} para ${resolvedProgramName}.`
            : `Registrado ingreso de ${resolvedPrimaryName}.`
        );
      }
      resetForm(visitCategory);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAttendance = async (
    entry: ReceptionEntry,
    nextStatus: AttendanceStatus
  ) => {
    await onUpdateEntry(entry.id, {
      attendanceStatus: nextStatus,
      attended: nextStatus === 'atendido',
    });
  };

  const handleMarkExitNow = async (entry: ReceptionEntry) => {
    await onUpdateEntry(entry.id, {
      exitAt: new Date().toISOString(),
    });
    onNotify('Salida Registrada', `Se registró la salida de ${entry.visitorFullName}.`);
  };

  const confirmDeleteEntry = (entry: ReceptionEntry) => {
    const runDelete = () => {
      onDeleteEntry(entry.id).catch(() => {});
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(`¿Eliminar el registro de recepción de ${entry.visitorFullName}?`)) {
        runDelete();
      }
      return;
    }
    Alert.alert(
      'Eliminar Registro',
      `¿Eliminar el registro de recepción de ${entry.visitorFullName}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: runDelete },
      ]
    );
  };

  const handleExportCsv = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const csv = buildReceptionCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edv-recepcion-${getLocalDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = async () => {
    if (Platform.OS !== 'web') return;
    setIsPrinting(true);
    try {
      const logoSrc = await resolveAssetAsDataUri(EDV_LOGO_ASSET);
      const periodLabel = PERIOD_OPTIONS.find((p) => p.id === period)?.label || 'Historial';
      const categoryLabel =
        categoryFilter === 'all'
          ? 'Todas las categorías'
          : VISIT_CATEGORY_MAP[categoryFilter]?.shortLabel || categoryFilter;
      const html = generateReceptionReportHTML({
        entries: filteredEntries,
        analytics,
        periodLabel,
        categoryLabel,
        logoSrc,
        reportCode: `EDV-REC-${getLocalDateKey().replace(/-/g, '')}`,
        generatedBy: currentUser?.fullName || currentUser?.email || 'Recepción EDV',
      });
      printStandaloneHtml({
        iframeId: RECEPTION_PRINT_IFRAME_ID,
        html,
        documentTitle: `EDV-Recepcion-${getLocalDateKey()}`,
      });
    } finally {
      setIsPrinting(false);
    }
  };

  const maxCategoryCount = useMemo(
    () => Math.max(1, ...analytics.categoryBreakdown.map((c) => c.entriesCount)),
    [analytics]
  );

  const maxHourlyCount = useMemo(
    () => Math.max(1, ...analytics.hourlyDistribution.map((h) => h.entriesCount)),
    [analytics]
  );

  return (
    <View style={{ gap: 18, width: '100%' }}>
      {/* HEADER Y ACCIONES */}
      <View
        style={{
          flexDirection: windowWidth < 1180 ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: windowWidth < 1180 ? 'flex-start' : 'center',
          gap: 12,
          width: '100%',
        }}
      >
        <View style={{ flex: windowWidth < 1180 ? undefined : 1, minWidth: 0, width: windowWidth < 1180 ? '100%' : undefined }}>
          <Text
            style={{
              fontFamily: F.extrabold,
              color: textPrimary,
              fontSize: isMobile ? 20 : 24,
            }}
          >
            Asistencia y Recepción de Visitantes
          </Text>
          <Text
            style={{
              fontFamily: F.medium,
              color: textSecondary,
              fontSize: 13,
              marginTop: 2,
            }}
          >
            Control de ingresos externos, invitados por programa radial, servicios colectivos y documentos extraviados.
          </Text>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              {
                backgroundColor: isFormOpen && !editingEntryId ? inputBg : colors.primary,
                borderColor: colors.primary,
                borderWidth: 1,
              },
            ]}
            onPress={() => {
              if (editingEntryId) {
                resetForm();
                setIsFormOpen(true);
              } else {
                setIsFormOpen((prev) => !prev);
              }
              setSubTab('logbook');
            }}
          >
            <MaterialIcons
              name={isFormOpen && !editingEntryId ? 'expand-less' : 'person-add'}
              size={16}
              color={isFormOpen && !editingEntryId ? textPrimary : primaryTextOnBtn}
            />
            <Text
              style={{
                fontFamily: F.bold,
                fontSize: 12,
                color: isFormOpen && !editingEntryId ? textPrimary : primaryTextOnBtn,
              }}
            >
              {isFormOpen && !editingEntryId ? 'Ocultar Formulario' : 'Registrar Ingreso'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: inputBg, borderColor: borderCol, borderWidth: 1 }]}
            onPress={handleExportCsv}
          >
            <MaterialIcons name="download" size={16} color={textPrimary} />
            <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textPrimary }}>
              CSV
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: inputBg, borderColor: borderCol, borderWidth: 1 }]}
            onPress={handlePrintPdf}
            disabled={isPrinting}
          >
            <MaterialIcons name="print" size={16} color={textPrimary} />
            <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textPrimary }}>
              {isPrinting ? 'Preparando...' : 'Imprimir PDF'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* FILTRO DE PERÍODO + SUB-PESTAÑAS */}
      <View
        style={[
          styles.toolbarCard,
          { backgroundColor: cardBg, borderColor: borderCol, width: '100%' },
        ]}
      >
        <View
          style={{
            flexDirection: windowWidth < 1300 ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: windowWidth < 1300 ? 'flex-start' : 'center',
            gap: 10,
            width: '100%',
          }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(
              [
                { id: 'logbook', label: 'Registro y Bitácora', icon: 'fact-check' },
                { id: 'metrics', label: 'Métricas y Estadísticas', icon: 'insights' },
              ] as const
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[
                    styles.subTabBtn,
                    {
                      backgroundColor: active ? colors.primary : inputBg,
                      borderColor: active ? colors.primary : borderCol,
                    },
                  ]}
                  onPress={() => setSubTab(t.id)}
                >
                  <MaterialIcons
                    name={t.icon}
                    size={15}
                    color={active ? primaryTextOnBtn : textSecondary}
                  />
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.semibold,
                      fontSize: 12,
                      color: active ? primaryTextOnBtn : textPrimary,
                    }}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {PERIOD_OPTIONS.map((p) => {
              const active = period === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[
                    styles.periodChip,
                    {
                      backgroundColor: active
                        ? isDark
                          ? 'rgba(56,189,248,0.18)'
                          : 'rgba(37,99,235,0.12)'
                        : inputBg,
                      borderColor: active ? colors.primary : borderCol,
                    },
                  ]}
                  onPress={() => setPeriod(p.id)}
                >
                  <Text
                    style={{
                      fontFamily: active ? F.bold : F.medium,
                      fontSize: 11,
                      color: active ? colors.primary : textSecondary,
                    }}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* KPI STRIP */}
      <View style={getWebGridStyle(kpiCols, 12)}>
        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%', minWidth: 0 }]}>
          <View style={styles.kpiHeadRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>INGRESOS DEL PERÍODO</Text>
            <MaterialIcons name="groups" size={18} color="#2563EB" />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>
            {analytics.totalEntries} visitas
          </Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>
            {analytics.totalVisitorsHeadcount} personas · Hoy: {analytics.todayEntriesCount} ({analytics.todayHeadcount} pers.)
          </Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%', minWidth: 0 }]}>
          <View style={styles.kpiHeadRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>TASA DE ATENCIÓN</Text>
            <MaterialIcons name="check-circle" size={18} color="#10B981" />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>
            {analytics.attendanceRatePct}% atendidos
          </Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>
            {analytics.attendedCount} Atend. · {analytics.pendingCount} Espera · {analytics.notAttendedCount} No Atend.
          </Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%', minWidth: 0 }]}>
          <View style={styles.kpiHeadRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>INVITADOS EN PROGRAMAS</Text>
            <MaterialIcons name="mic" size={18} color="#0EA5E9" />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>
            {analytics.programGuestsTotalPeople} invitados
          </Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>
            {analytics.programGuestEntriesCount} programas · {analytics.multiGuestProgramEntriesCount} grupales
          </Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%', minWidth: 0 }]}>
          <View style={styles.kpiHeadRow}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>PRENSA RADIO AMÉRICA</Text>
            <MaterialIcons name="campaign" size={18} color="#0D9488" />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>
            {analytics.collectiveServicesCount + analytics.lostDocumentsCount} trámites
          </Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>
            {analytics.collectiveServicesCount} Serv. Colectivos · {analytics.lostDocumentsCount} Docs Extraviados
          </Text>
        </View>
      </View>

      {/* ============================================================ */}
      {/* SUB-TAB 1: REGISTRO Y BITÁCORA */}
      {/* ============================================================ */}
      {subTab === 'logbook' && (
        <View style={{ gap: 16, width: '100%' }}>
          {isFormOpen && (
            <View
              style={[
                styles.formCard,
                {
                  backgroundColor: cardBg,
                  borderColor: editingEntryId ? '#F59E0B' : borderCol,
                  width: '100%',
                },
              ]}
            >
              <View
                style={{
                  flexDirection: isMobile ? 'column' : 'row',
                  justifyContent: 'space-between',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: 8,
                  marginBottom: 14,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MaterialIcons
                    name={editingEntryId ? 'edit-note' : 'how-to-reg'}
                    size={22}
                    color={editingEntryId ? '#F59E0B' : colors.primary}
                  />
                  <Text style={{ fontFamily: F.bold, fontSize: 16, color: textPrimary }}>
                    {editingEntryId
                      ? 'Editar Registro de Visitante Externo'
                      : 'Nuevo Registro de Entrada (Personal Externo)'}
                  </Text>
                </View>

                {editingEntryId && (
                  <TouchableOpacity
                    style={[styles.smallBtn, { backgroundColor: inputBg, borderColor: borderCol }]}
                    onPress={() => resetForm()}
                  >
                    <MaterialIcons name="close" size={14} color={textPrimary} />
                    <Text style={{ fontFamily: F.bold, fontSize: 11, color: textPrimary }}>
                      Cancelar Edición
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {formError && (
                <View style={styles.errorBanner}>
                  <MaterialIcons name="error-outline" size={16} color="#EF4444" />
                  <Text style={{ fontFamily: F.semibold, fontSize: 12, color: '#EF4444', flex: 1 }}>
                    {formError}
                  </Text>
                </View>
              )}

              {/* Paso 1: Selección de Motivo */}
              <Text style={[styles.sectionLabel, { color: textSecondary }]}>
                1. MOTIVO PRINCIPAL DE LA VISITA *
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {VISIT_CATEGORIES.map((cat) => {
                  const selected = visitCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.categoryCardBtn,
                        {
                          backgroundColor: selected ? cat.bgTint : inputBg,
                          borderColor: selected ? cat.accentHex : borderCol,
                          borderWidth: selected ? 1.5 : 1,
                        },
                      ]}
                      onPress={() => handleSelectCategory(cat.id)}
                    >
                      <MaterialIcons
                        name={cat.iconName}
                        size={17}
                        color={selected ? cat.accentHex : textSecondary}
                      />
                      <Text
                        style={{
                          fontFamily: selected ? F.bold : F.semibold,
                          fontSize: 12,
                          color: selected ? cat.accentHex : textPrimary,
                        }}
                      >
                        {cat.shortLabel}
                      </Text>
                      {cat.requiresDni && (
                        <View style={[styles.reqTag, { backgroundColor: 'rgba(217,119,6,0.16)' }]}>
                          <Text style={{ fontFamily: F.bold, fontSize: 9, color: '#D97706' }}>
                            C.I. OBLIG.
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View
                style={{
                  backgroundColor: activeCategoryMeta.bgTint,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  marginBottom: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <MaterialIcons
                  name={activeCategoryMeta.iconName}
                  size={16}
                  color={activeCategoryMeta.accentHex}
                />
                <Text style={{ fontFamily: F.medium, fontSize: 12, color: textPrimary, flex: 1 }}>
                  {activeCategoryMeta.description}
                </Text>
              </View>

              {/* Paso 2: Datos del Visitante y Horario */}
              <Text style={[styles.sectionLabel, { color: textSecondary }]}>
                2. IDENTIFICACIÓN Y HORA DE INGRESO
              </Text>
              <View style={[getWebGridStyle(fieldCols, 12), { marginBottom: 14 }]}>
                <View style={{ width: '100%', minWidth: 0 }}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    {visitCategory === 'invitado_programa'
                      ? 'Invitado Principal (Nombre y Apellido) *'
                      : 'Nombre y Apellido *'}
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol }]}
                    value={visitorFullName}
                    onChangeText={(txt) => {
                      setVisitorFullName(txt);
                      if (visitCategory === 'invitado_programa') {
                        setProgramGuests((prev) =>
                          prev.map((g, i) => (i === 0 ? { ...g, fullName: txt } : g))
                        );
                      }
                    }}
                    placeholder="Ej: María Fernanda Rojas"
                    placeholderTextColor={textSecondary}
                  />
                </View>

                <View style={{ width: '100%', minWidth: 0 }}>
                  <Text style={[styles.fieldLabel, { color: activeCategoryMeta.requiresDni ? '#D97706' : textSecondary }]}>
                    {activeCategoryMeta.requiresDni
                      ? 'Cédula de Identidad (Obligatoria) *'
                      : 'Cédula de Identidad (Opcional)'}
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: inputBg,
                        color: textPrimary,
                        borderColor: activeCategoryMeta.requiresDni ? '#D97706' : borderCol,
                        fontVariant: ['tabular-nums'],
                      },
                    ]}
                    value={visitorDni}
                    onChangeText={(txt) => {
                      setVisitorDni(txt);
                      if (visitCategory === 'invitado_programa') {
                        setProgramGuests((prev) =>
                          prev.map((g, i) => (i === 0 ? { ...g, dni: txt } : g))
                        );
                      }
                    }}
                    placeholder="Ej: V-24.512.890"
                    placeholderTextColor={textSecondary}
                  />
                </View>

                <View style={{ width: '100%', minWidth: 0 }}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    Teléfono de Contacto (Opcional)
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol, fontVariant: ['tabular-nums'] }]}
                    value={visitorPhone}
                    onChangeText={setVisitorPhone}
                    placeholder="Ej: 0414-0000000"
                    placeholderTextColor={textSecondary}
                  />
                </View>

                <View style={{ width: '100%', minWidth: 0 }}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    Fecha de Ingreso (YYYY-MM-DD) *
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol, fontVariant: ['tabular-nums'] }]}
                    value={entryDate}
                    onChangeText={setEntryDate}
                    placeholder="2026-12-19"
                    placeholderTextColor={textSecondary}
                  />
                </View>

                <View style={{ width: '100%', minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 6 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary, marginBottom: 0 }]}>
                      Hora de Ingreso (HH:mm) *
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setEntryDate(getLocalDateKey());
                        setEntryTime(getNowHHMM());
                      }}
                    >
                      <Text style={{ fontFamily: F.bold, fontSize: 11, color: colors.primary }}>
                        Ahora
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol, fontVariant: ['tabular-nums'] }]}
                    value={entryTime}
                    onChangeText={setEntryTime}
                    placeholder="08:30"
                    placeholderTextColor={textSecondary}
                  />
                </View>

                <View style={{ width: '100%', minWidth: 0 }}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    Estado de Atención *
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {ATTENDANCE_STATUSES.map((st) => {
                      const active = attendanceStatus === st.id;
                      return (
                        <TouchableOpacity
                          key={st.id}
                          style={[
                            styles.statusChoiceBtn,
                            {
                              backgroundColor: active ? st.bgTint : inputBg,
                              borderColor: active ? st.accentHex : borderCol,
                              borderWidth: active ? 1.5 : 1,
                            },
                          ]}
                          onPress={() => setAttendanceStatus(st.id)}
                        >
                          <MaterialIcons
                            name={st.iconName}
                            size={14}
                            color={active ? st.accentHex : textSecondary}
                          />
                          <Text
                            style={{
                              fontFamily: active ? F.bold : F.medium,
                              fontSize: 11,
                              color: active ? st.accentHex : textPrimary,
                            }}
                          >
                            {st.shortLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* Paso 3A: Invitado(s) de Programa de Radio */}
              {visitCategory === 'invitado_programa' && (
                <View
                  style={[
                    styles.conditionalBox,
                    { backgroundColor: inputBg, borderColor: borderCol, width: '100%' },
                  ]}
                >
                  <View
                    style={{
                      flexDirection: isMobile ? 'column' : 'row',
                      alignItems: isMobile ? 'flex-start' : 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <MaterialIcons name="radio" size={18} color="#2563EB" />
                      <Text style={{ fontFamily: F.bold, fontSize: 13, color: textPrimary }}>
                        3. Programa de Radio e Invitados ({programGuests.length}{' '}
                        {programGuests.length === 1 ? 'invitado' : 'invitados'})
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                      onPress={handleAddGuestRow}
                    >
                      <MaterialIcons name="person-add-alt-1" size={14} color={primaryTextOnBtn} />
                      <Text style={{ fontFamily: F.bold, fontSize: 11, color: primaryTextOnBtn }}>
                        + Agregar otro invitado al programa
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    Programa de la Parrilla al que está invitado *
                  </Text>

                  {activePrograms.length === 0 ? (
                    <View
                      style={{
                        backgroundColor: cardBg,
                        borderColor: borderCol,
                        borderWidth: 1,
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        marginBottom: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <MaterialIcons name="info-outline" size={16} color="#F59E0B" />
                      <Text style={{ fontFamily: F.medium, fontSize: 11.5, color: textSecondary, flex: 1 }}>
                        No hay programas cargados aún en la parrilla de la emisora (Empresas & Dptos). Escribe el nombre del programa manualmente abajo.
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                      {activePrograms.map((prog) => {
                        const chosenId = selectedProgramId || activePrograms[0]?.id;
                        const active = !useCustomProgram && chosenId === prog.id;
                        return (
                          <TouchableOpacity
                            key={prog.id}
                            style={[
                              styles.chipBtn,
                              {
                                backgroundColor: active ? colors.primary : cardBg,
                                borderColor: active ? colors.primary : borderCol,
                              },
                            ]}
                            onPress={() => {
                              setUseCustomProgram(false);
                              setSelectedProgramId(prog.id);
                            }}
                          >
                            <Text
                              style={{
                                fontFamily: active ? F.bold : F.semibold,
                                fontSize: 12,
                                color: active ? primaryTextOnBtn : textPrimary,
                              }}
                            >
                              {prog.name}
                            </Text>
                            <Text
                              style={{
                                fontFamily: F.medium,
                                fontSize: 10,
                                color: active ? primaryTextOnBtn : textSecondary,
                              }}
                            >
                              {[
                                prog.departmentName || prog.stationName || prog.companyName,
                                formatProgramScheduleLabel(prog),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}

                      <TouchableOpacity
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: useCustomProgram ? colors.primary : cardBg,
                            borderColor: useCustomProgram ? colors.primary : borderCol,
                          },
                        ]}
                        onPress={() => setUseCustomProgram(true)}
                      >
                        <Text
                          style={{
                            fontFamily: useCustomProgram ? F.bold : F.semibold,
                            fontSize: 12,
                            color: useCustomProgram ? primaryTextOnBtn : textPrimary,
                          }}
                        >
                          Escribir otro programa
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {effectiveManualProgram && (
                    <View style={{ marginBottom: 12 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                        Nombre del Programa de Radio (Ingreso Manual) *
                      </Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                        value={customProgramName}
                        onChangeText={setCustomProgramName}
                        placeholder="Escribe el nombre del programa radial al que asiste..."
                        placeholderTextColor={textSecondary}
                      />
                    </View>
                  )}

                  {/* Arreglo Dinámico de Invitados */}
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    Registro de Invitado(s) que asisten al Programa
                  </Text>
                  <View style={{ gap: 8 }}>
                    {programGuests.map((guest, idx) => (
                      <View
                        key={guest.id}
                        style={[
                          styles.guestRowCard,
                          { backgroundColor: cardBg, borderColor: borderCol, width: '100%' },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <Text style={{ fontFamily: F.bold, fontSize: 11, color: colors.primary }}>
                            {idx === 0 ? 'INVITADO #1 (PRINCIPAL)' : `INVITADO #${idx + 1}`}
                          </Text>
                          {idx > 0 && (
                            <TouchableOpacity onPress={() => handleRemoveGuestRow(idx)}>
                              <Text style={{ fontFamily: F.bold, fontSize: 11, color: '#EF4444' }}>
                                Quitar
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        <View style={getWebGridStyle(fieldCols, 8)}>
                          <View style={{ width: '100%', minWidth: 0 }}>
                            <TextInput
                              style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol }]}
                              value={guest.fullName}
                              onChangeText={(v) => handleUpdateGuestRow(idx, 'fullName', v)}
                              placeholder="Nombre y Apellido del invitado"
                              placeholderTextColor={textSecondary}
                            />
                          </View>
                          <View style={{ width: '100%', minWidth: 0 }}>
                            <TextInput
                              style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol, fontVariant: ['tabular-nums'] }]}
                              value={guest.dni}
                              onChangeText={(v) => handleUpdateGuestRow(idx, 'dni', v)}
                              placeholder="Cédula (Opcional)"
                              placeholderTextColor={textSecondary}
                            />
                          </View>
                          <View style={{ width: '100%', minWidth: 0 }}>
                            <TextInput
                              style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol }]}
                              value={guest.roleOrTopic}
                              onChangeText={(v) => handleUpdateGuestRow(idx, 'roleOrTopic', v)}
                              placeholder="Cargo / Tema a tratar (Opcional)"
                              placeholderTextColor={textSecondary}
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Paso 3B: Servicio Colectivo / Documento Extraviado / Visita General / Otro */}
              {visitCategory !== 'invitado_programa' && (
                <View
                  style={[
                    styles.conditionalBox,
                    { backgroundColor: inputBg, borderColor: borderCol, width: '100%' },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <MaterialIcons
                      name={activeCategoryMeta.iconName}
                      size={18}
                      color={activeCategoryMeta.accentHex}
                    />
                    <Text style={{ fontFamily: F.bold, fontSize: 13, color: textPrimary }}>
                      3. Detalle del Trámite / Motivación ({activeCategoryMeta.shortLabel})
                    </Text>
                  </View>

                  <View style={getWebGridStyle(fieldCols, 10)}>
                    <View style={{ width: '100%', minWidth: 0 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                        {visitCategory === 'servicio_colectivo_prensa'
                          ? 'Contenido / Asunto del Servicio Colectivo'
                          : visitCategory === 'retiro_documento_extraviado'
                            ? 'Documento Extraviado y Titular'
                            : 'Motivo Específico de la Visita *'}
                      </Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                        value={visitReasonDetail}
                        onChangeText={setVisitReasonDetail}
                        placeholder={
                          visitCategory === 'servicio_colectivo_prensa'
                            ? 'Ej: Solicitud de donantes de sangre / Jornada social...'
                            : visitCategory === 'retiro_documento_extraviado'
                              ? 'Ej: Cédula / Licencia a nombre de...'
                              : 'Ej: Reunión con Gerencia / Entrega de correspondencia...'
                        }
                        placeholderTextColor={textSecondary}
                      />
                    </View>

                    <View style={{ width: '100%', minWidth: 0 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                        Departamento Destino
                      </Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                        value={targetDepartmentName}
                        onChangeText={setTargetDepartmentName}
                        placeholder={activeCategoryMeta.defaultDepartment}
                        placeholderTextColor={textSecondary}
                      />
                    </View>

                    <View style={{ width: '100%', minWidth: 0 }}>
                      <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                        Persona / Periodista que Atiende
                      </Text>
                      <TextInput
                        style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                        value={hostPerson}
                        onChangeText={setHostPerson}
                        placeholder="Ej: Redacción Prensa / Administración"
                        placeholderTextColor={textSecondary}
                      />
                    </View>
                  </View>
                </View>
              )}

              {/* Paso 4: Observaciones y Evidencia Opcional */}
              <View style={[getWebGridStyle(twoCols, 12), { marginTop: 12 }]}>
                <View style={{ width: '100%', minWidth: 0 }}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                    Observaciones Adicionales (Opcional)
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: borderCol, minHeight: 44 }]}
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Detalles de atención, entrega de pase, acompañamiento..."
                    placeholderTextColor={textSecondary}
                  />
                </View>

                <View style={{ width: '100%', minWidth: 0 }}>
                  <ImageUploader
                    label="Foto de Cédula / Comprobante (Opcional · /uploads/reception-docs)"
                    imageUri={evidenceImageUrl}
                    onImageChange={setEvidenceImageUrl}
                    isDark={isDark}
                    folder="reception-docs"
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: inputBg, borderColor: borderCol, borderWidth: 1 }]}
                  onPress={() => resetForm()}
                >
                  <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textPrimary }}>
                    Limpiar
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: colors.primary, paddingHorizontal: 18 }]}
                  onPress={handleSaveEntry}
                  disabled={isSaving}
                >
                  <MaterialIcons name="save" size={16} color={primaryTextOnBtn} />
                  <Text style={{ fontFamily: F.bold, fontSize: 12, color: primaryTextOnBtn }}>
                    {isSaving
                      ? 'Guardando...'
                      : editingEntryId
                        ? 'Guardar Cambios'
                        : 'Guardar Registro de Entrada'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* FILTROS Y BUSCADOR DE BITÁCORA */}
          <View style={[styles.toolbarCard, { backgroundColor: cardBg, borderColor: borderCol, gap: 10, width: '100%' }]}>
            <View style={{ flexDirection: windowWidth < 1100 ? 'column' : 'row', gap: 10, alignItems: windowWidth < 1100 ? 'stretch' : 'center' }}>
              <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: borderCol, flex: 1 }]}>
                <MaterialIcons name="search" size={18} color={textSecondary} />
                <TextInput
                  style={{ flex: 1, fontFamily: F.medium, fontSize: 13, color: textPrimary, minWidth: 0 }}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Buscar por nombre, cédula, programa de radio o motivo..."
                  placeholderTextColor={textSecondary}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <MaterialIcons name="close" size={16} color={textSecondary} />
                  </TouchableOpacity>
                )}
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'atendido', label: 'Atendidos' },
                    { id: 'en_espera', label: 'En Espera' },
                    { id: 'no_atendido', label: 'No Atendidos' },
                  ] as const
                ).map((s) => {
                  const active = statusFilter === s.id;
                  return (
                    <TouchableOpacity
                      key={s.id}
                      style={[
                        styles.periodChip,
                        {
                          backgroundColor: active ? colors.primary : inputBg,
                          borderColor: active ? colors.primary : borderCol,
                        },
                      ]}
                      onPress={() => setStatusFilter(s.id)}
                    >
                      <Text
                        style={{
                          fontFamily: active ? F.bold : F.medium,
                          fontSize: 11,
                          color: active ? primaryTextOnBtn : textSecondary,
                        }}
                      >
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <TouchableOpacity
                style={[
                  styles.periodChip,
                  {
                    backgroundColor: categoryFilter === 'all' ? colors.primary : inputBg,
                    borderColor: categoryFilter === 'all' ? colors.primary : borderCol,
                  },
                ]}
                onPress={() => setCategoryFilter('all')}
              >
                <Text
                  style={{
                    fontFamily: categoryFilter === 'all' ? F.bold : F.medium,
                    fontSize: 11,
                    color: categoryFilter === 'all' ? primaryTextOnBtn : textSecondary,
                  }}
                >
                  Todas las Categorías ({periodEntries.length})
                </Text>
              </TouchableOpacity>

              {VISIT_CATEGORIES.map((cat) => {
                const active = categoryFilter === cat.id;
                const count = periodEntries.filter((e) => e.visitCategory === cat.id).length;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[
                      styles.periodChip,
                      {
                        backgroundColor: active ? cat.bgTint : inputBg,
                        borderColor: active ? cat.accentHex : borderCol,
                      },
                    ]}
                    onPress={() => setCategoryFilter(cat.id)}
                  >
                    <Text
                      style={{
                        fontFamily: active ? F.bold : F.medium,
                        fontSize: 11,
                        color: active ? cat.accentHex : textSecondary,
                      }}
                    >
                      {cat.shortLabel} ({count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* TABLA RESPONSIVA DE BITÁCORA */}
          <View style={[styles.tableCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: borderCol, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 14, color: textPrimary }}>
                Bitácora de Recepción ({filteredEntries.length} registros)
              </Text>
              <Text style={{ fontFamily: F.medium, fontSize: 11, color: textSecondary }}>
                Mostrando {filteredEntries.reduce((sum, e) => sum + getEntryHeadcount(e), 0)} personas
              </Text>
            </View>

            <ResponsiveTableScroll>
              <View style={{ minWidth: 960, width: '100%' }}>
                <View style={[styles.tableHeaderRow, { backgroundColor: inputBg, borderBottomColor: borderCol }]}>
                  <Text style={[styles.th, tableColStyle(1.1), { color: textSecondary }]}>INGRESO / SALIDA</Text>
                  <Text style={[styles.th, tableColStyle(1.9), { color: textSecondary }]}>VISITANTE / CÉDULA</Text>
                  <Text style={[styles.th, tableColStyle(1.5), { color: textSecondary }]}>MOTIVO</Text>
                  <Text style={[styles.th, tableColStyle(2.4), { color: textSecondary }]}>PROGRAMA / INVITADOS / DETALLE</Text>
                  <Text style={[styles.th, tableColStyle(1.5), { color: textSecondary }]}>ATENCIÓN (1-CLIC)</Text>
                  <Text style={[styles.th, { width: 132, color: textSecondary, textAlign: 'right' }]}>ACCIONES</Text>
                </View>

                {filteredEntries.length === 0 ? (
                  <View style={{ padding: 32, alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="inbox" size={32} color={textSecondary} />
                    <Text style={{ fontFamily: F.bold, fontSize: 14, color: textPrimary }}>
                      Sin registros de recepción en este filtro
                    </Text>
                    <Text style={{ fontFamily: F.medium, fontSize: 12, color: textSecondary }}>
                      Registra el primer visitante externo o invitado desde el formulario superior.
                    </Text>
                  </View>
                ) : (
                  filteredEntries.map((entry) => {
                    const catMeta = VISIT_CATEGORY_MAP[entry.visitCategory] || VISIT_CATEGORY_MAP.otro;
                    const headcount = getEntryHeadcount(entry);
                    const guestsList = Array.isArray(entry.programGuests) ? entry.programGuests : [];

                    return (
                      <View
                        key={entry.id}
                        style={[styles.tableRow, { borderBottomColor: borderCol }]}
                      >
                        {/* Ingreso / Salida */}
                        <View style={tableColStyle(1.1)}>
                          <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                            {formatTimeHHMM(entry.entryAt)}
                          </Text>
                          <Text style={{ fontFamily: F.medium, fontSize: 10, color: textSecondary, fontVariant: ['tabular-nums'] }}>
                            {formatReceptionDateLabel(entry.entryDate)}
                          </Text>
                          {entry.exitAt ? (
                            <Text style={{ fontFamily: F.semibold, fontSize: 10, color: '#10B981', fontVariant: ['tabular-nums'] }}>
                              Sal: {formatTimeHHMM(entry.exitAt)}
                            </Text>
                          ) : (
                            <Text style={{ fontFamily: F.medium, fontSize: 10, color: '#F59E0B' }}>
                              En empresa
                            </Text>
                          )}
                        </View>

                        {/* Visitante / Cédula */}
                        <View style={[tableColStyle(1.9), { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                          {entry.evidenceImageUrl && (
                            <SafeMediaImage
                              uri={resolveMediaUri(entry.evidenceImageUrl)}
                              style={{ width: 34, height: 34, borderRadius: 6 }}
                              fallback={
                                <View style={{ width: 34, height: 34, borderRadius: 6, backgroundColor: inputBg, alignItems: 'center', justifyContent: 'center' }}>
                                  <MaterialIcons name="badge" size={16} color={textSecondary} />
                                </View>
                              }
                            />
                          )}
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }} numberOfLines={1}>
                              {entry.visitorFullName}
                            </Text>
                            {entry.visitorDni ? (
                              <Text style={{ fontFamily: F.semibold, fontSize: 11, color: colors.primary, fontVariant: ['tabular-nums'] }}>
                                C.I.: {entry.visitorDni}
                              </Text>
                            ) : null}
                            {entry.visitorPhone ? (
                              <Text style={{ fontFamily: F.medium, fontSize: 10, color: textSecondary, fontVariant: ['tabular-nums'] }}>
                                Tel: {entry.visitorPhone}
                              </Text>
                            ) : null}
                          </View>
                        </View>

                        {/* Motivo */}
                        <View style={tableColStyle(1.5)}>
                          <View style={[styles.catBadge, { backgroundColor: catMeta.bgTint, alignSelf: 'flex-start' }]}>
                            <MaterialIcons name={catMeta.iconName} size={13} color={catMeta.accentHex} />
                            <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: catMeta.accentHex }}>
                              {catMeta.shortLabel}
                            </Text>
                          </View>
                          {headcount > 1 && (
                            <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: textPrimary, marginTop: 3 }}>
                              {headcount} invitados en grupo
                            </Text>
                          )}
                        </View>

                        {/* Programa / Invitados / Detalle */}
                        <View style={tableColStyle(2.4)}>
                          {entry.programName ? (
                            <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                              Programa: {entry.programName}
                            </Text>
                          ) : null}
                          {guestsList.length > 0 && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
                              {guestsList.map((g, gIdx) => (
                                <View
                                  key={g.id || `${entry.id}-g-${gIdx}`}
                                  style={{
                                    backgroundColor: inputBg,
                                    borderColor: borderCol,
                                    borderWidth: 1,
                                    borderRadius: 6,
                                    paddingHorizontal: 6,
                                    paddingVertical: 2,
                                  }}
                                >
                                  <Text style={{ fontFamily: F.medium, fontSize: 10, color: textPrimary }}>
                                    {g.fullName}
                                    {g.dni ? ` (${g.dni})` : ''}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          )}
                          {entry.visitReasonDetail ? (
                            <Text style={{ fontFamily: F.medium, fontSize: 11.5, color: textPrimary }} numberOfLines={2}>
                              {entry.visitReasonDetail}
                            </Text>
                          ) : null}
                          {(entry.targetDepartmentName || entry.hostPerson || entry.notes) && (
                            <Text style={{ fontFamily: F.regular, fontSize: 10.5, color: textSecondary, marginTop: 2 }} numberOfLines={2}>
                              {[entry.targetDepartmentName, entry.hostPerson, entry.notes]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          )}
                        </View>

                        {/* Estado de Atención 1-Click */}
                        <View style={tableColStyle(1.5)}>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                            {ATTENDANCE_STATUSES.map((st) => {
                              const active = entry.attendanceStatus === st.id;
                              return (
                                <TouchableOpacity
                                  key={st.id}
                                  style={[
                                    styles.inlineStatusPill,
                                    {
                                      backgroundColor: active ? st.bgTint : inputBg,
                                      borderColor: active ? st.accentHex : borderCol,
                                    },
                                  ]}
                                  onPress={() => handleToggleAttendance(entry, st.id)}
                                >
                                  <Text
                                    style={{
                                      fontFamily: active ? F.bold : F.medium,
                                      fontSize: 10,
                                      color: active ? st.accentHex : textSecondary,
                                    }}
                                  >
                                    {st.shortLabel}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>

                        {/* Acciones */}
                        <View style={{ width: 132, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
                          {!entry.exitAt && (
                            <TouchableOpacity
                              style={[styles.iconActionBtn, { backgroundColor: 'rgba(16,185,129,0.12)' }]}
                              onPress={() => handleMarkExitNow(entry)}
                              accessibilityLabel="Registrar salida ahora"
                            >
                              <MaterialIcons name="logout" size={15} color="#10B981" />
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={[styles.iconActionBtn, { backgroundColor: inputBg }]}
                            onPress={() => startEditEntry(entry)}
                            accessibilityLabel="Editar registro"
                          >
                            <MaterialIcons name="edit" size={15} color={textPrimary} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.iconActionBtn, { backgroundColor: 'rgba(239,68,68,0.12)' }]}
                            onPress={() => confirmDeleteEntry(entry)}
                            accessibilityLabel="Eliminar registro"
                          >
                            <MaterialIcons name="delete-outline" size={15} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </ResponsiveTableScroll>
          </View>
        </View>
      )}

      {/* ============================================================ */}
      {/* SUB-TAB 2: MÉTRICAS Y ESTADÍSTICAS DE RECEPCIÓN */}
      {/* ============================================================ */}
      {subTab === 'metrics' && (
        <View style={{ gap: 16, width: '100%' }}>
          <View style={getWebGridStyle(twoCols, 12)}>
            {/* Desglose por Motivo */}
            <View style={[styles.metricPanel, { backgroundColor: cardBg, borderColor: borderCol, width: '100%', minWidth: 0 }]}>
              <Text style={[styles.metricPanelTitle, { color: textPrimary }]}>
                Distribución por Motivo de Visita
              </Text>
              <Text style={[styles.metricPanelSub, { color: textSecondary }]}>
                Registros y personas totales atendidas por cada flujo de recepción.
              </Text>

              <View style={{ gap: 12, marginTop: 12 }}>
                {analytics.categoryBreakdown.map((item) => {
                  const pctWidth = Math.max(
                    item.entriesCount > 0 ? 8 : 0,
                    Math.round((item.entriesCount / maxCategoryCount) * 100)
                  );
                  return (
                    <View key={item.category} style={{ gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                          {item.shortLabel}
                        </Text>
                        <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary, fontVariant: ['tabular-nums'] }}>
                          {item.entriesCount} reg. ({item.peopleCount} pers.) · {item.sharePct}%
                        </Text>
                      </View>
                      <View style={[styles.barTrack, { backgroundColor: inputBg }]}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${pctWidth}%`, backgroundColor: item.accentHex },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Afluencia Horaria */}
            <View style={[styles.metricPanel, { backgroundColor: cardBg, borderColor: borderCol, width: '100%', minWidth: 0 }]}>
              <Text style={[styles.metricPanelTitle, { color: textPrimary }]}>
                Franjas Horarias de Mayor Afluencia
              </Text>
              <Text style={[styles.metricPanelSub, { color: textSecondary }]}>
                Pico registrado: {analytics.peakHourLabel} ({analytics.peakHourCount} ingresos).
              </Text>

              <View style={{ gap: 12, marginTop: 12 }}>
                {analytics.hourlyDistribution.map((slot) => {
                  const pctWidth = Math.max(
                    slot.entriesCount > 0 ? 8 : 0,
                    Math.round((slot.entriesCount / maxHourlyCount) * 100)
                  );
                  return (
                    <View key={slot.hourLabel} style={{ gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                          {slot.hourLabel}
                        </Text>
                        <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary, fontVariant: ['tabular-nums'] }}>
                          {slot.entriesCount} ingresos · {slot.peopleCount} pers.
                        </Text>
                      </View>
                      <View style={[styles.barTrack, { backgroundColor: inputBg }]}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${pctWidth}%`, backgroundColor: colors.primary },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Ranking de Programas de Radio */}
          <View style={[styles.tableCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: borderCol }}>
              <Text style={[styles.metricPanelTitle, { color: textPrimary }]}>
                Métricas por Programa de Radio (Invitados Individuales y Grupales)
              </Text>
              <Text style={[styles.metricPanelSub, { color: textSecondary }]}>
                Contabiliza tanto sesiones registradas como el total acumulado de invitados recibidos en cada programa.
              </Text>
            </View>

            <ResponsiveTableScroll>
              <View style={{ minWidth: 640, width: '100%' }}>
                <View style={[styles.tableHeaderRow, { backgroundColor: inputBg, borderBottomColor: borderCol }]}>
                  <Text style={[styles.th, tableColStyle(2.5), { color: textSecondary }]}>PROGRAMA DE RADIO</Text>
                  <Text style={[styles.th, tableColStyle(1.1), { color: textSecondary }]}>SESIONES</Text>
                  <Text style={[styles.th, tableColStyle(1.2), { color: textSecondary }]}>TOTAL INVITADOS</Text>
                  <Text style={[styles.th, tableColStyle(1.3), { color: textSecondary }]}>GRUPOS (&gt;1 INV.)</Text>
                  <Text style={[styles.th, tableColStyle(1.1), { color: textSecondary }]}>ATENDIDOS</Text>
                </View>

                {analytics.programRanking.length === 0 ? (
                  <View style={{ padding: 24, alignItems: 'center' }}>
                    <Text style={{ fontFamily: F.medium, fontSize: 12.5, color: textSecondary }}>
                      Aún no hay invitados de programas registrados en el período seleccionado.
                    </Text>
                  </View>
                ) : (
                  analytics.programRanking.map((row) => (
                    <View key={row.programName} style={[styles.tableRow, { borderBottomColor: borderCol }]}>
                      <Text style={[tableColStyle(2.5), { fontFamily: F.bold, fontSize: 12.5, color: textPrimary }]}>
                        {row.programName}
                      </Text>
                      <Text style={[tableColStyle(1.1), { fontFamily: F.semibold, fontSize: 12, color: textPrimary, fontVariant: ['tabular-nums'] }]}>
                        {row.appearancesCount}
                      </Text>
                      <Text style={[tableColStyle(1.2), { fontFamily: F.extrabold, fontSize: 13, color: colors.primary, fontVariant: ['tabular-nums'] }]}>
                        {row.totalGuestsCount} personas
                      </Text>
                      <Text style={[tableColStyle(1.3), { fontFamily: F.semibold, fontSize: 12, color: textSecondary, fontVariant: ['tabular-nums'] }]}>
                        {row.multiGuestAppearancesCount}
                      </Text>
                      <Text style={[tableColStyle(1.1), { fontFamily: F.bold, fontSize: 12, color: '#10B981', fontVariant: ['tabular-nums'] }]}>
                        {row.attendedAppearancesCount} / {row.appearancesCount}
                      </Text>
                    </View>
                  ))
                )}
              </View>
            </ResponsiveTableScroll>
          </View>

          {/* Tendencia Diaria */}
          {analytics.dailyTrend.length > 0 && (
            <View style={[styles.tableCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
              <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: borderCol }}>
                <Text style={[styles.metricPanelTitle, { color: textPrimary }]}>
                  Resumen Diario de Ingresos y Atención
                </Text>
              </View>
              <ResponsiveTableScroll>
                <View style={{ minWidth: 580, width: '100%' }}>
                  <View style={[styles.tableHeaderRow, { backgroundColor: inputBg, borderBottomColor: borderCol }]}>
                    <Text style={[styles.th, tableColStyle(1.4), { color: textSecondary }]}>FECHA</Text>
                    <Text style={[styles.th, tableColStyle(1.1), { color: textSecondary }]}>REGISTROS</Text>
                    <Text style={[styles.th, tableColStyle(1.2), { color: textSecondary }]}>PERSONAS TOTALES</Text>
                    <Text style={[styles.th, tableColStyle(1.2), { color: textSecondary }]}>ATENDIDOS</Text>
                  </View>
                  {analytics.dailyTrend.map((day) => (
                    <View key={day.dateKey} style={[styles.tableRow, { borderBottomColor: borderCol }]}>
                      <Text style={[tableColStyle(1.4), { fontFamily: F.bold, fontSize: 12, color: textPrimary, fontVariant: ['tabular-nums'] }]}>
                        {formatReceptionDateLabel(day.dateKey)}
                      </Text>
                      <Text style={[tableColStyle(1.1), { fontFamily: F.semibold, fontSize: 12, color: textPrimary, fontVariant: ['tabular-nums'] }]}>
                        {day.entriesCount}
                      </Text>
                      <Text style={[tableColStyle(1.2), { fontFamily: F.bold, fontSize: 12, color: colors.primary, fontVariant: ['tabular-nums'] }]}>
                        {day.peopleCount}
                      </Text>
                      <Text style={[tableColStyle(1.2), { fontFamily: F.bold, fontSize: 12, color: '#10B981', fontVariant: ['tabular-nums'] }]}>
                        {day.attendedCount} ({day.entriesCount > 0 ? Math.round((day.attendedCount / day.entriesCount) * 100) : 0}%)
                      </Text>
                    </View>
                  ))}
                </View>
              </ResponsiveTableScroll>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  toolbarCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  subTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  periodChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  kpiCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  kpiHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  kpiLabel: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    flex: 1,
  },
  kpiValue: {
    fontFamily: F.extrabold,
    fontSize: 21,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  kpiSub: {
    fontFamily: F.medium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  formCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  sectionLabel: {
    fontFamily: F.bold,
    fontSize: 11,
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  fieldLabel: {
    fontFamily: F.semibold,
    fontSize: 11.5,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: F.medium,
    fontSize: 12.5,
    minHeight: 40,
    width: '100%',
  },
  errorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: '#EF4444',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  categoryCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  reqTag: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  statusChoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    minHeight: 40,
    minWidth: 88,
    flexGrow: 1,
  },
  conditionalBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  chipBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    gap: 2,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  guestRowCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    minHeight: 40,
  },
  tableCard: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  th: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  inlineStatusPill: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  iconActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricPanel: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  metricPanelTitle: {
    fontFamily: F.bold,
    fontSize: 14.5,
  },
  metricPanelSub: {
    fontFamily: F.medium,
    fontSize: 12,
    marginTop: 2,
  },
  barTrack: {
    height: 9,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
});
