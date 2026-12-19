import {
  formatTimeHHMM,
  getEntryHeadcount,
  getLocalDateKey,
  VISIT_CATEGORIES,
  VISIT_CATEGORY_MAP,
} from '../../constants/reception';
import {
  ReceptionEntry,
  VisitCategory,
} from '../entities/Reception';

export type ReceptionPeriodKey = 'today' | '7d' | '30d' | 'month' | 'all';

export interface ReceptionCategoryBreakdown {
  category: VisitCategory;
  label: string;
  shortLabel: string;
  entriesCount: number;
  peopleCount: number;
  attendedCount: number;
  sharePct: number;
  accentHex: string;
}

export interface RadioProgramMetricRow {
  programName: string;
  programId?: string;
  appearancesCount: number;
  totalGuestsCount: number;
  multiGuestAppearancesCount: number;
  attendedAppearancesCount: number;
}

export interface ReceptionHourlyBucket {
  hourLabel: string;
  hourStart: number;
  entriesCount: number;
  peopleCount: number;
}

export interface ReceptionDailyTrendRow {
  dateKey: string;
  entriesCount: number;
  peopleCount: number;
  attendedCount: number;
}

export interface ReceptionAnalyticsSummary {
  totalEntries: number;
  totalVisitorsHeadcount: number;
  attendedCount: number;
  pendingCount: number;
  notAttendedCount: number;
  attendanceRatePct: number;
  programGuestEntriesCount: number;
  programGuestsTotalPeople: number;
  multiGuestProgramEntriesCount: number;
  collectiveServicesCount: number;
  lostDocumentsCount: number;
  generalVisitsCount: number;
  todayEntriesCount: number;
  todayHeadcount: number;
  peakHourLabel: string;
  peakHourCount: number;
  categoryBreakdown: ReceptionCategoryBreakdown[];
  programRanking: RadioProgramMetricRow[];
  hourlyDistribution: ReceptionHourlyBucket[];
  dailyTrend: ReceptionDailyTrendRow[];
}

export function isDateKeyInPeriod(dateKey: string, period: ReceptionPeriodKey): boolean {
  if (period === 'all') return true;
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  if (period === 'today') {
    return dateKey === todayKey;
  }
  if (period === 'month') {
    return dateKey.slice(0, 7) === todayKey.slice(0, 7);
  }
  const days = period === '7d' ? 7 : 30;
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  const cutoffKey = getLocalDateKey(cutoff);
  return dateKey >= cutoffKey;
}

export function filterReceptionEntriesByPeriod(
  entries: ReceptionEntry[],
  period: ReceptionPeriodKey
): ReceptionEntry[] {
  if (period === 'all') return entries;
  return entries.filter((entry) => {
    const key = entry.entryDate || getLocalDateKey(entry.entryAt || entry.createdAt);
    return isDateKeyInPeriod(key, period);
  });
}

