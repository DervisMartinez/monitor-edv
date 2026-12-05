export type InverterSystemVoltage = 24 | 48;

export type InverterOperationalStatus =
  | 'online'
  | 'discharging'
  | 'charging'
  | 'maintenance'
  | 'offline';

export type BatteryChargeMode =
  | 'float_standby'
  | 'charging_solar'
  | 'charging_grid'
  | 'discharging'
  | 'fault';

export interface BatteryModuleReading {
  moduleIndex: number;
  moduleLabel: string;
  socPct: number;
  voltageV?: number;
  temperatureC?: number;
  cyclesCount?: number;
  status?: 'normal' | 'warning' | 'alarm';
}

export interface InverterSystem {
  id: string;
  name: string;
  brand: string;
  inverterModel: string;
  inverterCapacityKw: number;
  serialNumber?: string;

  // Banco de Baterías Must LP1600 Rechargeable LiFePO4
  batteryBrand: string;
  batteryModel: string;
  systemVoltage: InverterSystemVoltage;
  nominalVoltageV: number;
  batteryCount: number; // Cantidad de módulos LP1600 en paralelo (1 - 15+)
  unitCapacityAh: number; // Capacidad por módulo (ej: 200Ah estándar LP1600)
  totalCapacityKwh: number;
  lowBatteryThresholdPct: number; // Umbral alerta temprana (ej: 25%)
  criticalBatteryThresholdPct: number; // Umbral crítico cercano a corte BMS (ej: 15%)
  ratedCycleLife?: number; // Vida útil nominal (ej: 6000 ciclos)

  // Estado y última lectura reportada
  status: InverterOperationalStatus;
  currentSocPct: number;
  currentVoltageV?: number;
  currentCycles?: number;
  lastReportAt?: string;

  // Organización corporativa
  companyId?: string;
  companyName?: string;
  departmentId?: string;
  departmentName?: string;
  location?: string;

  customImageUri?: string;
  notes?: string;
  createdAt?: string;
}

export interface BatteryPercentageReport {
  id: string;
  inverterId: string;
  inverterName?: string;
  companyId?: string;
  companyName?: string;
  departmentId?: string;
  departmentName?: string;

  reportDate: string; // YYYY-MM-DD
  reportedAt: string; // ISO timestamp
  socPct: number; // 0 - 100 %
  cyclesCount?: number; // Ciclos acumulados registrados en BMS
  voltageV?: number;
  chargeMode: BatteryChargeMode;
  loadPct?: number;
  powerWatts?: number;
  temperatureC?: number;

  // Desglose opcional por módulo LP1600 en paralelo
  moduleReadings?: BatteryModuleReading[];

  // Captura/foto de pantalla del inversor Must o BMS LP1600
  evidenceImageUrl?: string;

  reportedByUserId?: string;
  reportedByName?: string;
  reportedByEmail?: string;
  notes?: string;
  createdAt?: string;
}
