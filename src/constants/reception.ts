import {
  AttendanceStatus,
  RadioProgram,
  ReceptionEntry,
  VisitCategory,
} from '../domain/entities/Reception';

export interface VisitCategoryMeta {
  id: VisitCategory;
  label: string;
  shortLabel: string;
  description: string;
  requiresDni: boolean;
  requiresProgram: boolean;
  supportsMultipleGuests: boolean;
  defaultDepartment: string;
  accentHex: string;
  bgTint: string;
  iconName:
    | 'mic'
    | 'campaign'
    | 'badge'
    | 'person-pin'
    | 'assignment';
}

export const VISIT_CATEGORIES: VisitCategoryMeta[] = [
  {
    id: 'invitado_programa',
    label: 'Invitado de Programa de Radio',
    shortLabel: 'Invitado de Programa',
    description:
      'Persona o grupo invitado a participar en un programa radial (permite anexar 1 o múltiples invitados).',
    requiresDni: false,
    requiresProgram: true,
    supportsMultipleGuests: true,
    defaultDepartment: 'Radio América / Cabina',
    accentHex: '#2563EB',
    bgTint: 'rgba(37, 99, 235, 0.14)',
    iconName: 'mic',
  },
  {
    id: 'servicio_colectivo_prensa',
    label: 'Servicio Colectivo (Dpto. Prensa Radio América)',
    shortLabel: 'Servicio Colectivo',
    description:
      'Visitante externo que solicita o consigna un servicio colectivo en Prensa (Cédula obligatoria).',
    requiresDni: true,
    requiresProgram: false,
    supportsMultipleGuests: false,
    defaultDepartment: 'Dpto. de Prensa Radio América',
    accentHex: '#0D9488',
    bgTint: 'rgba(13, 148, 136, 0.14)',
    iconName: 'campaign',
  },
  {
    id: 'retiro_documento_extraviado',
    label: 'Retiro de Documento Extraviado (Dpto. Prensa)',
    shortLabel: 'Retiro Doc. Extraviado',
    description:
      'Persona que acude al Departamento de Prensa a retirar un documento extraviado (Cédula obligatoria).',
    requiresDni: true,
    requiresProgram: false,
    supportsMultipleGuests: false,
    defaultDepartment: 'Dpto. de Prensa Radio América',
    accentHex: '#D97706',
    bgTint: 'rgba(217, 119, 6, 0.14)',
    iconName: 'badge',
  },
  {
    id: 'visita_general',
    label: 'Visita General / Reunión Corporativa',
    shortLabel: 'Visita General',
    description:
      'Proveedores, mensajería, clientes o visitas administrativas fuera de la nómina interna.',
    requiresDni: false,
    requiresProgram: false,
    supportsMultipleGuests: false,
    defaultDepartment: 'Recepción / Administración',
    accentHex: '#7C3AED',
    bgTint: 'rgba(124, 58, 237, 0.14)',
    iconName: 'person-pin',
  },
  {
    id: 'otro',
    label: 'Otro Motivo / Trámite Externo',
    shortLabel: 'Otro Motivo',
    description:
      'Otra motivación externa documentada manualmente por recepción.',
    requiresDni: false,
    requiresProgram: false,
    supportsMultipleGuests: false,
    defaultDepartment: 'Recepción General',
    accentHex: '#475569',
    bgTint: 'rgba(71, 85, 105, 0.14)',
    iconName: 'assignment',
  },
];

export const VISIT_CATEGORY_MAP: Record<VisitCategory, VisitCategoryMeta> =
  VISIT_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<VisitCategory, VisitCategoryMeta>
  );

export interface AttendanceStatusMeta {
  id: AttendanceStatus;
  label: string;
  shortLabel: string;
  accentHex: string;
  bgTint: string;
  iconName: 'check-circle' | 'schedule' | 'cancel';
}

export const ATTENDANCE_STATUSES: AttendanceStatusMeta[] = [
  {
    id: 'atendido',
    label: 'Atendido',
    shortLabel: 'Atendido',
    accentHex: '#10B981',
    bgTint: 'rgba(16, 185, 129, 0.14)',
    iconName: 'check-circle',
  },
  {
    id: 'en_espera',
    label: 'En Espera',
    shortLabel: 'En Espera',
    accentHex: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.15)',
    iconName: 'schedule',
  },
  {
    id: 'no_atendido',
    label: 'No Atendido',
    shortLabel: 'No Atendido',
    accentHex: '#EF4444',
    bgTint: 'rgba(239, 68, 68, 0.14)',
    iconName: 'cancel',
  },
];

export const ATTENDANCE_STATUS_MAP: Record<AttendanceStatus, AttendanceStatusMeta> =
  ATTENDANCE_STATUSES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<AttendanceStatus, AttendanceStatusMeta>
  );

export const DEFAULT_RADIO_PROGRAMS: RadioProgram[] = [];

export function formatProgramScheduleLabel(
  prog: Pick<RadioProgram, 'startTime' | 'endTime' | 'daysLabel' | 'scheduleLabel'>
): string {
  const timeRange =
    prog.startTime && prog.endTime
      ? `${prog.startTime} - ${prog.endTime}`
      : prog.startTime || prog.scheduleLabel || '';
  if (prog.daysLabel && timeRange) {
    return `${prog.daysLabel} · ${timeRange}`;
  }
  return timeRange || prog.daysLabel || 'Horario por definir';
}

export function getLocalDateKey(dateInput?: Date | string): string {
  const date =
    dateInput instanceof Date
      ? dateInput
      : dateInput
        ? new Date(dateInput)
        : new Date();
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatTimeHHMM(dateInput?: string | Date): string {
  if (!dateInput) return '--:--';
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export function combineDateAndTimeToIso(dateKey: string, timeHHMM: string): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : getLocalDateKey();
  const match = /^(\d{1,2}):(\d{2})$/.exec((timeHHMM || '').trim());
  const hh = match ? Math.min(23, Math.max(0, Number(match[1]))) : new Date().getHours();
  const min = match ? Math.min(59, Math.max(0, Number(match[2]))) : new Date().getMinutes();
  const [y, m, d] = cleanDate.split('-').map(Number);
  const local = new Date(y, (m || 1) - 1, d || 1, hh, min, 0, 0);
  return local.toISOString();
}

export function formatReceptionDateLabel(dateKey?: string): string {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey || '—';
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export function getEntryHeadcount(entry: ReceptionEntry): number {
  if (entry.visitCategory === 'invitado_programa') {
    const guestArrCount = Array.isArray(entry.programGuests)
      ? entry.programGuests.filter((g) => g.fullName.trim().length > 0).length
      : 0;
    return Math.max(1, guestArrCount, Number(entry.guestCount) || 1);
  }
  return Math.max(1, Number(entry.guestCount) || 1);
}

export function normalizeDniValue(raw?: string): string {
  return (raw || '').trim().toUpperCase().replace(/\s+/g, '');
}