export function computeReceptionAnalytics(
  entries: ReceptionEntry[]
): ReceptionAnalyticsSummary {
  const totalEntries = entries.length;
  const todayKey = getLocalDateKey();

  let totalVisitorsHeadcount = 0;
  let attendedCount = 0;
  let pendingCount = 0;
  let notAttendedCount = 0;
  let programGuestEntriesCount = 0;
  let programGuestsTotalPeople = 0;
  let multiGuestProgramEntriesCount = 0;
  let collectiveServicesCount = 0;
  let lostDocumentsCount = 0;
  let generalVisitsCount = 0;
  let todayEntriesCount = 0;
  let todayHeadcount = 0;

  const catTotals = new Map<
    VisitCategory,
    { entries: number; people: number; attended: number }
  >();
  VISIT_CATEGORIES.forEach((c) => {
    catTotals.set(c.id, { entries: 0, people: 0, attended: 0 });
  });

  const programMap = new Map<string, RadioProgramMetricRow>();
  const dailyMap = new Map<
    string,
    { entriesCount: number; peopleCount: number; attendedCount: number }
  >();

  const hourlySlots: ReceptionHourlyBucket[] = [
    { hourLabel: '06-09h', hourStart: 6, entriesCount: 0, peopleCount: 0 },
    { hourLabel: '09-12h', hourStart: 9, entriesCount: 0, peopleCount: 0 },
    { hourLabel: '12-15h', hourStart: 12, entriesCount: 0, peopleCount: 0 },
    { hourLabel: '15-18h', hourStart: 15, entriesCount: 0, peopleCount: 0 },
    { hourLabel: '18-22h', hourStart: 18, entriesCount: 0, peopleCount: 0 },
    { hourLabel: 'Otros h', hourStart: 0, entriesCount: 0, peopleCount: 0 },
  ];

  entries.forEach((entry) => {
    const headcount = getEntryHeadcount(entry);
    totalVisitorsHeadcount += headcount;

    const isAttended =
      entry.attendanceStatus === 'atendido' || entry.attended === true;
    if (isAttended) {
      attendedCount += 1;
    } else if (entry.attendanceStatus === 'no_atendido') {
      notAttendedCount += 1;
    } else {
      pendingCount += 1;
    }

    const cat = VISIT_CATEGORY_MAP[entry.visitCategory] ? entry.visitCategory : 'otro';
    const catStats = catTotals.get(cat) || { entries: 0, people: 0, attended: 0 };
    catStats.entries += 1;
    catStats.people += headcount;
    if (isAttended) catStats.attended += 1;
    catTotals.set(cat, catStats);

    if (cat === 'invitado_programa') {
      programGuestEntriesCount += 1;
      programGuestsTotalPeople += headcount;
      if (headcount > 1) multiGuestProgramEntriesCount += 1;

      const cleanProgName = (entry.programName || '').trim() || 'Programa Sin Especificar';
      const key = entry.programId || cleanProgName.toLowerCase();
      const existing = programMap.get(key) || {
        programName: cleanProgName,
        programId: entry.programId,
        appearancesCount: 0,
        totalGuestsCount: 0,
        multiGuestAppearancesCount: 0,
        attendedAppearancesCount: 0,
      };
      existing.appearancesCount += 1;
      existing.totalGuestsCount += headcount;
      if (headcount > 1) existing.multiGuestAppearancesCount += 1;
      if (isAttended) existing.attendedAppearancesCount += 1;
      programMap.set(key, existing);
    } else if (cat === 'servicio_colectivo_prensa') {
      collectiveServicesCount += 1;
    } else if (cat === 'retiro_documento_extraviado') {
      lostDocumentsCount += 1;
    } else {
      generalVisitsCount += 1;
    }

    const dateKey = entry.entryDate || getLocalDateKey(entry.entryAt || entry.createdAt);
    if (dateKey === todayKey) {
      todayEntriesCount += 1;
      todayHeadcount += headcount;
    }
    const dayRow = dailyMap.get(dateKey) || {
      entriesCount: 0,
      peopleCount: 0,
      attendedCount: 0,
    };
    dayRow.entriesCount += 1;
    dayRow.peopleCount += headcount;
    if (isAttended) dayRow.attendedCount += 1;
    dailyMap.set(dateKey, dayRow);

    const parsedDate = new Date(entry.entryAt || entry.createdAt || '');
    const hour = Number.isNaN(parsedDate.getTime()) ? -1 : parsedDate.getHours();
    let bucketIndex = 5;
    if (hour >= 6 && hour < 9) bucketIndex = 0;
    else if (hour >= 9 && hour < 12) bucketIndex = 1;
    else if (hour >= 12 && hour < 15) bucketIndex = 2;
    else if (hour >= 15 && hour < 18) bucketIndex = 3;
    else if (hour >= 18 && hour < 22) bucketIndex = 4;
    hourlySlots[bucketIndex].entriesCount += 1;
    hourlySlots[bucketIndex].peopleCount += headcount;
  });

  const attendanceRatePct =
    totalEntries > 0
      ? Math.round((attendedCount / totalEntries) * 100)
      : 0;

  const categoryBreakdown: ReceptionCategoryBreakdown[] = VISIT_CATEGORIES.map((meta) => {
    const row = catTotals.get(meta.id) || { entries: 0, people: 0, attended: 0 };
    return {
      category: meta.id,
      label: meta.label,
      shortLabel: meta.shortLabel,
      entriesCount: row.entries,
      peopleCount: row.people,
      attendedCount: row.attended,
      sharePct: totalEntries > 0 ? Math.round((row.entries / totalEntries) * 100) : 0,
      accentHex: meta.accentHex,
    };
  });

  const programRanking = Array.from(programMap.values()).sort(
    (a, b) =>
      b.totalGuestsCount - a.totalGuestsCount ||
      b.appearancesCount - a.appearancesCount
  );

  const dailyTrend: ReceptionDailyTrendRow[] = Array.from(dailyMap.entries())
    .map(([dateKey, vals]) => ({
      dateKey,
      entriesCount: vals.entriesCount,
      peopleCount: vals.peopleCount,
      attendedCount: vals.attendedCount,
    }))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 14);

  const sortedPeak = [...hourlySlots].sort(
    (a, b) => b.entriesCount - a.entriesCount
  )[0];

  return {
    totalEntries,
    totalVisitorsHeadcount,
    attendedCount,
    pendingCount,
    notAttendedCount,
    attendanceRatePct,
    programGuestEntriesCount,
    programGuestsTotalPeople,
    multiGuestProgramEntriesCount,
    collectiveServicesCount,
    lostDocumentsCount,
    generalVisitsCount,
    todayEntriesCount,
    todayHeadcount,
    peakHourLabel: sortedPeak && sortedPeak.entriesCount > 0 ? sortedPeak.hourLabel : '—',
    peakHourCount: sortedPeak ? sortedPeak.entriesCount : 0,
    categoryBreakdown,
    programRanking,
    hourlyDistribution: hourlySlots,
    dailyTrend,
  };
}

