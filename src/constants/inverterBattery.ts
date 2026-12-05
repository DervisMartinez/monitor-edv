import {
  BatteryChargeMode,
  InverterOperationalStatus,
  InverterSystemVoltage,
} from '../domain/entities/InverterBattery';

export interface MustInverterPreset {
  id: string;
  brand: string;
  model: string;
  capacityKw: number;
  systemVoltage: InverterSystemVoltage;
  description: string;
}

export interface MustBatteryPreset {
  id: string;
  brand: string;
  model: string;
  systemVoltage: InverterSystemVoltage;
  nominalVoltageV: number;
  unitCapacityAh: number;
  energyKwh: number;
  recommendedChargeVoltageV: number;
  cutoffVoltageV: number;
  cycleLifeLabel: string;
}

export const MUST_INVERTER_PRESETS: MustInverterPreset[] = [
  {
    id: 'must-pv1800-vhm-5.5kw',
    brand: 'MUST',
    model: 'PV1800 VHM 5.5kW (48V)',
    capacityKw: 5.5,
    systemVoltage: 48,
    description: 'Inversor cargador solar MPPT alta frecuencia 48V con comunicación BMS CAN/RS485.',
  },
  {
    id: 'must-ph1800-plus-5kw',
    brand: 'MUST',
    model: 'PH1800 Plus 5kW (48V)',
    capacityKw: 5.0,
    systemVoltage: 48,
    description: 'Inversor híbrido onda pura 48V compatible con bancos paralelos Must LP1600.',
  },
  {
    id: 'must-ep3000-pro-6kw',
    brand: 'MUST',
    model: 'EP3000 PRO 6kW (48V)',
    capacityKw: 6.0,
    systemVoltage: 48,
    description: 'Inversor de baja frecuencia de alto torque para cargas industriales y respaldo continuo.',
  },
  {
    id: 'must-pv1800-pro-3.2kw',
    brand: 'MUST',
    model: 'PV1800 PRO 3.2kW (24V)',
    capacityKw: 3.2,
    systemVoltage: 24,
    description: 'Inversor cargador solar 24V para oficinas, racks de red y estaciones ligeras.',
  },
];

export const MUST_LP1600_DEFAULT_AH = 200;
export const MUST_LP1600_RATED_CYCLES = 6000;
export const MUST_LP1600_MANUAL_PATH = '/uploads/manuals/Must-LP1600-LiFePO4-Manual.pdf';
export const MUST_LP1600_MANUAL_SOURCE_URL =
  'https://deps.ua/downloads/Documentation/Must-Power/lp16-48100/Must-Power_LP16-48100_En.pdf';

export const MUST_LP1600_PRESETS: MustBatteryPreset[] = [
  {
    id: 'lp16-48200',
    brand: 'MUST',
    model: 'LP1600 LiFePO4 (LP16-48200 · 51.2V 200Ah)',
    systemVoltage: 48,
    nominalVoltageV: 51.2,
    unitCapacityAh: 200,
    energyKwh: 10.24,
    recommendedChargeVoltageV: 58.4,
    cutoffVoltageV: 44.0,
    cycleLifeLabel: '>= 6,000 ciclos @ 80% DOD',
  },
  {
    id: 'lp16-24200',
    brand: 'MUST',
    model: 'LP1600 LiFePO4 (LP16-24200 · 25.6V 200Ah)',
    systemVoltage: 24,
    nominalVoltageV: 25.6,
    unitCapacityAh: 200,
    energyKwh: 5.12,
    recommendedChargeVoltageV: 29.2,
    cutoffVoltageV: 22.0,
    cycleLifeLabel: '>= 6,000 ciclos @ 80% DOD',
  },
  {
    id: 'lp16-48100',
    brand: 'MUST',
    model: 'LP1600 LiFePO4 (LP16-48100 · 51.2V 100Ah)',
    systemVoltage: 48,
    nominalVoltageV: 51.2,
    unitCapacityAh: 100,
    energyKwh: 5.12,
    recommendedChargeVoltageV: 58.4,
    cutoffVoltageV: 44.0,
    cycleLifeLabel: '>= 6,000 ciclos @ 80% DOD',
  },
  {
    id: 'lp16-48300',
    brand: 'MUST',
    model: 'LP1600 LiFePO4 (LP16-48300 · 51.2V 300Ah)',
    systemVoltage: 48,
    nominalVoltageV: 51.2,
    unitCapacityAh: 300,
    energyKwh: 15.36,
    recommendedChargeVoltageV: 58.4,
    cutoffVoltageV: 44.0,
    cycleLifeLabel: '>= 6,000 ciclos @ 80% DOD',
  },
  {
    id: 'lp16-24100',
    brand: 'MUST',
    model: 'LP1600 LiFePO4 (LP16-24100 · 25.6V 100Ah)',
    systemVoltage: 24,
    nominalVoltageV: 25.6,
    unitCapacityAh: 100,
    energyKwh: 2.56,
    recommendedChargeVoltageV: 29.2,
    cutoffVoltageV: 22.0,
    cycleLifeLabel: '>= 6,000 ciclos @ 80% DOD',
  },
];

