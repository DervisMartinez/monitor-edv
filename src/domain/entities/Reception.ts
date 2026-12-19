export type VisitCategory =
  | 'invitado_programa'
  | 'servicio_colectivo_prensa'
  | 'retiro_documento_extraviado'
  | 'visita_general'
  | 'otro';

export type AttendanceStatus = 'en_espera' | 'atendido' | 'no_atendido';

export interface ProgramGuestMember {
  id: string;
  fullName: string;
  dni?: string;
  phone?: string;
  roleOrTopic?: string;
}

export interface RadioProgram {
  id: string;
  companyId?: string;
  companyName?: string;
  departmentId?: string;
  departmentName?: string;
  name: string;
  startTime?: string;
  endTime?: string;
  daysLabel?: string;
  scheduleLabel?: string;
  hostName?: string;
  stationName?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface ReceptionEntry {
  id: string;
  visitCategory: VisitCategory;
  visitorFullName: string;
  visitorDni?: string;
  visitorPhone?: string;
  programId?: string;
  programName?: string;
  guestCount: number;
  programGuests?: ProgramGuestMember[];
  visitReasonDetail?: string;
  targetDepartmentId?: string;
  targetDepartmentName?: string;
  hostPerson?: string;
  entryDate: string; // YYYY-MM-DD (local)
  entryAt: string;   // ISO timestamp
  exitAt?: string;   // ISO timestamp
  attendanceStatus: AttendanceStatus;
  attended: boolean;
  attendedAt?: string;
  attendedBy?: string;
  evidenceImageUrl?: string;
  recordedByUserId?: string;
  recordedByName?: string;
  recordedByEmail?: string;
  notes?: string;
  createdAt?: string;
}