export function buildReceptionCsv(entries: ReceptionEntry[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Fecha',
    'Hora Ingreso',
    'Hora Salida',
    'Categoría',
    'Visitante Principal',
    'Cédula',
    'Teléfono',
    'Cant. Personas',
    'Programa de Radio',
    'Lista Invitados',
    'Motivo / Detalle',
    'Departamento / Anfitrión',
    'Estado Atención',
    'Atendido Por',
    'Registrado Por',
    'Observaciones',
  ];

  const rows = entries.map((e) => {
    const meta = VISIT_CATEGORY_MAP[e.visitCategory] || VISIT_CATEGORY_MAP.otro;
    const guestsList = Array.isArray(e.programGuests)
      ? e.programGuests
          .map((g) => (g.dni ? `${g.fullName} (${g.dni})` : g.fullName))
          .join(' | ')
      : '';
    const deptHost = [e.targetDepartmentName, e.hostPerson].filter(Boolean).join(' · ');
    const statusLabel =
      e.attendanceStatus === 'atendido' || e.attended
        ? 'Atendido'
        : e.attendanceStatus === 'no_atendido'
          ? 'No Atendido'
          : 'En Espera';

    return [
      e.entryDate || getLocalDateKey(e.entryAt),
      formatTimeHHMM(e.entryAt),
      e.exitAt ? formatTimeHHMM(e.exitAt) : 'En Sitio',
      meta.shortLabel,
      e.visitorFullName,
      e.visitorDni || '',
      e.visitorPhone || '',
      getEntryHeadcount(e),
      e.programName || '',
      guestsList,
      e.visitReasonDetail || '',
      deptHost,
      statusLabel,
      e.attendedBy || '',
      e.recordedByName || e.recordedByEmail || '',
      e.notes || '',
    ]
      .map(esc)
      .join(',');
  });

  return '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
}