export const CHARGE_MODE_META: Record<
  BatteryChargeMode,
  {
    label: string;
    shortLabel: string;
    icon: string;
    color: string;
    bgColor: string;
    inverterStatus: InverterOperationalStatus;
  }
> = {
  float_standby: {
    label: 'Flotación / Standby',
    shortLabel: 'Standby',
    icon: 'battery-charging-full',
    color: '#10B981',
    bgColor: 'rgba(16, 185, 129, 0.14)',
    inverterStatus: 'online',
  },
  charging_solar: {
    label: 'Cargando Solar (MPPT)',
    shortLabel: 'Carga Solar',
    icon: 'wb-sunny',
    color: '#0EA5E9',
    bgColor: 'rgba(14, 165, 233, 0.14)',
    inverterStatus: 'charging',
  },
  charging_grid: {
    label: 'Cargando Red / Planta',
    shortLabel: 'Carga Red/Gen',
    icon: 'power',
    color: '#3B82F6',
    bgColor: 'rgba(59, 130, 246, 0.14)',
    inverterStatus: 'charging',
  },
  discharging: {
    label: 'En Descarga (Respaldo)',
    shortLabel: 'Descarga',
    icon: 'flash-on',
    color: '#F59E0B',
    bgColor: 'rgba(245, 158, 11, 0.15)',
    inverterStatus: 'discharging',
  },
  fault: {
    label: 'Alarma BMS / Falla',
    shortLabel: 'Alarma BMS',
    icon: 'warning',
    color: '#EF4444',
    bgColor: 'rgba(239, 68, 68, 0.15)',
    inverterStatus: 'offline',
  },
};

export const INVERTER_STATUS_META: Record<
  InverterOperationalStatus,
  { label: string; color: string; bgColor: string }
> = {
  online: {
    label: 'EN LÍNEA / STANDBY',
    color: '#10B981',
    bgColor: 'rgba(16, 185, 129, 0.14)',
  },
  charging: {
    label: 'CARGANDO BANCO',
    color: '#0EA5E9',
    bgColor: 'rgba(14, 165, 233, 0.14)',
  },
  discharging: {
    label: 'SUMINISTRANDO RESPALDO',
    color: '#F59E0B',
    bgColor: 'rgba(245, 158, 11, 0.15)',
  },
  maintenance: {
    label: 'MANTENIMIENTO',
    color: '#8B5CF6',
    bgColor: 'rgba(139, 92, 246, 0.15)',
  },
  offline: {
    label: 'ALARMA / FUERA DE LÍNEA',
    color: '#EF4444',
    bgColor: 'rgba(239, 68, 68, 0.15)',
  },
};

export interface BatterySocHealth {
  level: 'optimal' | 'normal' | 'low' | 'critical';
  label: string;
  color: string;
  bgColor: string;
  icon: string;
}

export const getBatteryHealthTone = (
  socPct: number,
  lowThreshold = 25,
  criticalThreshold = 15
): BatterySocHealth => {
  const safeSoc = Math.max(0, Math.min(100, Number.isFinite(socPct) ? socPct : 0));
  if (safeSoc <= criticalThreshold) {
    return {
      level: 'critical',
      label: 'CRÍTICO / CORTE BMS',
      color: '#EF4444',
      bgColor: 'rgba(239, 68, 68, 0.15)',
      icon: 'battery-alert',
    };
  }
  if (safeSoc <= lowThreshold) {
    return {
      level: 'low',
      label: 'RESERVA BAJA',
      color: '#F59E0B',
      bgColor: 'rgba(245, 158, 11, 0.15)',
      icon: 'battery-alert',
    };
  }
  if (safeSoc < 60) {
    return {
      level: 'normal',
      label: 'CARGA MEDIA',
      color: '#3B82F6',
      bgColor: 'rgba(59, 130, 246, 0.14)',
      icon: 'battery-std',
    };
  }
  return {
    level: 'optimal',
    label: 'CARGA ÓPTIMA',
    color: '#10B981',
    bgColor: 'rgba(16, 185, 129, 0.14)',
    icon: 'battery-full',
  };
};

export const getExpectedVoltageRange = (
  systemVoltage: InverterSystemVoltage
): { minV: number; maxV: number; nominalV: number; chargeV: number; cutoffV: number } => {
  if (systemVoltage === 24) {
    return { minV: 21.0, maxV: 30.0, nominalV: 25.6, chargeV: 29.2, cutoffV: 22.0 };
  }
  return { minV: 42.0, maxV: 60.0, nominalV: 51.2, chargeV: 58.4, cutoffV: 44.0 };
};

export const getLocalDateKey = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
