import React, { createContext, useState, useContext, ReactNode, useEffect, useMemo, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { 
  Generator, 
  GeneratorService, 
  HorometerRecord, 
  PowerOutage, 
  AppUser,
  AppUserRole,
  GeneratorComponentType,
  Company,
  Department
} from '../../domain/entities/Generator';
import {
  RadioProgram,
  ReceptionEntry,
  VisitCategory,
  AttendanceStatus,
  ProgramGuestMember,
} from '../../domain/entities/Reception';
import { DEFAULT_RADIO_PROGRAMS, getLocalDateKey } from '../../constants/reception';
import { 
  Vehicle, 
  VehicleType, 
  VehicleStatus, 
  VehicleServiceRecord, 
  VehicleOdometerRecord, 
  VehicleComponentType,
  VehicleDocument
} from '../../domain/entities/Vehicle';
import {
  InverterSystem,
  InverterOperationalStatus,
  InverterSystemVoltage,
  BatteryPercentageReport,
  BatteryChargeMode,
  BatteryModuleReading,
} from '../../domain/entities/InverterBattery';
import { CHARGE_MODE_META } from '../../constants/inverterBattery';
import { GENERATOR_CATALOG } from '../../data/catalog';
import { MOTO_CATALOG, CAR_CATALOG, ALL_VEHICLE_CATALOG } from '../../data/vehicleCatalog';
import { supabase } from '../../data/supabaseClient';
import {
  fetchDbSyncBundle,
  fetchDbVersion,
  resolveBackendBase,
  subscribeDbEvents,
} from '../../services/backendGateway';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Initial Companies
export const DEFAULT_COMPANIES: Company[] = [
  {
    id: 'comp-edv-central',
    name: 'Empresas del Valle S.A.',
    description: 'Sede Principal Corporativa',
    imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'comp-agro-valle',
    name: 'Agropecuaria El Valle',
    description: 'Complejo Agroindustrial y Silos',
    imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'comp-logistica-valle',
    name: 'Transportes & Logística Valle',
    description: 'Flota y Distribución Regional',
    imageUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
];

// Initial Departments
export const DEFAULT_DEPARTMENTS: Department[] = [
  {
    id: 'dep-infraestructura',
    companyId: 'comp-edv-central',
    name: 'Infraestructura & Operaciones',
    description: 'Edificio Central y Servicios Generales',
    imageUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'dep-tecnologia',
    companyId: 'comp-edv-central',
    name: 'Tecnología & DataCenter',
    description: 'Centro de Datos y Telecomunicaciones',
    imageUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'dep-planta-procesos',
    companyId: 'comp-agro-valle',
    name: 'Planta de Procesamiento',
    description: 'Línea de producción continua',
    imageUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'dep-mantenimiento-silos',
    companyId: 'comp-agro-valle',
    name: 'Mantenimiento & Silos',
    description: 'Área de almacenamiento de grano',
    imageUrl: 'https://images.unsplash.com/photo-1595246140625-573b715d11dc?auto=format&fit=crop&w=600&q=80',
    createdAt: new Date().toISOString(),
  },
];

// Default initial generator fleet
// Flota base inicial de plantas eléctricas (inicia en 0.0 hrs para lecturas reales)
const DEFAULT_GENERATORS: Generator[] = [
  {
    id: 'gen-blue-power-c125',
    name: 'Planta Principal Sede Central',
    brand: 'Blue Power Generation',
    model: 'C125',
    capacityKva: 125,
    fuelType: 'diesel',
    currentHours: 0.0,
    serviceIntervalHours: 200,
    lastServiceHours: 0.0,
    location: 'Sala de Máquinas - Edificio Central',
    serialNumber: 'BPG-2024-C125-089',
    catalogImageRes: GENERATOR_CATALOG[0].imageRes,
    status: 'standby',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-infraestructura',
    departmentName: 'Infraestructura & Operaciones',
  },
  {
    id: 'gen-blue-power-c75',
    name: 'Planta Respaldo Servidores / DataCenter',
    brand: 'Blue Power Generation',
    model: 'C75',
    capacityKva: 75,
    fuelType: 'diesel',
    currentHours: 0.0,
    serviceIntervalHours: 200,
    lastServiceHours: 0.0,
    location: 'Sótano 1 - Área Técnica',
    serialNumber: 'BPG-2024-C75-014',
    catalogImageRes: GENERATOR_CATALOG[1].imageRes,
    status: 'standby',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-tecnologia',
    departmentName: 'Tecnología & DataCenter',
  },
];

// Sin datos ficticios - Las bitácoras inician vacías para registrar eventos reales en vivo
const DEFAULT_OUTAGES: PowerOutage[] = [];
const DEFAULT_HOROMETER_LOGS: HorometerRecord[] = [];
const DEFAULT_SERVICES: GeneratorService[] = [];

export const isCarVehicle = (v?: { brand?: string; model?: string; vehicleType?: string } | null): boolean => {
  if (!v) return false;
  if (v.vehicleType === 'car') return true;
  if (v.vehicleType === 'moto') return false;
  const brand = (v.brand || '').trim().toLowerCase();
  const model = (v.model || '').trim().toLowerCase();
  if (brand.includes('chevrolet') || model.includes('optra')) return true;
  if (
    brand.includes('toyota') || 
    brand.includes('ford') || 
    brand.includes('renault') || 
    brand.includes('volkswagen') || 
    brand.includes('hyundai') || 
    brand.includes('nissan') || 
    brand.includes('fiat') || 
    brand.includes('mack') || 
    brand.includes('isuzu')
  ) {
    return true;
  }
  return false;
};

// Flota base inicial de vehículos de la empresa (Garage Corporativo EDV)
export const DEFAULT_VEHICLES: Vehicle[] = [
  {
    id: 'veh-keeway-horse-01',
    name: 'Moto 01 - Mensajería & Supervisión',
    brand: 'EMPIRE KEEWAY',
    model: 'New Horse 150',
    year: 2024,
    plate: 'AB1C23D',
    vehicleType: 'moto',
    category: 'Mensajería / Trabajo',
    currentOdometer: 14250,
    status: 'operativo',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-infraestructura',
    departmentName: 'Infraestructura & Operaciones',
    assignedUserId: 'user-op-carlos',
    assignedUserName: 'Carlos Mendoza',
    assignedUserEmail: 'carlos.mendoza@empresasdelvalle.com',
    driverDni: 'V-19.482.310',
    driverPhone: '+58 412-4458912',
    driverBloodType: 'O+',
    driverLicenseGrade: '2do Grado (Motos)',
    driverEmergencyContact: 'María de Mendoza (Esposa)',
    driverEmergencyPhone: '+58 414-3217788',
    driverCity: 'Valencia, Edo. Carabobo',
    catalogImageRes: MOTO_CATALOG[0].imageRes,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'veh-toyota-samurai-01',
    name: 'Unidad 02 - Toyota 4x4 Cuadrilla',
    brand: 'TOYOTA',
    model: 'Samurai FJ60',
    year: 1982,
    plate: 'XYZ-789',
    vehicleType: 'car',
    category: 'SUV / 4x4 Todo Terreno',
    currentOdometer: 248300,
    status: 'operativo',
    companyId: 'comp-logistica-valle',
    companyName: 'Transportes & Logística Valle',
    departmentId: 'dep-infraestructura',
    departmentName: 'Infraestructura & Operaciones',
    assignedUserId: 'user-tec-roberto',
    assignedUserName: 'Roberto Gómez',
    assignedUserEmail: 'roberto.gomez@empresasdelvalle.com',
    driverDni: 'V-15.839.104',
    driverPhone: '+58 414-9824510',
    driverBloodType: 'A+',
    driverLicenseGrade: '5to Grado (Carga y 4x4)',
    driverEmergencyContact: 'Elena Gómez (Hermana)',
    driverEmergencyPhone: '+58 424-4091122',
    driverCity: 'Valencia, Edo. Carabobo',
    catalogImageRes: CAR_CATALOG[0].imageRes,
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_VEHICLE_SERVICES: VehicleServiceRecord[] = [
  {
    id: 'vs-01',
    vehicleId: 'veh-keeway-horse-01',
    userId: 'user-op-carlos',
    userEmail: 'carlos.mendoza@empresasdelvalle.com',
    type: 'oil',
    date: '2026-11-01',
    odometer: 13000,
    costUSD: 12,
    performedBy: 'Taller Central EDV',
    notes: 'Cambio de aceite 20W-50 4T JASO MA2',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vs-fuel-01',
    vehicleId: 'veh-keeway-horse-01',
    userId: 'user-op-carlos',
    userEmail: 'carlos.mendoza@empresasdelvalle.com',
    type: 'fuel',
    date: '2026-11-12',
    odometer: 14100,
    costUSD: 5.5,
    liters: 11,
    performedBy: 'E/S Bohío Internacional',
    notes: 'Tanque lleno Gasolina 95 Octanos (11 Litros)',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vs-02',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    userEmail: 'roberto.gomez@empresasdelvalle.com',
    type: 'oil',
    date: '2026-10-25',
    odometer: 245000,
    costUSD: 45,
    performedBy: 'Taller Mecánico El Valle',
    notes: 'Cambio de aceite 20W-50 y filtro de aceite motor 2F',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vs-03',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    userEmail: 'roberto.gomez@empresasdelvalle.com',
    type: 'brakes_front',
    date: '2026-09-15',
    odometer: 240000,
    costUSD: 35,
    performedBy: 'Frenos La Victoria',
    notes: 'Pastillas de freno delanteras nuevas y rectificación',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vs-fuel-02',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    userEmail: 'roberto.gomez@empresasdelvalle.com',
    type: 'fuel',
    date: '2026-11-14',
    odometer: 248150,
    costUSD: 40,
    liters: 80,
    performedBy: 'E/S El Prado',
    notes: 'Carga completa ruta agrícola y silos (80 Litros)',
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_VEHICLE_ODOMETERS: VehicleOdometerRecord[] = [
  {
    id: 'vo-01',
    vehicleId: 'veh-keeway-horse-01',
    userId: 'user-op-carlos',
    userEmail: 'Carlos Mendoza',
    odometer: 14250,
    deltaKm: 1250,
    date: new Date().toISOString(),
    notes: 'Lectura semanal de odómetro - Mensajería sede central',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vo-02',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    userEmail: 'Roberto Gómez',
    odometer: 248300,
    deltaKm: 3300,
    date: new Date().toISOString(),
    notes: 'Inspección de ruta agrícola y silos',
    createdAt: new Date().toISOString(),
  },
];

// Billetera Legal / Papeles de Vehículos y Pilotos de la Flota
export const DEFAULT_VEHICLE_DOCUMENTS: VehicleDocument[] = [
  {
    id: 'vdoc-01',
    vehicleId: 'veh-keeway-horse-01',
    userId: 'user-op-carlos',
    driverName: 'Carlos Mendoza',
    docCategory: 'vehicle',
    title: 'Carnet de Circulación',
    docNumber: 'INTT-MOTO-2024-88912',
    issueDate: '2024-03-10',
    expiryDate: '2027-03-10',
    isPermanent: false,
    notes: 'Certificado de registro original a nombre de Empresas del Valle S.A.',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vdoc-02',
    vehicleId: 'veh-keeway-horse-01',
    userId: 'user-op-carlos',
    driverName: 'Carlos Mendoza',
    docCategory: 'vehicle',
    title: 'Póliza de Seguro RCV',
    docNumber: 'RCV-SEG-992014',
    issueDate: '2026-01-15',
    expiryDate: '2027-01-15',
    isPermanent: false,
    notes: 'Póliza de Responsabilidad Civil de Vehículos + Asistencia Vial',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vdoc-03',
    vehicleId: 'veh-keeway-horse-01',
    userId: 'user-op-carlos',
    driverName: 'Carlos Mendoza',
    docCategory: 'driver',
    title: 'Licencia de Conducir',
    docNumber: 'V-19482310-2G',
    issueDate: '2023-06-20',
    expiryDate: '2028-06-20',
    isPermanent: false,
    notes: 'Licencia de 2do Grado para motocicletas corporativas',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vdoc-04',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    driverName: 'Roberto Gómez',
    docCategory: 'vehicle',
    title: 'Título de Propiedad',
    docNumber: 'INTT-TIT-1982-FJ60-4410',
    issueDate: '2018-05-12',
    expiryDate: 'PERMANENTE',
    isPermanent: true,
    notes: 'Título de Propiedad Corporativo - Transportes & Logística Valle',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vdoc-05',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    driverName: 'Roberto Gómez',
    docCategory: 'vehicle',
    title: 'Póliza de Seguro RCV',
    docNumber: 'RCV-FLOTA-448102',
    issueDate: '2025-12-01',
    expiryDate: '2026-12-01',
    isPermanent: false,
    notes: 'Póliza Corporativa Todo Riesgo / RCV Flota Pesada y 4x4',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'vdoc-06',
    vehicleId: 'veh-toyota-samurai-01',
    userId: 'user-tec-roberto',
    driverName: 'Roberto Gómez',
    docCategory: 'driver',
    title: 'Certificado Médico Vial',
    docNumber: 'CMV-CAR-774120',
    issueDate: '2025-08-10',
    expiryDate: '2027-08-10',
    isPermanent: false,
    notes: 'Certificado médico para conducir vehículos de 5to grado (Tipiaje: A+)',
    createdAt: new Date().toISOString(),
  },
];

// Super Administrador oficial + usuarios iniciales con plantas y datos de piloto asignados
export const DEFAULT_APP_USERS: AppUser[] = [
  {
    id: 'user-admin-edv',
    email: 'admin@empresasdelvalle.com',
    fullName: 'Super Administrador Empresas del Valle',
    role: 'superadmin',
    password: 'admin123',
    assignedGeneratorId: 'gen-blue-power-c125',
    assignedGeneratorName: 'Planta Principal Sede Central',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-infraestructura',
    departmentName: 'Infraestructura & Operaciones',
    dni: 'V-14.220.890',
    phone: '+58 412-4001000',
    bloodType: 'O+',
    licenseGrade: '5to Grado',
    emergencyContactName: 'Central de Seguridad EDV',
    emergencyContactPhone: '+58 241-8500000',
    city: 'Valencia, Edo. Carabobo',
    lastActive: 'En línea',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-op-edv',
    email: 'operador@empresasdelvalle.com.ve',
    fullName: 'Operador de Turno Empresas del Valle',
    role: 'operador',
    password: 'operador2026',
    assignedGeneratorId: 'gen-blue-power-c125',
    assignedGeneratorName: 'Planta Principal Sede Central',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-infraestructura',
    departmentName: 'Infraestructura & Operaciones',
    dni: 'V-20.115.640',
    phone: '+58 412-8801234',
    bloodType: 'O+',
    licenseGrade: '3er Grado (Automóviles)',
    emergencyContactName: 'Supervisor de Guardia EDV',
    emergencyContactPhone: '+58 414-4002211',
    city: 'Valencia, Edo. Carabobo',
    lastActive: 'En línea',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-op-carlos',
    email: 'carlos.mendoza@empresasdelvalle.com',
    fullName: 'Carlos Mendoza',
    role: 'operador',
    password: 'operador2026',
    assignedGeneratorId: 'gen-blue-power-c125',
    assignedGeneratorName: 'Planta Principal Sede Central',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-infraestructura',
    departmentName: 'Infraestructura & Operaciones',
    dni: 'V-19.482.310',
    phone: '+58 412-4458912',
    bloodType: 'O+',
    licenseGrade: '2do Grado (Motos)',
    emergencyContactName: 'María de Mendoza (Esposa)',
    emergencyContactPhone: '+58 414-3217788',
    city: 'Valencia, Edo. Carabobo',
    lastActive: 'Hoy, 08:30 AM',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-tec-roberto',
    email: 'roberto.gomez@empresasdelvalle.com',
    fullName: 'Roberto Gómez',
    role: 'tecnico',
    password: 'tecnico2026',
    assignedGeneratorId: 'gen-blue-power-c75',
    assignedGeneratorName: 'Planta Respaldo Servidores / DataCenter',
    companyId: 'comp-edv-central',
    companyName: 'Empresas del Valle S.A.',
    departmentId: 'dep-tecnologia',
    departmentName: 'Tecnología & DataCenter',
    dni: 'V-15.839.104',
    phone: '+58 414-9824510',
    bloodType: 'A+',
    licenseGrade: '5to Grado (Carga y 4x4)',
    emergencyContactName: 'Elena Gómez (Hermana)',
    emergencyContactPhone: '+58 424-4091122',
    city: 'Valencia, Edo. Carabobo',
    lastActive: 'Ayer, 04:15 PM',
    createdAt: new Date().toISOString(),
  },
];

export interface GeneratorContextType {
  // Generator Fleet
  generators: Generator[];
  activeGenerator: Generator | null;
  myMoto: Generator | null; // Compatibility alias for activeGenerator
  motos: Generator[];       // Compatibility alias for generators
  isLoaded: boolean;
  isAddingMoto: boolean;
  setIsAddingMoto: (val: boolean) => void;

  // Real-time Records
  horometerLogs: HorometerRecord[];
  outages: PowerOutage[];
  services: GeneratorService[];
  records: GeneratorService[]; // Compatibility alias for services
  activeOutage: PowerOutage | null;

  // User Management
  appUsers: AppUser[];
  currentUser: { 
    id: string; 
    email: string; 
    fullName: string; 
    role: AppUserRole;
    assignedGeneratorId?: string;
    assignedGeneratorIds?: string[];
    assignedGeneratorName?: string;
    assignedGeneratorNames?: string[];
    companyId?: string;
    companyName?: string;
    departmentId?: string;
    departmentName?: string;
    dni?: string;
    phone?: string;
    bloodType?: string;
    licenseGrade?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    city?: string;
  } | null;
  userGenerators: Generator[];
  isSuperUser: boolean;
  isReceptionUser: boolean;
  isAuthenticated: boolean;
  hasSyncedOnce: boolean;
  syncNow: () => Promise<void>;

  // Companies & Departments
  companies: Company[];
  departments: Department[];
  saveCompany: (company: Company) => Promise<void>;
  deleteCompany: (id: string) => Promise<void>;
  saveDepartment: (dept: Department) => Promise<void>;
  deleteDepartment: (id: string) => Promise<void>;

  // Actions
  selectGenerator: (id: string) => void;
  selectMoto: (id: string) => void;
  saveGenerator: (generator: Generator) => Promise<void>;
  saveMoto: (generator: Generator) => Promise<void>;
  updateGenerator: (updates: Partial<Generator>, targetId?: string) => Promise<void>;
  updateMoto: (updates: Partial<Generator>) => Promise<void>;
  deleteGenerator: (id: string) => Promise<{ success: boolean; error?: string }>;
  deleteMoto: (id: string) => Promise<{ success: boolean; error?: string }>;

  // Horometer Actions
  updateHorometer: (newHours: number, notes?: string) => Promise<{ success: boolean; delta: number }>;

  // Power Outage Actions
  startOutage: (notes?: string) => Promise<PowerOutage>;
  endOutage: (outageId?: string, notes?: string) => Promise<PowerOutage | null>;
  addOutage: (outage: Omit<PowerOutage, 'id' | 'createdAt'>) => Promise<void>;
  updateOutage: (id: string, updates: Partial<PowerOutage>) => Promise<void>;
  deleteOutage: (id: string) => Promise<void>;

  // Service Actions (NO COST)
  addService: (service: Omit<GeneratorService, 'id' | 'createdAt'>) => Promise<void>;
  addRecord: (service: GeneratorService) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;

  // Superuser Admin Actions
  createAppUser: (userData: { 
    email: string; 
    password?: string; 
    fullName: string; 
    role: AppUserRole; 
    assignedGeneratorId?: string;
    assignedGeneratorIds?: string[];
    assignedGeneratorName?: string;
    assignedGeneratorNames?: string[];
    companyId?: string;
    companyName?: string;
    departmentId?: string;
    departmentName?: string;
  }) => Promise<{ success: boolean; user?: AppUser; error?: string }>;
  updateAppUser: (id: string, updates: Partial<AppUser>) => Promise<void>;
  deleteAppUser: (id: string) => Promise<void>;
  unassignGeneratorFromUser: (userId: string, generatorId: string) => Promise<void>;

  // Auth
  logout: () => Promise<void>;
  loginDirectly: (
    email: string, 
    fullName?: string, 
    role?: AppUserRole,
    assignedGeneratorId?: string,
    assignedGeneratorName?: string,
    explicitUserId?: string,
    extraUser?: Partial<AppUser>
  ) => Promise<void>;

  // Vehicle Fleet (Garage Corporativo)
  vehicles: Vehicle[];
  userVehicles: Vehicle[];
  hasAssignedVehicles: boolean;
  activeVehicle: Vehicle | null;
  selectVehicle: (id: string) => void;
  vehicleServices: VehicleServiceRecord[];
  vehicleOdometerLogs: VehicleOdometerRecord[];
  vehicleDocuments: VehicleDocument[];
  saveVehicle: (vehicle: Vehicle) => Promise<void>;
  updateVehicle: (id: string, updates: Partial<Vehicle>) => Promise<void>;
  deleteVehicle: (id: string) => Promise<{ success: boolean; error?: string }>;
  addVehicleService: (record: Omit<VehicleServiceRecord, 'id' | 'createdAt'>) => Promise<void>;
  deleteVehicleService: (id: string) => Promise<void>;
  addVehicleOdometer: (record: Omit<VehicleOdometerRecord, 'id' | 'createdAt'>) => Promise<{ success: boolean; delta: number }>;
  saveVehicleDocument: (doc: VehicleDocument) => Promise<void>;
  updateVehicleDocument: (id: string, updates: Partial<VehicleDocument>) => Promise<void>;
  deleteVehicleDocument: (id: string) => Promise<void>;

  // Inverters & Must LP1600 LiFePO4 Battery Reports (Web Panel)
  inverters: InverterSystem[];
  batteryReports: BatteryPercentageReport[];
  saveInverter: (inverter: InverterSystem) => Promise<void>;
  updateInverter: (id: string, updates: Partial<InverterSystem>) => Promise<void>;
  deleteInverter: (id: string) => Promise<{ success: boolean; error?: string }>;
  addBatteryReport: (
    report: Omit<BatteryPercentageReport, 'id' | 'createdAt'>
  ) => Promise<BatteryPercentageReport>;
  updateBatteryReport: (id: string, updates: Partial<BatteryPercentageReport>) => Promise<void>;
  deleteBatteryReport: (id: string) => Promise<void>;

  // Asistencia y Recepción (Panel Web Recepción / Superadmin)
  radioPrograms: RadioProgram[];
  receptionEntries: ReceptionEntry[];
  saveRadioProgram: (program: RadioProgram) => Promise<void>;
  deleteRadioProgram: (id: string) => Promise<void>;
  addReceptionEntry: (
    entry: Omit<ReceptionEntry, 'id' | 'createdAt'>
  ) => Promise<ReceptionEntry>;
  updateReceptionEntry: (id: string, updates: Partial<ReceptionEntry>) => Promise<void>;
  deleteReceptionEntry: (id: string) => Promise<void>;
}

const GeneratorContext = createContext<GeneratorContextType | undefined>(undefined);

export const MotoProvider = ({ children }: { children: ReactNode }) => {
  const [generators, setGenerators] = useState<Generator[]>([]);
  const [activeGeneratorId, setActiveGeneratorId] = useState<string>('');
  const [horometerLogs, setHorometerLogs] = useState<HorometerRecord[]>([]);
  const [outages, setOutages] = useState<PowerOutage[]>([]);
  const [services, setServices] = useState<GeneratorService[]>([]);
  const [appUsers, setAppUsers] = useState<AppUser[]>(DEFAULT_APP_USERS);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string>('');
  const [vehicleServices, setVehicleServices] = useState<VehicleServiceRecord[]>([]);
  const [vehicleOdometerLogs, setVehicleOdometerLogs] = useState<VehicleOdometerRecord[]>([]);
  const [vehicleDocuments, setVehicleDocuments] = useState<VehicleDocument[]>([]);
  const [inverters, setInverters] = useState<InverterSystem[]>([]);
  const [batteryReports, setBatteryReports] = useState<BatteryPercentageReport[]>([]);
  const [radioPrograms, setRadioPrograms] = useState<RadioProgram[]>(DEFAULT_RADIO_PROGRAMS);
  const [receptionEntries, setReceptionEntries] = useState<ReceptionEntry[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasSyncedOnce, setHasSyncedOnce] = useState(false);
  const [isAddingMoto, setIsAddingMoto] = useState(false);
  const [sessionUser, setSessionUser] = useState<any>(null);

  // Current user info and role (prioritizing real matched app_user ID & profile)
  const currentUser = useMemo(() => {
    const email = (sessionUser?.email || 'admin@empresasdelvalle.com').trim().toLowerCase();
    const isSuper = email.includes('admin') || email.includes('super') || email.includes('gerencia');
    const isRecEmail = email.includes('recepcion');
    const matched = appUsers.find(u => u.email.toLowerCase() === email);

    let assignedIds: string[] = [];
    if (matched) {
      if (matched.assignedGeneratorIds && matched.assignedGeneratorIds.length > 0) {
        assignedIds = matched.assignedGeneratorIds;
      } else if (matched.assignedGeneratorId) {
        assignedIds = [matched.assignedGeneratorId];
      }
    } else if (Array.isArray(sessionUser?.user_metadata?.assigned_generator_ids) && sessionUser.user_metadata.assigned_generator_ids.length > 0) {
      assignedIds = sessionUser.user_metadata.assigned_generator_ids;
    } else if (sessionUser?.user_metadata?.assigned_generator) {
      assignedIds = [sessionUser.user_metadata.assigned_generator];
    }

    return {
      id: matched?.id || sessionUser?.id || 'admin-001',
      email,
      fullName: matched?.fullName || (
        sessionUser?.user_metadata?.first_name
          ? `${sessionUser.user_metadata.first_name} ${sessionUser.user_metadata.last_name || ''}`.trim()
          : 'Super Administrador Empresas del Valle'
      ),
      role: (matched?.role || sessionUser?.user_metadata?.role || (isSuper ? 'superadmin' : isRecEmail ? 'recepcion' : 'operador')) as AppUserRole,
      assignedGeneratorId: matched?.assignedGeneratorId || assignedIds[0] || sessionUser?.user_metadata?.assigned_generator,
      assignedGeneratorIds: assignedIds,
      assignedGeneratorName: matched?.assignedGeneratorName || sessionUser?.user_metadata?.assigned_generator_name,
      assignedGeneratorNames: matched?.assignedGeneratorNames || [],
      companyId: matched?.companyId || sessionUser?.user_metadata?.company_id,
      companyName: matched?.companyName || sessionUser?.user_metadata?.company_name,
      departmentId: matched?.departmentId || sessionUser?.user_metadata?.department_id,
      departmentName: matched?.departmentName || sessionUser?.user_metadata?.department_name,
      dni: matched?.dni,
      phone: matched?.phone,
      bloodType: matched?.bloodType,
      licenseGrade: matched?.licenseGrade,
      emergencyContactName: matched?.emergencyContactName,
      emergencyContactPhone: matched?.emergencyContactPhone,
      city: matched?.city,
    };
  }, [sessionUser, appUsers]);

  const isSuperUser = currentUser.role === 'superadmin';
  const isReceptionUser = currentUser.role === 'recepcion';

  // Plantas permitidas según oficina / asignación del usuario
  const userGenerators = useMemo(() => {
    if (generators.length === 0) return [];
    if (isSuperUser) return generators;
    if (currentUser.assignedGeneratorIds && currentUser.assignedGeneratorIds.length > 0) {
      return generators.filter(g => currentUser.assignedGeneratorIds!.includes(g.id));
    }
    if (currentUser.assignedGeneratorId) {
      return generators.filter(g => g.id === currentUser.assignedGeneratorId);
    }
    if (currentUser.companyId) {
      return generators.filter(
        g => g.companyId === currentUser.companyId && (!currentUser.departmentId || g.departmentId === currentUser.departmentId)
      );
    }
    return [];
  }, [generators, isSuperUser, currentUser]);

  // Active generator memo (nunca expone plantas de otra oficina a un operador)
  const activeGenerator = useMemo(() => {
    const pool = isSuperUser ? generators : userGenerators;
    if (pool.length === 0) return null;
    return pool.find(g => g.id === activeGeneratorId) || pool[0] || null;
  }, [generators, userGenerators, isSuperUser, activeGeneratorId]);

  // Active ongoing outage for the active generator
  const activeOutage = useMemo(() => {
    if (!activeGenerator) return null;
    return outages.find(o => o.generatorId === activeGenerator.id && !o.endTime) || null;
  }, [outages, activeGenerator]);

  // Vehículos asignados específicamente al usuario autenticado desde el panel web (8081)
  const userVehicles = useMemo(() => {
    if (!sessionUser || vehicles.length === 0) return [];
    const uid = currentUser.id;
    const altUid = sessionUser?.id;
    const uEmail = (currentUser.email || '').trim().toLowerCase();
    return vehicles.filter(v => {
      if (v.assignedUserId && (v.assignedUserId === uid || (altUid && v.assignedUserId === altUid))) {
        return true;
      }
      if (v.assignedUserEmail && uEmail && v.assignedUserEmail.trim().toLowerCase() === uEmail) {
        return true;
      }
      return false;
    });
  }, [vehicles, sessionUser, currentUser]);

  const hasAssignedVehicles = userVehicles.length > 0;

  const activeVehicle = useMemo(() => {
    if (userVehicles.length === 0) return null;
    return userVehicles.find(v => v.id === activeVehicleId) || userVehicles[0] || null;
  }, [userVehicles, activeVehicleId]);

  useEffect(() => {
    if (userVehicles.length > 0 && !userVehicles.some(v => v.id === activeVehicleId)) {
      setActiveVehicleId(userVehicles[0].id);
    }
  }, [userVehicles, activeVehicleId]);

  const isSyncingRef = useRef(false);
  const pendingSyncRef = useRef(false);
  const syncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncHashesRef = useRef<Record<string, string>>({});
  const lastDbVersionRef = useRef<number | null>(null);

  const scheduleSync = (delayMs = 250) => {
    if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
    syncDebounceRef.current = setTimeout(() => {
      syncFromSupabase();
    }, delayMs);
  };

  const handleDbMutationResult = (res: { error?: any } | null | undefined, label: string) => {
    if (res?.error) {
      console.warn(`[Sync ${label}]`, res.error?.message || res.error);
    } else {
      scheduleSync(150);
    }
  };

  // Sincronizar automáticamente la planta activa con alguna de las asignadas al operador/técnico
  useEffect(() => {
    if (isSuperUser) return;
    if (userGenerators.length > 0 && !userGenerators.some(g => g.id === activeGeneratorId)) {
      setActiveGeneratorId(userGenerators[0].id);
    }
  }, [isSuperUser, userGenerators, activeGeneratorId]);

  // Persistence Load on Mount
  useEffect(() => {
    let isMounted = true;
    const initializeData = async () => {
      try {
        // 1. Check Supabase auth session or offline fallback session
        const { data: { session } } = await supabase.auth.getSession();
        if (!isMounted) return;
        if (session?.user) {
          setSessionUser(session.user);
        } else {
          const savedLocalSession = await AsyncStorage.getItem('@edv_auth_session');
          if (savedLocalSession && isMounted) {
            try {
              setSessionUser(JSON.parse(savedLocalSession));
            } catch {}
          }
        }

        // 2. Load cached local storage
        const [savedGens, savedLogs, savedOutages, savedServices, savedUsers, savedActiveId, savedActiveVehId, savedCompanies, savedDepts, savedVehicles, savedVehServices, savedVehOdometers, savedVehDocs, savedInverters, savedBatteryReports, savedRadioPrograms, savedReceptionEntries] = await Promise.all([
          AsyncStorage.getItem('@generators_fleet'),
          AsyncStorage.getItem('@horometer_logs'),
          AsyncStorage.getItem('@power_outages'),
          AsyncStorage.getItem('@generator_services'),
          AsyncStorage.getItem('@app_users'),
          AsyncStorage.getItem('@active_generator_id'),
          AsyncStorage.getItem('@active_vehicle_id'),
          AsyncStorage.getItem('@edv_companies'),
          AsyncStorage.getItem('@edv_departments'),
          AsyncStorage.getItem('@edv_vehicles'),
          AsyncStorage.getItem('@edv_vehicle_services'),
          AsyncStorage.getItem('@edv_vehicle_odometers'),
          AsyncStorage.getItem('@edv_vehicle_documents'),
          AsyncStorage.getItem('@edv_inverters'),
          AsyncStorage.getItem('@edv_battery_reports'),
          AsyncStorage.getItem('@edv_radio_programs'),
          AsyncStorage.getItem('@edv_reception_entries'),
        ]);

        if (savedGens) {
          try {
            const parsed = JSON.parse(savedGens);
            if (Array.isArray(parsed)) {
              const mapped = parsed.map(g => {
                const catalogMatch = GENERATOR_CATALOG.find(c => c.brand.toLowerCase() === (g.brand || '').toLowerCase() && c.model.toLowerCase() === (g.model || '').toLowerCase());
                return {
                  ...g,
                  catalogImageRes: catalogMatch ? catalogMatch.imageRes : (g.catalogImageRes || GENERATOR_CATALOG[0].imageRes)
                };
              });
              setGenerators(mapped);
            }
          } catch {}
        }

        if (savedLogs) {
          try {
            const parsed = JSON.parse(savedLogs);
            if (Array.isArray(parsed)) setHorometerLogs(parsed);
          } catch {}
        }

        if (savedOutages) {
          try {
            const parsed = JSON.parse(savedOutages);
            if (Array.isArray(parsed)) setOutages(parsed);
          } catch {}
        }

        if (savedServices) {
          try {
            const parsed = JSON.parse(savedServices);
            if (Array.isArray(parsed)) setServices(parsed);
          } catch {}
        }

        if (savedUsers) {
          try {
            const parsed = JSON.parse(savedUsers);
            if (Array.isArray(parsed)) setAppUsers(parsed);
          } catch {}
        }

        if (savedCompanies) {
          try {
            const parsed = JSON.parse(savedCompanies);
            if (Array.isArray(parsed)) setCompanies(parsed);
          } catch {}
        }

        if (savedDepts) {
          try {
            const parsed = JSON.parse(savedDepts);
            if (Array.isArray(parsed)) setDepartments(parsed);
          } catch {}
        }

        if (savedVehicles) {
          try {
            const parsed = JSON.parse(savedVehicles);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const mapped = parsed.map(v => {
                const isCar = isCarVehicle(v);
                const catMatch = ALL_VEHICLE_CATALOG.find(c => 
                  c.brand.toLowerCase() === (v.brand || '').toLowerCase() && 
                  c.model.toLowerCase() === (v.model || '').toLowerCase()
                );
                const fallbackCatalog = isCar ? CAR_CATALOG[0].imageRes : MOTO_CATALOG[0].imageRes;
                const hasCustom = Boolean(v.customImageUri || v.imageUrl);
                const defVeh = DEFAULT_VEHICLES.find(dv => dv.id === v.id);
                const defUser = DEFAULT_APP_USERS.find(du => du.id === v.assignedUserId);
                return {
                  ...v,
                  vehicleType: v.vehicleType || (isCar ? 'car' : 'moto'),
                  driverDni: v.driverDni || defVeh?.driverDni || defUser?.dni,
                  driverPhone: v.driverPhone || defVeh?.driverPhone || defUser?.phone,
                  driverBloodType: v.driverBloodType || defVeh?.driverBloodType || defUser?.bloodType,
                  driverLicenseGrade: v.driverLicenseGrade || defVeh?.driverLicenseGrade || defUser?.licenseGrade,
                  driverEmergencyContact: v.driverEmergencyContact || defVeh?.driverEmergencyContact || defUser?.emergencyContactName,
                  driverEmergencyPhone: v.driverEmergencyPhone || defVeh?.driverEmergencyPhone || defUser?.emergencyContactPhone,
                  driverCity: v.driverCity || defVeh?.driverCity || defUser?.city,
                  customImageUri: v.customImageUri || v.imageUrl || undefined,
                  imageUrl: v.customImageUri || v.imageUrl || undefined,
                  catalogImageRes: hasCustom ? undefined : (catMatch?.imageRes || (isCar ? CAR_CATALOG[0].imageRes : fallbackCatalog)),
                };
              });
              setVehicles(mapped);
            }
          } catch {}
        }

        if (savedVehServices) {
          try {
            const parsed = JSON.parse(savedVehServices);
            if (Array.isArray(parsed) && parsed.length > 0) setVehicleServices(parsed);
          } catch {}
        }

        if (savedVehOdometers) {
          try {
            const parsed = JSON.parse(savedVehOdometers);
            if (Array.isArray(parsed) && parsed.length > 0) setVehicleOdometerLogs(parsed);
          } catch {}
        }

        if (savedVehDocs) {
          try {
            const parsed = JSON.parse(savedVehDocs);
            if (Array.isArray(parsed) && parsed.length > 0) setVehicleDocuments(parsed);
          } catch {}
        }

        if (savedInverters) {
          try {
            const parsed = JSON.parse(savedInverters);
            if (Array.isArray(parsed)) setInverters(parsed);
          } catch {}
        }

        if (savedBatteryReports) {
          try {
            const parsed = JSON.parse(savedBatteryReports);
            if (Array.isArray(parsed)) setBatteryReports(parsed);
          } catch {}
        }

        if (savedRadioPrograms) {
          try {
            const parsed = JSON.parse(savedRadioPrograms);
            if (Array.isArray(parsed)) setRadioPrograms(parsed);
          } catch {}
        }

        if (savedReceptionEntries) {
          try {
            const parsed = JSON.parse(savedReceptionEntries);
            if (Array.isArray(parsed)) setReceptionEntries(parsed);
          } catch {}
        }

        if (savedActiveId) {
          setActiveGeneratorId(savedActiveId);
        }

        if (savedActiveVehId) {
          setActiveVehicleId(savedActiveVehId);
        }

        // Mostrar UI de inmediato con caché local
        if (isMounted) setIsLoaded(true);

      } catch (err) {
        console.warn('Initialization error:', err);
      } finally {
        if (isMounted) setIsLoaded(true);
      }
    };

    initializeData();

    // Supabase auth subscription (solo limpiar sesión en SIGNED_OUT explícito para respetar @edv_auth_session)
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setSessionUser(null);
      } else if (session?.user) {
        setSessionUser(session.user);
      }
    });

    return () => {
      isMounted = false;
      authListener?.subscription.unsubscribe();
    };
  }, []);

  // Sincronización en vivo App <-> Panel Web: SSE instantáneo + chequeo ligero de versión (4s) + fallback Supabase
  useEffect(() => {
    if (!sessionUser) return;

    let cancelled = false;
    let liveChannel: any = null;
    let unsubscribeSse: (() => void) | null = null;
    let versionTimer: ReturnType<typeof setInterval> | null = null;
    let safetySyncTimer: ReturnType<typeof setInterval> | null = null;

    resolveBackendBase('media').catch(() => {});
    syncFromSupabase();

    resolveBackendBase('db').then((dbBase) => {
      if (cancelled) return;
      if (dbBase) {
        unsubscribeSse = subscribeDbEvents((ev) => {
          if (typeof ev.version === 'number' && ev.version !== lastDbVersionRef.current) {
            scheduleSync(80);
          }
        });

        versionTimer = setInterval(async () => {
          const remote = await fetchDbVersion();
          if (remote && remote.version !== lastDbVersionRef.current) {
            scheduleSync(50);
          }
        }, 4000);

        safetySyncTimer = setInterval(() => {
          scheduleSync(50);
        }, 45000);
      } else {
        const channelName = `edv-live-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        liveChannel = supabase.channel(channelName)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'generators' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'horometer_logs' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'power_outages' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'generator_services' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'app_users' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'companies' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'departments' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicles' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicle_services' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicle_odometer_logs' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'vehicle_documents' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'inverter_systems' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'battery_percentage_reports' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'radio_programs' }, () => scheduleSync(250))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reception_entries' }, () => scheduleSync(250))
          .subscribe();

        safetySyncTimer = setInterval(() => {
          scheduleSync(50);
        }, 15000);
      }
    });

    const handleFocus = () => {
      scheduleSync(120);
    };

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        scheduleSync(100);
      }
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocus);
    }

    return () => {
      cancelled = true;
      if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
      if (unsubscribeSse) unsubscribeSse();
      if (liveChannel) supabase.removeChannel(liveChannel);
      if (versionTimer) clearInterval(versionTimer);
      if (safetySyncTimer) clearInterval(safetySyncTimer);
      appStateSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocus);
      }
    };
  }, [Boolean(sessionUser)]);

  const mapDbOutageRow = (co: any): PowerOutage => ({
  id: co.id,
  generatorId: co.generator_id,
  userId: co.user_id,
  userEmail: co.user_email,
  startedByName: co.started_by_name || undefined,
  endedByUserId: co.ended_by_user_id || undefined,
  endedByName: co.ended_by_name || undefined,
  endedByEmail: co.ended_by_email || undefined,
  startTime: co.start_time,
  endTime: co.end_time,
  durationMinutes: co.duration_minutes,
  generatorStarted: co.generator_started,
  notes: co.notes,
  createdAt: co.created_at,
});

// Helper: solo actualiza React state & AsyncStorage si los datos realmente cambiaron
  const commitIfChanged = <T,>(
    key: string,
    storageKey: string,
    nextData: T,
    setter: React.Dispatch<React.SetStateAction<T>>
  ) => {
    try {
      const json = JSON.stringify(nextData);
      if (lastSyncHashesRef.current[key] === json) {
        return false;
      }
      lastSyncHashesRef.current[key] = json;
      setter(nextData);
      AsyncStorage.setItem(storageKey, json).catch(() => {});
      return true;
    } catch {
      setter(nextData);
      return true;
    }
  };

  // Función de sincronización bidireccional en PARALELO con Supabase
  const syncFromSupabase = async () => {
    if (isSyncingRef.current) {
      pendingSyncRef.current = true;
      return;
    }
    isSyncingRef.current = true;

    try {
      const bulkBundle = await fetchDbSyncBundle();
      if (typeof bulkBundle?.version === 'number') {
        lastDbVersionRef.current = bulkBundle.version;
      }
      const [
        gensRes,
        logsRes,
        outRes,
        servRes,
        usersRes,
        compRes,
        deptsRes,
        vehsRes,
        vServsRes,
        vOdosRes,
        vDocsRes,
        invsRes,
        batReportsRes,
        radioProgsRes,
        receptionRes,
      ] = bulkBundle?.tables
        ? [
            { data: bulkBundle.tables.generators || [], error: null },
            { data: bulkBundle.tables.horometer_logs || [], error: null },
            { data: bulkBundle.tables.power_outages || [], error: null },
            { data: bulkBundle.tables.generator_services || [], error: null },
            { data: bulkBundle.tables.app_users || [], error: null },
            { data: bulkBundle.tables.companies || [], error: null },
            { data: bulkBundle.tables.departments || [], error: null },
            { data: bulkBundle.tables.vehicles || [], error: null },
            { data: bulkBundle.tables.vehicle_services || [], error: null },
            { data: bulkBundle.tables.vehicle_odometer_logs || [], error: null },
            { data: bulkBundle.tables.vehicle_documents || [], error: null },
            { data: bulkBundle.tables.inverter_systems || [], error: null },
            { data: bulkBundle.tables.battery_percentage_reports || [], error: null },
            { data: bulkBundle.tables.radio_programs || [], error: null },
            { data: bulkBundle.tables.reception_entries || [], error: null },
          ]
        : await Promise.all([
            supabase.from('generators').select('*').order('created_at', { ascending: true }),
            supabase.from('horometer_logs').select('*').order('date', { ascending: false }),
            supabase.from('power_outages').select('*').order('start_time', { ascending: false }),
            supabase.from('generator_services').select('*').order('date', { ascending: false }),
            supabase.from('app_users').select('*').order('created_at', { ascending: false }),
            supabase.from('companies').select('*').order('created_at', { ascending: true }),
            supabase.from('departments').select('*').order('created_at', { ascending: true }),
            supabase.from('vehicles').select('*').order('created_at', { ascending: false }),
            supabase.from('vehicle_services').select('*').order('date', { ascending: false }),
            supabase.from('vehicle_odometer_logs').select('*').order('created_at', { ascending: false }),
            supabase.from('vehicle_documents').select('*').order('created_at', { ascending: false }),
            supabase.from('inverter_systems').select('*').order('created_at', { ascending: true }),
            supabase.from('battery_percentage_reports').select('*').order('reported_at', { ascending: false }),
            supabase.from('radio_programs').select('*').order('created_at', { ascending: true }),
            supabase.from('reception_entries').select('*').order('entry_at', { ascending: false }),
          ]);

      const { data: cloudGens, error: gensErr } = gensRes;
      if (gensErr) {
        if ((gensErr as any).status === 401 || (gensErr as any).code === 'PGRST301' || (gensErr as any).code === '401' || gensErr.message?.includes('JWT') || gensErr.message?.includes('Unauthorized')) {
          console.warn('[Sync Supabase] 401 Unauthorized detectado. Purgando tokens locales residuales...');
          await supabase.auth.signOut().catch(() => {});
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            try {
              Object.keys(window.localStorage).forEach(k => {
                if (k.startsWith('sb-') || k.startsWith('@edv_auth')) {
                  window.localStorage.removeItem(k);
                }
              });
            } catch {}
          }
        }
      }

      if (!gensErr && Array.isArray(cloudGens)) {
        const mappedCloud: Generator[] = cloudGens.map(cg => {
          const catalogMatch = GENERATOR_CATALOG.find(c => 
            c.brand.toLowerCase() === (cg.brand || '').toLowerCase() && 
            c.model.toLowerCase() === (cg.model || '').toLowerCase()
          );
          const curHours = Number(cg.current_hours) || 0;
          const rawLastService = Number(cg.last_service_hours) || 0;
          const safeLastService = (rawLastService >= 0 && rawLastService <= curHours) ? rawLastService : curHours;
          if (rawLastService > curHours && curHours > 0) {
            supabase.from('generators').update({ last_service_hours: curHours }).eq('id', cg.id).then(() => {});
          }

          return {
            id: cg.id,
            name: cg.name || `${cg.brand} ${cg.model}`,
            brand: cg.brand || 'Blue Power Generation',
            model: cg.model || 'C125',
            capacityKva: Number(cg.capacity_kva) || 125,
            fuelType: cg.fuel_type || 'diesel',
            currentHours: curHours,
            serviceIntervalHours: Number(cg.service_interval_hours) || 200,
            lastServiceHours: safeLastService,
            location: cg.location,
            serialNumber: cg.serial_number,
            status: cg.status || 'standby',
            companyId: cg.company_id || undefined,
            companyName: cg.company_name || undefined,
            departmentId: cg.department_id || undefined,
            departmentName: cg.department_name || undefined,
            customImageUri: cg.custom_image_uri || undefined,
            catalogImageRes: catalogMatch ? catalogMatch.imageRes : GENERATOR_CATALOG[0].imageRes,
          };
        });

        commitIfChanged('generators', '@generators_fleet', mappedCloud, setGenerators);

        if (mappedCloud.length > 0) {
          setActiveGeneratorId(prev => {
            if (prev && mappedCloud.some(g => g.id === prev)) return prev;
            return mappedCloud[0].id;
          });
        } else {
          setActiveGeneratorId(prev => (prev ? '' : prev));
        }
      }

      if (!logsRes.error && Array.isArray(logsRes.data)) {
        const mappedLogs: HorometerRecord[] = logsRes.data.map(cl => ({
          id: cl.id,
          generatorId: cl.generator_id,
          userId: cl.user_id,
          userEmail: cl.user_email,
          hours: Number(cl.hours),
          deltaHours: Number(cl.delta_hours) || 0,
          date: cl.date,
          notes: cl.notes,
          createdAt: cl.created_at,
        }));
        commitIfChanged('horometerLogs', '@horometer_logs', mappedLogs, setHorometerLogs);
      }

      if (!outRes.error && Array.isArray(outRes.data)) {
        const mappedOutages: PowerOutage[] = outRes.data.map(mapDbOutageRow);
        commitIfChanged('outages', '@power_outages', mappedOutages, setOutages);
      }

      if (!servRes.error && Array.isArray(servRes.data)) {
        const mappedServices: GeneratorService[] = servRes.data.map(cs => ({
          id: cs.id,
          generatorId: cs.generator_id,
          userId: cs.user_id,
          userEmail: cs.user_email,
          serviceType: cs.service_type,
          horometer: Number(cs.horometer),
          date: cs.date,
          performedBy: cs.performed_by,
          notes: cs.notes,
          createdAt: cs.created_at,
        }));
        commitIfChanged('services', '@generator_services', mappedServices, setServices);
      }

      if (!usersRes.error && Array.isArray(usersRes.data)) {
        const mappedUsers: AppUser[] = usersRes.data.map(cu => {
          let assignedIds: string[] = [];
          if (Array.isArray(cu.assigned_generator_ids)) {
            assignedIds = cu.assigned_generator_ids;
          } else if (typeof cu.assigned_generator_ids === 'string') {
            try {
              const parsed = JSON.parse(cu.assigned_generator_ids);
              if (Array.isArray(parsed)) assignedIds = parsed;
            } catch {
              assignedIds = cu.assigned_generator_ids.split(',').map((s: string) => s.trim()).filter(Boolean);
            }
          }
          if (assignedIds.length === 0 && cu.assigned_generator_id) {
            assignedIds = [cu.assigned_generator_id];
          }

          return {
            id: cu.id,
            email: cu.email,
            fullName: cu.full_name,
            role: cu.role,
            password: cu.password || undefined,
            assignedGeneratorId: cu.assigned_generator_id || assignedIds[0],
            assignedGeneratorIds: assignedIds,
            assignedGeneratorName: cu.assigned_generator_name,
            assignedGeneratorNames: Array.isArray(cu.assigned_generator_names) ? cu.assigned_generator_names : undefined,
            companyId: cu.company_id,
            companyName: cu.company_name,
            departmentId: cu.department_id,
            departmentName: cu.department_name,
            dni: cu.dni || undefined,
            phone: cu.phone || undefined,
            bloodType: cu.blood_type || undefined,
            licenseGrade: cu.license_grade || undefined,
            emergencyContactName: cu.emergency_contact_name || undefined,
            emergencyContactPhone: cu.emergency_contact_phone || undefined,
            city: cu.city || undefined,
            createdAt: cu.created_at,
            lastActive: 'En línea',
          };
        });
        commitIfChanged('appUsers', '@app_users', mappedUsers, setAppUsers);
      }

      if (!compRes.error && Array.isArray(compRes.data)) {
        const mappedComp: Company[] = compRes.data.map(c => ({
          id: c.id,
          name: c.name,
          description: c.description || '',
          imageUrl: c.image_url || '',
          companyType:
            c.company_type === 'radio' || c.company_type === 'general'
              ? c.company_type
              : /radio/i.test(c.name || '')
                ? 'radio'
                : 'general',
          createdAt: c.created_at,
        }));
        commitIfChanged('companies', '@edv_companies', mappedComp, setCompanies);
      }

      if (!deptsRes.error && Array.isArray(deptsRes.data)) {
        const mappedDepts: Department[] = deptsRes.data.map(d => ({
          id: d.id,
          companyId: d.company_id,
          name: d.name,
          description: d.description || '',
          imageUrl: d.image_url || '',
          createdAt: d.created_at,
        }));
        commitIfChanged('departments', '@edv_departments', mappedDepts, setDepartments);
      }

      if (!vehsRes.error && Array.isArray(vehsRes.data)) {
        const mappedVehs: Vehicle[] = vehsRes.data.map(cv => {
          const isCar = isCarVehicle({ brand: cv.brand, model: cv.model, vehicleType: cv.vehicle_type });
          const catMatch = ALL_VEHICLE_CATALOG.find(
            c =>
              c.brand.toLowerCase() === (cv.brand || '').toLowerCase() &&
              c.model.toLowerCase() === (cv.model || '').toLowerCase()
          );
          const fallbackCatalog = isCar ? CAR_CATALOG[0]?.imageRes : MOTO_CATALOG[0]?.imageRes;
          const img = cv.custom_image_uri || cv.image_url || undefined;
          return {
            id: cv.id,
            name: cv.name || undefined,
            brand: cv.brand,
            model: cv.model,
            year: Number(cv.year) || 2024,
            plate: cv.plate || undefined,
            vehicleType: (cv.vehicle_type || (isCar ? 'car' : 'moto')) as VehicleType,
            category: cv.category || undefined,
            currentOdometer: Number(cv.current_odometer) || 0,
            status: (cv.status || 'operativo') as VehicleStatus,
            companyId: cv.company_id || undefined,
            companyName: cv.company_name || undefined,
            departmentId: cv.department_id || undefined,
            departmentName: cv.department_name || undefined,
            assignedUserId: cv.assigned_user_id || undefined,
            assignedUserName: cv.assigned_user_name || undefined,
            assignedUserEmail: cv.assigned_user_email || undefined,
            driverDni: cv.driver_dni || undefined,
            driverPhone: cv.driver_phone || undefined,
            driverBloodType: cv.driver_blood_type || undefined,
            driverLicenseGrade: cv.driver_license_grade || undefined,
            driverEmergencyContact: cv.driver_emergency_contact || undefined,
            driverEmergencyPhone: cv.driver_emergency_phone || undefined,
            driverCity: cv.driver_city || undefined,
            imageUrl: img,
            customImageUri: img,
            catalogImageRes: img ? undefined : (catMatch?.imageRes || fallbackCatalog),
            catalogId: cv.catalog_id || undefined,
            notes: cv.notes || undefined,
            isFromAgency: Boolean(cv.is_from_agency),
            createdAt: cv.created_at,
          };
        });
        commitIfChanged('vehicles', '@edv_vehicles', mappedVehs, setVehicles);
      }

      if (!vServsRes.error && Array.isArray(vServsRes.data)) {
        const mappedVServs: VehicleServiceRecord[] = vServsRes.data.map(vs => ({
          id: vs.id,
          vehicleId: vs.vehicle_id,
          userId: vs.user_id || undefined,
          userEmail: vs.user_email || undefined,
          type: vs.type as VehicleComponentType,
          date: vs.date,
          odometer: Number(vs.odometer) || 0,
          costUSD: vs.cost_usd !== null && vs.cost_usd !== undefined ? Number(vs.cost_usd) : 0,
          liters: vs.liters !== null && vs.liters !== undefined ? Number(vs.liters) : undefined,
          notes: vs.notes || undefined,
          performedBy: vs.performed_by || undefined,
          isAgency: Boolean(vs.is_agency),
          createdAt: vs.created_at,
        }));
        commitIfChanged('vehicleServices', '@edv_vehicle_services', mappedVServs, setVehicleServices);
      }

      if (!vOdosRes.error && Array.isArray(vOdosRes.data)) {
        const mappedVOdos: VehicleOdometerRecord[] = vOdosRes.data.map(vo => ({
          id: vo.id,
          vehicleId: vo.vehicle_id,
          userId: vo.user_id || undefined,
          userEmail: vo.user_email || undefined,
          odometer: Number(vo.odometer) || 0,
          deltaKm: vo.delta_km !== null && vo.delta_km !== undefined ? Number(vo.delta_km) : 0,
          date: vo.date,
          notes: vo.notes || undefined,
          createdAt: vo.created_at,
        }));
        commitIfChanged('vehicleOdometerLogs', '@edv_vehicle_odometers', mappedVOdos, setVehicleOdometerLogs);
      }

      if (!vDocsRes.error && Array.isArray(vDocsRes.data)) {
        const mappedVDocs: VehicleDocument[] = vDocsRes.data.map(vd => ({
          id: vd.id,
          vehicleId: vd.vehicle_id,
          userId: vd.user_id || undefined,
          driverName: vd.driver_name || undefined,
          docCategory: (vd.doc_category || 'vehicle') as 'vehicle' | 'driver',
          title: vd.title,
          docNumber: vd.doc_number,
          issueDate: vd.issue_date || undefined,
          expiryDate: vd.expiry_date,
          isPermanent: Boolean(vd.is_permanent),
          imageUrl: vd.image_url || undefined,
          notes: vd.notes || undefined,
          createdAt: vd.created_at,
        }));
        commitIfChanged('vehicleDocuments', '@edv_vehicle_documents', mappedVDocs, setVehicleDocuments);
      }

      if (!invsRes.error && Array.isArray(invsRes.data)) {
        const mappedInvs: InverterSystem[] = invsRes.data.map(ci => ({
          id: ci.id,
          name: ci.name,
          brand: ci.brand || 'MUST',
          inverterModel: ci.inverter_model,
          inverterCapacityKw: Number(ci.inverter_capacity_kw) || 5.5,
          serialNumber: ci.serial_number || undefined,
          batteryBrand: ci.battery_brand || 'MUST',
          batteryModel: ci.battery_model || 'LP1600 LiFePO4 (LP16-48200 · 51.2V 200Ah)',
          systemVoltage: Number(ci.system_voltage) === 24 ? 24 : 48,
          nominalVoltageV: Number(ci.nominal_voltage_v) || (Number(ci.system_voltage) === 24 ? 25.6 : 51.2),
          batteryCount: Number(ci.battery_count) || 1,
          unitCapacityAh: Number(ci.unit_capacity_ah) || 200,
          totalCapacityKwh: Number(ci.total_capacity_kwh) || 10.24,
          lowBatteryThresholdPct: Number(ci.low_battery_threshold_pct) || 25,
          criticalBatteryThresholdPct: Number(ci.critical_battery_threshold_pct) || 15,
          ratedCycleLife: ci.rated_cycle_life !== null && ci.rated_cycle_life !== undefined ? Number(ci.rated_cycle_life) : 6000,
          status: (ci.status || 'online') as InverterOperationalStatus,
          currentSocPct: ci.current_soc_pct !== null && ci.current_soc_pct !== undefined ? Number(ci.current_soc_pct) : 100,
          currentVoltageV: ci.current_voltage_v !== null && ci.current_voltage_v !== undefined ? Number(ci.current_voltage_v) : undefined,
          currentCycles: ci.current_cycles !== null && ci.current_cycles !== undefined ? Number(ci.current_cycles) : undefined,
          lastReportAt: ci.last_report_at || undefined,
          companyId: ci.company_id || undefined,
          companyName: ci.company_name || undefined,
          departmentId: ci.department_id || undefined,
          departmentName: ci.department_name || undefined,
          location: ci.location || undefined,
          customImageUri: ci.custom_image_uri || undefined,
          notes: ci.notes || undefined,
          createdAt: ci.created_at,
        }));
        commitIfChanged('inverters', '@edv_inverters', mappedInvs, setInverters);
      }

      if (!batReportsRes.error && Array.isArray(batReportsRes.data)) {
        const mappedReports: BatteryPercentageReport[] = batReportsRes.data.map(br => {
          let parsedModules: BatteryModuleReading[] | undefined;
          if (Array.isArray(br.module_readings)) {
            parsedModules = br.module_readings;
          } else if (typeof br.module_readings === 'string') {
            try {
              const arr = JSON.parse(br.module_readings);
              if (Array.isArray(arr)) parsedModules = arr;
            } catch {}
          }
          return {
            id: br.id,
            inverterId: br.inverter_id,
            inverterName: br.inverter_name || undefined,
            companyId: br.company_id || undefined,
            companyName: br.company_name || undefined,
            departmentId: br.department_id || undefined,
            departmentName: br.department_name || undefined,
            reportDate: br.report_date,
            reportedAt: br.reported_at,
            socPct: Number(br.soc_pct) || 0,
            cyclesCount: br.cycles_count !== null && br.cycles_count !== undefined ? Number(br.cycles_count) : undefined,
            voltageV: br.voltage_v !== null && br.voltage_v !== undefined ? Number(br.voltage_v) : undefined,
            chargeMode: (br.charge_mode || 'float_standby') as BatteryChargeMode,
            loadPct: br.load_pct !== null && br.load_pct !== undefined ? Number(br.load_pct) : undefined,
            powerWatts: br.power_watts !== null && br.power_watts !== undefined ? Number(br.power_watts) : undefined,
            temperatureC: br.temperature_c !== null && br.temperature_c !== undefined ? Number(br.temperature_c) : undefined,
            moduleReadings: parsedModules && parsedModules.length > 0 ? parsedModules : undefined,
            evidenceImageUrl: br.evidence_image_url || undefined,
            reportedByUserId: br.reported_by_user_id || undefined,
            reportedByName: br.reported_by_name || undefined,
            reportedByEmail: br.reported_by_email || undefined,
            notes: br.notes || undefined,
            createdAt: br.created_at,
          };
        });
        commitIfChanged('batteryReports', '@edv_battery_reports', mappedReports, setBatteryReports);
      }

      if (!radioProgsRes.error && Array.isArray(radioProgsRes.data)) {
        const mappedProgs: RadioProgram[] = radioProgsRes.data.map(rp => ({
          id: rp.id,
          companyId: rp.company_id || undefined,
          companyName: rp.company_name || undefined,
          departmentId: rp.department_id || undefined,
          departmentName: rp.department_name || undefined,
          name: rp.name,
          startTime: rp.start_time || undefined,
          endTime: rp.end_time || undefined,
          daysLabel: rp.days_label || undefined,
          scheduleLabel: rp.schedule_label || undefined,
          hostName: rp.host_name || undefined,
          stationName: rp.station_name || rp.company_name || undefined,
          isActive: rp.is_active !== false,
          createdAt: rp.created_at,
        }));
        commitIfChanged('radioPrograms', '@edv_radio_programs', mappedProgs, setRadioPrograms);
      }

      if (!receptionRes.error && Array.isArray(receptionRes.data)) {
        const mappedReception: ReceptionEntry[] = receptionRes.data.map(re => {
          let parsedGuests: ProgramGuestMember[] | undefined;
          if (Array.isArray(re.program_guests)) {
            parsedGuests = re.program_guests;
          } else if (typeof re.program_guests === 'string') {
            try {
              const arr = JSON.parse(re.program_guests);
              if (Array.isArray(arr)) parsedGuests = arr;
            } catch {}
          }
          const rawStatus = re.attendance_status as AttendanceStatus | undefined;
          const status: AttendanceStatus =
            rawStatus === 'atendido' || rawStatus === 'en_espera' || rawStatus === 'no_atendido'
              ? rawStatus
              : re.attended
                ? 'atendido'
                : 'en_espera';
          const entryAtIso = re.entry_at || re.created_at || new Date().toISOString();
          return {
            id: re.id,
            visitCategory: (re.visit_category || 'visita_general') as VisitCategory,
            visitorFullName: re.visitor_full_name || 'Visitante',
            visitorDni: re.visitor_dni || undefined,
            visitorPhone: re.visitor_phone || undefined,
            programId: re.program_id || undefined,
            programName: re.program_name || undefined,
            guestCount: Number(re.guest_count) || (parsedGuests?.length || 1),
            programGuests: parsedGuests && parsedGuests.length > 0 ? parsedGuests : undefined,
            visitReasonDetail: re.visit_reason_detail || undefined,
            targetDepartmentId: re.target_department_id || undefined,
            targetDepartmentName: re.target_department_name || undefined,
            hostPerson: re.host_person || undefined,
            entryDate: re.entry_date || getLocalDateKey(entryAtIso),
            entryAt: entryAtIso,
            exitAt: re.exit_at || undefined,
            attendanceStatus: status,
            attended: status === 'atendido',
            attendedAt: re.attended_at || undefined,
            attendedBy: re.attended_by || undefined,
            evidenceImageUrl: re.evidence_image_url || undefined,
            recordedByUserId: re.recorded_by_user_id || undefined,
            recordedByName: re.recorded_by_name || undefined,
            recordedByEmail: re.recorded_by_email || undefined,
            notes: re.notes || undefined,
            createdAt: re.created_at,
          };
        });
        commitIfChanged('receptionEntries', '@edv_reception_entries', mappedReception, setReceptionEntries);
      }
    } catch (err) {
      console.warn('Supabase real-data sync error:', err);
    } finally {
      setHasSyncedOnce(true);
      isSyncingRef.current = false;
      if (pendingSyncRef.current) {
        pendingSyncRef.current = false;
        scheduleSync(150);
      }
    }
  };

  // Sync generators to storage
  const persistGenerators = async (newList: Generator[]) => {
    setGenerators(newList);
    try {
      await AsyncStorage.setItem('@generators_fleet', JSON.stringify(newList));
    } catch {}
  };

  // Sync horometer logs to storage
  const persistHorometerLogs = async (newLogs: HorometerRecord[]) => {
    setHorometerLogs(newLogs);
    try {
      await AsyncStorage.setItem('@horometer_logs', JSON.stringify(newLogs));
    } catch {}
  };

  // Sync outages to storage
  const persistOutages = async (newOutages: PowerOutage[]) => {
    setOutages(newOutages);
    try {
      await AsyncStorage.setItem('@power_outages', JSON.stringify(newOutages));
    } catch {}
  };

  // Sync services to storage
  const persistServices = async (newServices: GeneratorService[]) => {
    setServices(newServices);
    try {
      await AsyncStorage.setItem('@generator_services', JSON.stringify(newServices));
    } catch {}
  };

  // Sync app users to storage
  const persistAppUsers = async (newUsers: AppUser[]) => {
    setAppUsers(newUsers);
    try {
      await AsyncStorage.setItem('@app_users', JSON.stringify(newUsers));
    } catch {}
  };

  // Sync companies to storage
  const persistCompanies = async (newCompanies: Company[]) => {
    setCompanies(newCompanies);
    try {
      await AsyncStorage.setItem('@edv_companies', JSON.stringify(newCompanies));
    } catch {}
  };

  // Sync departments to storage
  const persistDepartments = async (newDepts: Department[]) => {
    setDepartments(newDepts);
    try {
      await AsyncStorage.setItem('@edv_departments', JSON.stringify(newDepts));
    } catch {}
  };

  // Company Operations (Persisted in Supabase & Storage)
  const saveCompany = async (company: Company) => {
    const exists = companies.some(c => c.id === company.id);
    const updated = exists 
      ? companies.map(c => c.id === company.id ? company : c)
      : [...companies, company];
    await persistCompanies(updated);

    try {
      const res = await supabase.from('companies').upsert([{
        id: company.id,
        name: company.name,
        description: company.description || null,
        image_url: company.imageUrl || null,
        company_type: company.companyType || (/radio/i.test(company.name || '') ? 'radio' : 'general'),
      }]);
      handleDbMutationResult(res, 'saveCompany');
    } catch (err) {
      console.warn('Error saving company in database:', err);
    }
  };

  const deleteCompany = async (id: string) => {
    const updated = companies.filter(c => c.id !== id);
    await persistCompanies(updated);
    try {
      const res = await supabase.from('companies').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteCompany');
    } catch (err) {
      console.warn('Error deleting company from database:', err);
    }
  };

  // Department Operations (Persisted in Database & Storage)
  const saveDepartment = async (dept: Department) => {
    const exists = departments.some(d => d.id === dept.id);
    const updated = exists 
      ? departments.map(d => d.id === dept.id ? dept : d)
      : [...departments, dept];
    await persistDepartments(updated);

    try {
      const res = await supabase.from('departments').upsert([{
        id: dept.id,
        company_id: dept.companyId || null,
        name: dept.name,
        description: dept.description || null,
        image_url: dept.imageUrl || null,
      }]);
      handleDbMutationResult(res, 'saveDepartment');
    } catch (err) {
      console.warn('Error saving department in database:', err);
    }
  };

  const deleteDepartment = async (id: string) => {
    const updated = departments.filter(d => d.id !== id);
    await persistDepartments(updated);
    try {
      const res = await supabase.from('departments').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteDepartment');
    } catch (err) {
      console.warn('Error deleting department from database:', err);
    }
  };

  // 1. Actualizar Horómetro (Sincronizado en tiempo real con datos de usuario)
  const updateHorometer = async (newHours: number, notes?: string) => {
    if (!activeGenerator) return { success: false, delta: 0 };
    
    const prevHours = activeGenerator.currentHours;
    const delta = Math.max(0, Number((newHours - prevHours).toFixed(1)));
    const nowIso = new Date().toISOString();

    const authorDisplay = currentUser.fullName 
      ? `${currentUser.fullName} (${currentUser.role})`
      : currentUser.email;

    const newRecord: HorometerRecord = {
      id: `horo-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      generatorId: activeGenerator.id,
      userId: currentUser.id,
      userEmail: `${currentUser.fullName} <${currentUser.email}>`,
      hours: Number(newHours.toFixed(1)),
      deltaHours: delta,
      date: nowIso,
      notes: notes || `Lectura reportada por ${authorDisplay}`,
      createdAt: nowIso,
    };

    // Update active generator
    const updatedGens = generators.map(g => {
      if (g.id === activeGenerator.id) {
        return {
          ...g,
          currentHours: Number(newHours.toFixed(1)),
        };
      }
      return g;
    });

    await persistGenerators(updatedGens);
    const updatedLogs = [newRecord, ...horometerLogs];
    await persistHorometerLogs(updatedLogs);

    // Save to Database
    try {
      const [logRes, genRes] = await Promise.all([
        supabase.from('horometer_logs').insert([{
          id: newRecord.id,
          generator_id: activeGenerator.id,
          user_id: currentUser.id,
          user_email: `${currentUser.fullName} <${currentUser.email}>`,
          hours: newRecord.hours,
          delta_hours: newRecord.deltaHours,
          date: newRecord.date,
          notes: newRecord.notes,
        }]),
        supabase.from('generators').update({
          current_hours: newRecord.hours,
        }).eq('id', activeGenerator.id),
      ]);
      handleDbMutationResult(logRes.error ? logRes : genRes, 'updateHorometer');
    } catch (err) {
      console.warn('Error syncing horometer to database:', err);
    }

    return { success: true, delta };
  };

  // 2. Registrar Corte Eléctrico
  const startOutage = async (genIdOrNotes?: string, optionalNotes?: string): Promise<PowerOutage> => {
    let targetGenId = activeGenerator?.id || generators[0]?.id || 'gen-blue-power-c125';
    let notes = optionalNotes;

    // Support both startOutage(notes) and startOutage(genId, notes)
    if (genIdOrNotes && generators.some(g => g.id === genIdOrNotes)) {
      targetGenId = genIdOrNotes;
    } else if (genIdOrNotes) {
      notes = genIdOrNotes;
    }

    // Evita duplicar si otro operador de la misma oficina acaba de activar el corte segundos antes
    try {
      const { data: remoteActive } = await supabase
        .from('power_outages')
        .select('*')
        .eq('generator_id', targetGenId)
        .is('end_time', null)
        .order('start_time', { ascending: false })
        .limit(1);

      if (remoteActive && remoteActive.length > 0) {
        const existingOutage = mapDbOutageRow(remoteActive[0]);
        const merged = outages.some(o => o.id === existingOutage.id)
          ? outages.map(o => (o.id === existingOutage.id ? existingOutage : o))
          : [existingOutage, ...outages];
        await persistOutages(merged);
        await updateGenerator({ status: 'running' }, targetGenId);
        scheduleSync(150);
        return existingOutage;
      }
    } catch {}

    const nowIso = new Date().toISOString();
    const actorName = (currentUser.fullName || currentUser.email || 'Operador').trim();
    const actorLabel = currentUser.email ? `${actorName} <${currentUser.email}>` : actorName;

    const newOutage: PowerOutage = {
      id: `outage-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      generatorId: targetGenId,
      userId: currentUser.id,
      userEmail: actorLabel,
      startedByName: actorName,
      startTime: nowIso,
      endTime: null,
      generatorStarted: true,
      notes: notes || 'Corte eléctrico en curso. Planta en marcha.',
      createdAt: nowIso,
    };

    const updated = [newOutage, ...outages];
    await persistOutages(updated);

    if (targetGenId) {
      await updateGenerator({ status: 'running' }, targetGenId);
    }

    try {
      const { error } = await supabase.from('power_outages').insert([{
        id: newOutage.id,
        generator_id: newOutage.generatorId,
        user_id: newOutage.userId,
        user_email: newOutage.userEmail,
        started_by_name: actorName,
        start_time: newOutage.startTime,
        generator_started: true,
        notes: newOutage.notes,
      }]);
      if (error) {
        console.warn('Error insertando corte en Supabase:', error.message);
      } else {
        scheduleSync(150);
      }
    } catch {}

    return newOutage;
  };

  // 3. Registrar Regreso de Electricidad
  const endOutage = async (outageId?: string, notes?: string): Promise<PowerOutage | null> => {
    const targetOutage = outageId
      ? outages.find(o => o.id === outageId)
      : activeOutage;

    if (!targetOutage) return null;

    // Si otro usuario ya notificó el cierre en la nube antes de nuestra sincronización, respetarlo
    try {
      const { data: remoteRow } = await supabase
        .from('power_outages')
        .select('*')
        .eq('id', targetOutage.id)
        .maybeSingle();

      if (remoteRow && remoteRow.end_time) {
        const syncedClosed = mapDbOutageRow(remoteRow);
        const updatedList = outages.map(o => (o.id === syncedClosed.id ? syncedClosed : o));
        await persistOutages(updatedList);
        if (syncedClosed.generatorId) {
          await updateGenerator({ status: 'standby' }, syncedClosed.generatorId);
        }
        scheduleSync(150);
        return syncedClosed;
      }
    } catch {}

    const endTimeIso = new Date().toISOString();
    const startMs = new Date(targetOutage.startTime).getTime();
    const endMs = new Date(endTimeIso).getTime();
    const durationMinutes = Math.max(1, Math.round((endMs - startMs) / 60000));
    const actorName = (currentUser.fullName || currentUser.email || 'Operador').trim();
    const actorLabel = currentUser.email ? `${actorName} <${currentUser.email}>` : actorName;

    const updatedOutage: PowerOutage = {
      ...targetOutage,
      endTime: endTimeIso,
      durationMinutes,
      endedByUserId: currentUser.id,
      endedByName: actorName,
      endedByEmail: actorLabel,
      notes: notes ? `${targetOutage.notes || ''} | ${notes}` : targetOutage.notes,
    };

    const updatedList = outages.map(o => o.id === targetOutage.id ? updatedOutage : o);
    await persistOutages(updatedList);

    // Update generator status back to standby
    if (targetOutage.generatorId) {
      await updateGenerator({ status: 'standby' }, targetOutage.generatorId);
    }

    try {
      const { error } = await supabase.from('power_outages').update({
        end_time: endTimeIso,
        duration_minutes: durationMinutes,
        ended_by_user_id: currentUser.id,
        ended_by_name: actorName,
        ended_by_email: actorLabel,
        notes: updatedOutage.notes,
      }).eq('id', targetOutage.id);
      if (error) {
        console.warn('Error cerrando corte en Supabase:', error.message);
      } else {
        scheduleSync(150);
      }
    } catch {}

    return updatedOutage;
  };

  // 4. Agregar Corte Manualmente (con fecha y horas específicas)
  const addOutage = async (outageData: Omit<PowerOutage, 'id' | 'createdAt'> & { id?: string }) => {
    const nowIso = new Date().toISOString();
    let durationMinutes = outageData.durationMinutes;
    if (!durationMinutes && outageData.startTime && outageData.endTime) {
      const s = new Date(outageData.startTime).getTime();
      const e = new Date(outageData.endTime).getTime();
      durationMinutes = Math.max(1, Math.round((e - s) / 60000));
    }

    const actorName = (currentUser.fullName || currentUser.email || 'Operador').trim();
    const actorLabel = currentUser.email ? `${actorName} <${currentUser.email}>` : actorName;
    const isClosed = Boolean(outageData.endTime);

    const newOutage: PowerOutage = {
      ...outageData,
      id: outageData.id || `outage-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      userId: outageData.userId || currentUser.id,
      userEmail: outageData.userEmail || actorLabel,
      startedByName: outageData.startedByName || actorName,
      endedByUserId: isClosed ? (outageData.endedByUserId || currentUser.id) : undefined,
      endedByName: isClosed ? (outageData.endedByName || actorName) : undefined,
      endedByEmail: isClosed ? (outageData.endedByEmail || actorLabel) : undefined,
      durationMinutes: durationMinutes ?? undefined,
      createdAt: nowIso,
    };

    const updated = [newOutage, ...outages];
    await persistOutages(updated);

    // If outage is ongoing (no end time), mark generator as running
    if (!newOutage.endTime && newOutage.generatorId) {
      await updateGenerator({ status: 'running' }, newOutage.generatorId);
    }

    try {
      await supabase.from('power_outages').insert([{
        id: newOutage.id,
        generator_id: newOutage.generatorId,
        user_id: newOutage.userId,
        user_email: newOutage.userEmail,
        started_by_name: newOutage.startedByName,
        ended_by_user_id: newOutage.endedByUserId || null,
        ended_by_name: newOutage.endedByName || null,
        ended_by_email: newOutage.endedByEmail || null,
        start_time: newOutage.startTime,
        end_time: newOutage.endTime || null,
        duration_minutes: newOutage.durationMinutes,
        generator_started: newOutage.generatorStarted,
        notes: newOutage.notes,
      }]);
      scheduleSync(150);
    } catch (err) {
      console.warn('Error inserting outage to Supabase:', err);
    }
  };

  const updateOutage = async (id: string, updates: Partial<PowerOutage>) => {
    const actorName = (currentUser.fullName || currentUser.email || 'Operador').trim();
    const actorLabel = currentUser.email ? `${actorName} <${currentUser.email}>` : actorName;
    let finalUpdates = { ...updates };
    if (updates.startTime && updates.endTime && updates.durationMinutes === undefined) {
      const s = new Date(updates.startTime).getTime();
      const e = new Date(updates.endTime).getTime();
      finalUpdates.durationMinutes = Math.max(1, Math.round((e - s) / 60000));
    }
    if ('endTime' in updates) {
      if (updates.endTime) {
        finalUpdates.endedByUserId = updates.endedByUserId || currentUser.id;
        finalUpdates.endedByName = updates.endedByName || actorName;
        finalUpdates.endedByEmail = updates.endedByEmail || actorLabel;
      } else {
        finalUpdates.endedByUserId = undefined;
        finalUpdates.endedByName = undefined;
        finalUpdates.endedByEmail = undefined;
      }
    }

    const updated = outages.map(o => o.id === id ? { ...o, ...finalUpdates } : o);
    await persistOutages(updated);

    const matchOutage = updated.find(o => o.id === id);
    if (matchOutage && matchOutage.generatorId) {
      if (!matchOutage.endTime) {
        await updateGenerator({ status: 'running' }, matchOutage.generatorId);
      } else {
        await updateGenerator({ status: 'standby' }, matchOutage.generatorId);
      }
    }

    try {
      const dbUpdates: any = {};
      if (finalUpdates.generatorId !== undefined) dbUpdates.generator_id = finalUpdates.generatorId;
      if (finalUpdates.startTime !== undefined) dbUpdates.start_time = finalUpdates.startTime;
      if ('endTime' in finalUpdates) {
        dbUpdates.end_time = finalUpdates.endTime ?? null;
        dbUpdates.ended_by_user_id = finalUpdates.endTime ? finalUpdates.endedByUserId : null;
        dbUpdates.ended_by_name = finalUpdates.endTime ? finalUpdates.endedByName : null;
        dbUpdates.ended_by_email = finalUpdates.endTime ? finalUpdates.endedByEmail : null;
      }
      if (finalUpdates.durationMinutes !== undefined) dbUpdates.duration_minutes = finalUpdates.durationMinutes;
      if (finalUpdates.generatorStarted !== undefined) dbUpdates.generator_started = finalUpdates.generatorStarted;
      if (finalUpdates.notes !== undefined) dbUpdates.notes = finalUpdates.notes;

      if (Object.keys(dbUpdates).length > 0) {
        await supabase.from('power_outages').update(dbUpdates).eq('id', id);
        scheduleSync(150);
      }
    } catch (err) {
      console.warn('Error updating outage in Supabase:', err);
    }
  };

  const deleteOutage = async (id: string) => {
    const updated = outages.filter(o => o.id !== id);
    await persistOutages(updated);
    try {
      const res = await supabase.from('power_outages').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteOutage');
    } catch {}
  };

  // 5. Agregar Servicio de Mantenimiento (SIN COSTO NI MONTO)
  const addService = async (serviceData: Omit<GeneratorService, 'id' | 'createdAt'>) => {
    const nowIso = new Date().toISOString();
    const newService: GeneratorService = {
      ...serviceData,
      id: `serv-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: nowIso,
    };

    const updated = [newService, ...services];
    await persistServices(updated);

    // If service was for oil or major component, update lastServiceHours on generator
    if (activeGenerator && (serviceData.serviceType === 'oil' || serviceData.serviceType === 'general_inspection')) {
      await updateGenerator({
        lastServiceHours: serviceData.horometer,
      });
    }

    try {
      const res = await supabase.from('generator_services').insert([{
        id: newService.id,
        generator_id: newService.generatorId,
        user_id: newService.userId,
        user_email: newService.userEmail,
        service_type: newService.serviceType,
        horometer: newService.horometer,
        date: newService.date,
        performed_by: newService.performedBy,
        notes: newService.notes,
      }]);
      handleDbMutationResult(res, 'addService');
    } catch {}
  };

  const deleteService = async (id: string) => {
    const updated = services.filter(s => s.id !== id);
    await persistServices(updated);
    try {
      const res = await supabase.from('generator_services').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteService');
    } catch {}
  };

  // 6. Superusuario: Crear y Administrar Usuarios de la App
  const createAppUser = async (userData: {
    email: string;
    password?: string;
    fullName: string;
    role: AppUserRole;
    assignedGeneratorId?: string;
    assignedGeneratorIds?: string[];
    assignedGeneratorName?: string;
    assignedGeneratorNames?: string[];
    companyId?: string;
    companyName?: string;
    departmentId?: string;
    departmentName?: string;
  }): Promise<{ success: boolean; user?: AppUser; error?: string }> => {
    if (!userData.email || !userData.fullName) {
      return { success: false, error: 'Correo y nombre completo son obligatorios' };
    }

    const existing = appUsers.find(u => u.email.toLowerCase() === userData.email.toLowerCase());
    if (existing) {
      return { success: false, error: 'Ya existe un usuario registrado con este correo' };
    }

    const genIds = Array.isArray(userData.assignedGeneratorIds)
      ? userData.assignedGeneratorIds
      : (userData.assignedGeneratorId ? [userData.assignedGeneratorId] : []);
    
    const assignedGens = generators.filter(g => genIds.includes(g.id));
    const genNames = assignedGens.map(g => g.name);
    const primaryGenId = genIds[0] || userData.assignedGeneratorId || undefined;
    const targetGen = assignedGens[0] || (primaryGenId ? generators.find(g => g.id === primaryGenId) : undefined);
    const targetComp = companies.find(c => c.id === (userData.companyId || targetGen?.companyId));
    const targetDept = departments.find(d => d.id === (userData.departmentId || targetGen?.departmentId));
    const combinedNames = genNames.join(', ') || userData.assignedGeneratorName || targetGen?.name || 'Sin Asignar';

    const newUser: AppUser = {
      id: `usr-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      email: userData.email.trim().toLowerCase(),
      fullName: userData.fullName.trim(),
      role: userData.role,
      password: userData.password || '123456',
      assignedGeneratorId: primaryGenId,
      assignedGeneratorIds: genIds,
      assignedGeneratorName: combinedNames,
      assignedGeneratorNames: genNames,
      companyId: userData.companyId || targetGen?.companyId,
      companyName: userData.companyName || targetComp?.name || targetGen?.companyName,
      departmentId: userData.departmentId || targetGen?.departmentId,
      departmentName: userData.departmentName || targetDept?.name || targetGen?.departmentName,
      lastActive: 'Recién creado',
      createdAt: new Date().toISOString(),
    };

    const updatedList = [newUser, ...appUsers];
    await persistAppUsers(updatedList);

    // 1. Guardar y encriptar de forma segura en Supabase mediante RPC
    try {
      const { error: rpcErr } = await supabase.rpc('admin_create_or_update_user', {
        p_email: newUser.email,
        p_password: userData.password || '123456',
        p_full_name: newUser.fullName,
        p_role: newUser.role,
        p_assigned_generator_id: newUser.assignedGeneratorId || null,
        p_assigned_generator_name: newUser.assignedGeneratorName || null,
        p_company_id: newUser.companyId || null,
        p_company_name: newUser.companyName || null,
        p_department_id: newUser.departmentId || null,
        p_department_name: newUser.departmentName || null,
      });

      if (rpcErr) {
        console.warn('Fallback al crear usuario en app_users:', rpcErr);
        await supabase.from('app_users').insert([{
          id: newUser.id,
          email: newUser.email,
          full_name: newUser.fullName,
          role: newUser.role,
          assigned_generator_id: newUser.assignedGeneratorId || null,
          assigned_generator_ids: newUser.assignedGeneratorIds || [],
          assigned_generator_name: newUser.assignedGeneratorName || null,
          assigned_generator_names: newUser.assignedGeneratorNames || [],
          company_id: newUser.companyId || null,
          company_name: newUser.companyName || null,
          department_id: newUser.departmentId || null,
          department_name: newUser.departmentName || null,
        }]);
      } else {
        await supabase
          .from('app_users')
          .update({
            assigned_generator_ids: newUser.assignedGeneratorIds || [],
            assigned_generator_names: newUser.assignedGeneratorNames || [],
          })
          .eq('email', newUser.email);

        const { data: realRow } = await supabase
          .from('app_users')
          .select('id')
          .eq('email', newUser.email)
          .maybeSingle();

        if (realRow?.id && realRow.id !== newUser.id) {
          newUser.id = realRow.id;
          await persistAppUsers([newUser, ...appUsers]);
        }
      }
      scheduleSync(150);
    } catch (err) {
      console.warn('Error saving app user:', err);
    }

    return { success: true, user: newUser };
  };

  const updateAppUser = async (id: string, updates: Partial<AppUser>) => {
    let resolvedUpdates = { ...updates };
    if (updates.assignedGeneratorIds && updates.assignedGeneratorIds.length > 0) {
      const matchGens = generators.filter(g => updates.assignedGeneratorIds?.includes(g.id));
      const names = matchGens.map(g => g.name);
      resolvedUpdates.assignedGeneratorId = updates.assignedGeneratorIds[0];
      resolvedUpdates.assignedGeneratorName = names.join(', ');
      resolvedUpdates.assignedGeneratorNames = names;
    } else if (updates.assignedGeneratorIds && updates.assignedGeneratorIds.length === 0) {
      resolvedUpdates.assignedGeneratorId = undefined;
      resolvedUpdates.assignedGeneratorName = 'Sin Asignar';
      resolvedUpdates.assignedGeneratorNames = [];
    } else if (updates.assignedGeneratorId && !updates.assignedGeneratorName) {
      const matchGen = generators.find(g => g.id === updates.assignedGeneratorId);
      if (matchGen) {
        resolvedUpdates.assignedGeneratorName = matchGen.name;
        resolvedUpdates.assignedGeneratorIds = [updates.assignedGeneratorId];
        resolvedUpdates.assignedGeneratorNames = [matchGen.name];
        if (!updates.companyId && matchGen.companyId) resolvedUpdates.companyId = matchGen.companyId;
        if (!updates.companyName && matchGen.companyName) resolvedUpdates.companyName = matchGen.companyName;
        if (!updates.departmentId && matchGen.departmentId) resolvedUpdates.departmentId = matchGen.departmentId;
        if (!updates.departmentName && matchGen.departmentName) resolvedUpdates.departmentName = matchGen.departmentName;
      }
    }

    const updated = appUsers.map(u => {
      if (u.id === id) {
        return { ...u, ...resolvedUpdates };
      }
      return u;
    });

    await persistAppUsers(updated);

    try {
      const dbUpdates: any = {};
      if (resolvedUpdates.fullName !== undefined) dbUpdates.full_name = resolvedUpdates.fullName;
      if (resolvedUpdates.role !== undefined) dbUpdates.role = resolvedUpdates.role;
      if (resolvedUpdates.assignedGeneratorId !== undefined) dbUpdates.assigned_generator_id = resolvedUpdates.assignedGeneratorId || null;
      if (resolvedUpdates.assignedGeneratorIds !== undefined) dbUpdates.assigned_generator_ids = resolvedUpdates.assignedGeneratorIds || [];
      if (resolvedUpdates.assignedGeneratorName !== undefined) dbUpdates.assigned_generator_name = resolvedUpdates.assignedGeneratorName || null;
      if (resolvedUpdates.assignedGeneratorNames !== undefined) dbUpdates.assigned_generator_names = resolvedUpdates.assignedGeneratorNames || [];
      if (resolvedUpdates.companyId !== undefined) dbUpdates.company_id = resolvedUpdates.companyId || null;
      if (resolvedUpdates.companyName !== undefined) dbUpdates.company_name = resolvedUpdates.companyName || null;
      if (resolvedUpdates.departmentId !== undefined) dbUpdates.department_id = resolvedUpdates.departmentId || null;
      if (resolvedUpdates.departmentName !== undefined) dbUpdates.department_name = resolvedUpdates.departmentName || null;
      if (resolvedUpdates.dni !== undefined) dbUpdates.dni = resolvedUpdates.dni || null;
      if (resolvedUpdates.phone !== undefined) dbUpdates.phone = resolvedUpdates.phone || null;
      if (resolvedUpdates.bloodType !== undefined) dbUpdates.blood_type = resolvedUpdates.bloodType || null;
      if (resolvedUpdates.licenseGrade !== undefined) dbUpdates.license_grade = resolvedUpdates.licenseGrade || null;
      if (resolvedUpdates.emergencyContactName !== undefined) dbUpdates.emergency_contact_name = resolvedUpdates.emergencyContactName || null;
      if (resolvedUpdates.emergencyContactPhone !== undefined) dbUpdates.emergency_contact_phone = resolvedUpdates.emergencyContactPhone || null;
      if (resolvedUpdates.city !== undefined) dbUpdates.city = resolvedUpdates.city || null;

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('app_users').update(dbUpdates).eq('id', id);
        handleDbMutationResult(res, 'updateAppUser');
      }

      // Sincronizar datos del conductor hacia los vehículos que tenga asignados (local + nube)
      const driverVehicleUpdates: any = {};
      const localVehicleUpdates: Partial<Vehicle> = {};
      if (resolvedUpdates.fullName !== undefined) {
        driverVehicleUpdates.assigned_user_name = resolvedUpdates.fullName;
        localVehicleUpdates.assignedUserName = resolvedUpdates.fullName;
      }
      if (resolvedUpdates.dni !== undefined) {
        driverVehicleUpdates.driver_dni = resolvedUpdates.dni || null;
        localVehicleUpdates.driverDni = resolvedUpdates.dni || undefined;
      }
      if (resolvedUpdates.phone !== undefined) {
        driverVehicleUpdates.driver_phone = resolvedUpdates.phone || null;
        localVehicleUpdates.driverPhone = resolvedUpdates.phone || undefined;
      }
      if (resolvedUpdates.bloodType !== undefined) {
        driverVehicleUpdates.driver_blood_type = resolvedUpdates.bloodType || null;
        localVehicleUpdates.driverBloodType = resolvedUpdates.bloodType || undefined;
      }
      if (resolvedUpdates.licenseGrade !== undefined) {
        driverVehicleUpdates.driver_license_grade = resolvedUpdates.licenseGrade || null;
        localVehicleUpdates.driverLicenseGrade = resolvedUpdates.licenseGrade || undefined;
      }
      if (resolvedUpdates.emergencyContactName !== undefined) {
        driverVehicleUpdates.driver_emergency_contact = resolvedUpdates.emergencyContactName || null;
        localVehicleUpdates.driverEmergencyContact = resolvedUpdates.emergencyContactName || undefined;
      }
      if (resolvedUpdates.emergencyContactPhone !== undefined) {
        driverVehicleUpdates.driver_emergency_phone = resolvedUpdates.emergencyContactPhone || null;
        localVehicleUpdates.driverEmergencyPhone = resolvedUpdates.emergencyContactPhone || undefined;
      }
      if (resolvedUpdates.city !== undefined) {
        driverVehicleUpdates.driver_city = resolvedUpdates.city || null;
        localVehicleUpdates.driverCity = resolvedUpdates.city || undefined;
      }

      if (Object.keys(driverVehicleUpdates).length > 0) {
        if (vehicles.some(v => v.assignedUserId === id)) {
          await persistVehicles(
            vehicles.map(v => (v.assignedUserId === id ? { ...v, ...localVehicleUpdates } : v))
          );
        }
        const vRes = await supabase.from('vehicles').update(driverVehicleUpdates).eq('assigned_user_id', id);
        handleDbMutationResult(vRes, 'updateAppUser.vehicles');
      }
    } catch (err) {
      console.warn('Error updating app_user in database:', err);
    }
  };

  const unassignGeneratorFromUser = async (userId: string, generatorId: string) => {
    const user = appUsers.find(u => u.id === userId);
    if (!user) return;

    const currentIds = user.assignedGeneratorIds && user.assignedGeneratorIds.length > 0
      ? user.assignedGeneratorIds
      : (user.assignedGeneratorId ? [user.assignedGeneratorId] : []);
    
    const remainingIds = currentIds.filter(id => id !== generatorId);
    const remainingGens = generators.filter(g => remainingIds.includes(g.id));
    const newPrimary = remainingIds[0] || undefined;
    const newName = remainingGens.length > 0 ? remainingGens.map(g => g.name).join(', ') : 'Sin Asignar';

    await updateAppUser(userId, {
      assignedGeneratorIds: remainingIds,
      assignedGeneratorId: newPrimary,
      assignedGeneratorName: newName,
      assignedGeneratorNames: remainingGens.map(g => g.name),
    });
  };

  const deleteAppUser = async (id: string) => {
    const updated = appUsers.filter(u => u.id !== id);
    await persistAppUsers(updated);
    try {
      const res = await supabase.from('app_users').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteAppUser');
    } catch (err) {
      console.warn('Error deleting app_user from database:', err);
    }
  };

  // 7. Generator Fleet Operations
  const selectGenerator = async (id: string) => {
    setActiveGeneratorId(id);
    try {
      await AsyncStorage.setItem('@active_generator_id', id);
    } catch {}
  };

  const saveGenerator = async (gen: Generator) => {
    const catalogMatch = GENERATOR_CATALOG.find(c => 
      c.brand.toLowerCase() === gen.brand.toLowerCase() && 
      c.model.toLowerCase() === gen.model.toLowerCase()
    );
    const completeGen: Generator = {
      ...gen,
      catalogImageRes: catalogMatch ? catalogMatch.imageRes : (gen.catalogImageRes || GENERATOR_CATALOG[0].imageRes),
    };

    const exists = generators.some(g => g.id === completeGen.id);
    const updated = exists 
      ? generators.map(g => g.id === completeGen.id ? completeGen : g)
      : [...generators, completeGen];

    await persistGenerators(updated);
    setActiveGeneratorId(completeGen.id);
    setIsAddingMoto(false);

    try {
      const payload: any = {
        id: completeGen.id,
        name: completeGen.name,
        brand: completeGen.brand,
        model: completeGen.model,
        capacity_kva: completeGen.capacityKva,
        fuel_type: completeGen.fuelType,
        current_hours: completeGen.currentHours,
        service_interval_hours: completeGen.serviceIntervalHours,
        last_service_hours: completeGen.lastServiceHours,
        location: completeGen.location || '',
        serial_number: completeGen.serialNumber || '',
        status: completeGen.status || 'standby',
        company_id: completeGen.companyId || null,
        company_name: completeGen.companyName || null,
        department_id: completeGen.departmentId || null,
        department_name: completeGen.departmentName || null,
        custom_image_uri: completeGen.customImageUri || null,
      };
      const upsertRes = await supabase.from('generators').upsert([payload]);
      handleDbMutationResult(upsertRes, 'saveGenerator');
    } catch (err) {
      console.warn('Error saving generator in database:', err);
    }
  };

  const updateGenerator = async (updates: Partial<Generator>, targetId?: string) => {
    const targetGenId = targetId || activeGenerator?.id;
    if (!targetGenId) return;

    const updated = generators.map(g => {
      if (g.id === targetGenId) {
        return { ...g, ...updates };
      }
      return g;
    });
    await persistGenerators(updated);

    try {
      const dbUpdates: any = {};
      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.brand !== undefined) dbUpdates.brand = updates.brand;
      if (updates.model !== undefined) dbUpdates.model = updates.model;
      if (updates.capacityKva !== undefined) dbUpdates.capacity_kva = updates.capacityKva;
      if (updates.fuelType !== undefined) dbUpdates.fuel_type = updates.fuelType;
      if (updates.currentHours !== undefined) dbUpdates.current_hours = updates.currentHours;
      if (updates.serviceIntervalHours !== undefined) dbUpdates.service_interval_hours = updates.serviceIntervalHours;
      if (updates.lastServiceHours !== undefined) dbUpdates.last_service_hours = updates.lastServiceHours;
      if (updates.location !== undefined) dbUpdates.location = updates.location;
      if (updates.serialNumber !== undefined) dbUpdates.serial_number = updates.serialNumber;
      if (updates.status !== undefined) dbUpdates.status = updates.status;
      if (updates.companyId !== undefined) dbUpdates.company_id = updates.companyId || null;
      if (updates.companyName !== undefined) dbUpdates.company_name = updates.companyName || null;
      if (updates.departmentId !== undefined) dbUpdates.department_id = updates.departmentId || null;
      if (updates.departmentName !== undefined) dbUpdates.department_name = updates.departmentName || null;
      if (updates.customImageUri !== undefined) dbUpdates.custom_image_uri = updates.customImageUri || null;

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('generators').update(dbUpdates).eq('id', targetGenId);
        handleDbMutationResult(res, 'updateGenerator');
      }
    } catch (err) {
      console.warn('Error updating generator in database:', err);
    }
  };

  const deleteGenerator = async (id: string): Promise<{ success: boolean; error?: string }> => {
    // SECURITY GUARD: Solo el Super Administrador puede eliminar plantas de la base de datos corporativa
    if (!isSuperUser) {
      console.warn('[Security Guard] Bloqueado: Solo el superadmin puede eliminar plantas de la base de datos corporativa.');
      return { 
        success: false, 
        error: 'Acción no autorizada: Solo el Super Administrador puede eliminar plantas de la base de datos corporativa.' 
      };
    }

    let dbErrorMsg: string | undefined;

    try {
      // 1. Limpiar vínculos y registros dependientes en paralelo (evita bloqueos secuenciales)
      await Promise.allSettled([
        supabase
          .from('app_users')
          .update({ assigned_generator_id: null, assigned_generator_name: null })
          .eq('assigned_generator_id', id),
        supabase.from('horometer_logs').delete().eq('generator_id', id),
        supabase.from('power_outages').delete().eq('generator_id', id),
        supabase.from('generator_services').delete().eq('generator_id', id),
      ]);

      // 2. Eliminar la planta principal en la base de datos
      const { error: delErr } = await supabase.from('generators').delete().eq('id', id);
      if (delErr) {
        console.error('Database generator delete error:', delErr);
        const targetGen = generators.find(g => g.id === id);
        if (targetGen?.serialNumber) {
          const { error: serialErr } = await supabase
            .from('generators')
            .delete()
            .eq('serial_number', targetGen.serialNumber);
          if (serialErr) {
            dbErrorMsg = delErr.message || serialErr.message;
          }
        } else {
          dbErrorMsg = delErr.message;
        }
      }
    } catch (err: any) {
      console.warn('Error deleting generator from database:', err);
      dbErrorMsg = err?.message || 'Error al eliminar en la base de datos';
    } finally {
      // 3. Actualizar estado local y persistencia siempre para mantener UI responsiva
      const filtered = generators.filter(g => g.id !== id);
      await persistGenerators(filtered);
      await persistHorometerLogs(horometerLogs.filter(l => l.generatorId !== id));
      await persistOutages(outages.filter(o => o.generatorId !== id));
      await persistServices(services.filter(s => s.generatorId !== id));
      await persistAppUsers(
        appUsers.map(u => 
          u.assignedGeneratorId === id 
            ? { ...u, assignedGeneratorId: undefined, assignedGeneratorName: undefined } 
            : u
        )
      );

      if (filtered.length > 0) {
        setActiveGeneratorId(prev => prev === id ? filtered[0].id : prev);
      } else {
        setActiveGeneratorId('');
      }
    }

    return dbErrorMsg ? { success: false, error: dbErrorMsg } : { success: true };
  };

  const loginDirectly = async (
    email: string, 
    fullName?: string, 
    role: AppUserRole = 'superadmin',
    assignedGeneratorId?: string,
    assignedGeneratorName?: string,
    explicitUserId?: string,
    extraUser?: Partial<AppUser>
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    const matched = appUsers.find(u => u.email.toLowerCase() === cleanEmail);
    const userObj = {
      id: explicitUserId || matched?.id || `usr-${Date.now()}`,
      email: cleanEmail,
      user_metadata: { 
        first_name:
          fullName ||
          matched?.fullName ||
          (role === 'superadmin' ? 'Super Administrador' : role === 'recepcion' ? 'Recepción' : 'Operador'), 
        role: matched?.role || role,
        assigned_generator: assignedGeneratorId || matched?.assignedGeneratorId,
        assigned_generator_ids: extraUser?.assignedGeneratorIds || matched?.assignedGeneratorIds,
        assigned_generator_name: assignedGeneratorName || matched?.assignedGeneratorName,
        company_id: extraUser?.companyId || matched?.companyId,
        company_name: extraUser?.companyName || matched?.companyName,
        department_id: extraUser?.departmentId || matched?.departmentId,
        department_name: extraUser?.departmentName || matched?.departmentName,
      },
    };
    setSessionUser(userObj);
    try {
      await AsyncStorage.setItem('@edv_auth_session', JSON.stringify(userObj));
    } catch {}
  };

  // 7. Flota de Vehículos (Motos & Carros - Garage Corporativo EDV)
  const selectVehicle = async (id: string) => {
    setActiveVehicleId(id);
    try {
      await AsyncStorage.setItem('@active_vehicle_id', id);
    } catch {}
  };

  const persistVehicles = async (newList: Vehicle[]) => {
    setVehicles(newList);
    try {
      await AsyncStorage.setItem('@edv_vehicles', JSON.stringify(newList));
    } catch {}
  };

  const persistVehicleServices = async (newList: VehicleServiceRecord[]) => {
    setVehicleServices(newList);
    try {
      await AsyncStorage.setItem('@edv_vehicle_services', JSON.stringify(newList));
    } catch {}
  };

  const persistVehicleOdometers = async (newList: VehicleOdometerRecord[]) => {
    setVehicleOdometerLogs(newList);
    try {
      await AsyncStorage.setItem('@edv_vehicle_odometers', JSON.stringify(newList));
    } catch {}
  };

  const persistVehicleDocuments = async (newList: VehicleDocument[]) => {
    setVehicleDocuments(newList);
    try {
      await AsyncStorage.setItem('@edv_vehicle_documents', JSON.stringify(newList));
    } catch {}
  };

  const saveVehicle = async (vehicle: Vehicle) => {
    const matchedUser = vehicle.assignedUserId
      ? appUsers.find(u => u.id === vehicle.assignedUserId)
      : (vehicle.assignedUserEmail
          ? appUsers.find(u => u.email.toLowerCase() === vehicle.assignedUserEmail!.toLowerCase())
          : undefined);

    const enrichedVehicle: Vehicle = {
      ...vehicle,
      assignedUserEmail: vehicle.assignedUserEmail || matchedUser?.email,
      assignedUserName: vehicle.assignedUserName || matchedUser?.fullName,
      driverDni: vehicle.driverDni || matchedUser?.dni,
      driverPhone: vehicle.driverPhone || matchedUser?.phone,
      driverBloodType: vehicle.driverBloodType || matchedUser?.bloodType,
      driverLicenseGrade: vehicle.driverLicenseGrade || matchedUser?.licenseGrade,
      driverEmergencyContact: vehicle.driverEmergencyContact || matchedUser?.emergencyContactName,
      driverEmergencyPhone: vehicle.driverEmergencyPhone || matchedUser?.emergencyContactPhone,
      driverCity: vehicle.driverCity || matchedUser?.city,
    };

    const exists = vehicles.some(v => v.id === enrichedVehicle.id);
    const updated = exists 
      ? vehicles.map(v => v.id === enrichedVehicle.id ? enrichedVehicle : v)
      : [enrichedVehicle, ...vehicles];
    await persistVehicles(updated);

    try {
      const res = await supabase.from('vehicles').upsert([{
        id: enrichedVehicle.id,
        name: enrichedVehicle.name || null,
        brand: enrichedVehicle.brand,
        model: enrichedVehicle.model,
        year: Number(enrichedVehicle.year) || 2024,
        plate: enrichedVehicle.plate || null,
        vehicle_type: enrichedVehicle.vehicleType || (isCarVehicle(enrichedVehicle) ? 'car' : 'moto'),
        category: enrichedVehicle.category || null,
        current_odometer: Number(enrichedVehicle.currentOdometer) || 0,
        status: enrichedVehicle.status || 'operativo',
        company_id: enrichedVehicle.companyId || null,
        company_name: enrichedVehicle.companyName || null,
        department_id: enrichedVehicle.departmentId || null,
        department_name: enrichedVehicle.departmentName || null,
        assigned_user_id: enrichedVehicle.assignedUserId || null,
        assigned_user_name: enrichedVehicle.assignedUserName || null,
        assigned_user_email: enrichedVehicle.assignedUserEmail || null,
        driver_dni: enrichedVehicle.driverDni || null,
        driver_phone: enrichedVehicle.driverPhone || null,
        driver_blood_type: enrichedVehicle.driverBloodType || null,
        driver_license_grade: enrichedVehicle.driverLicenseGrade || null,
        driver_emergency_contact: enrichedVehicle.driverEmergencyContact || null,
        driver_emergency_phone: enrichedVehicle.driverEmergencyPhone || null,
        driver_city: enrichedVehicle.driverCity || null,
        image_url: enrichedVehicle.customImageUri || enrichedVehicle.imageUrl || null,
        custom_image_uri: enrichedVehicle.customImageUri || null,
        catalog_id: enrichedVehicle.catalogId || null,
        notes: enrichedVehicle.notes || null,
        is_from_agency: Boolean(enrichedVehicle.isFromAgency),
      }]);
      handleDbMutationResult(res, 'saveVehicle');
    } catch (err) {
      console.warn('Error saving vehicle in database:', err);
    }
  };

  const updateVehicle = async (id: string, updates: Partial<Vehicle>) => {
    const resolvedUpdates = { ...updates };
    if ('assignedUserId' in updates) {
      if (!updates.assignedUserId) {
        resolvedUpdates.assignedUserId = undefined;
        resolvedUpdates.assignedUserName = undefined;
        resolvedUpdates.assignedUserEmail = undefined;
      } else {
        const matchedUser = appUsers.find(u => u.id === updates.assignedUserId);
        if (matchedUser) {
          resolvedUpdates.assignedUserName = resolvedUpdates.assignedUserName || matchedUser.fullName;
          resolvedUpdates.assignedUserEmail = resolvedUpdates.assignedUserEmail || matchedUser.email;
          if (!resolvedUpdates.driverDni && matchedUser.dni) resolvedUpdates.driverDni = matchedUser.dni;
          if (!resolvedUpdates.driverPhone && matchedUser.phone) resolvedUpdates.driverPhone = matchedUser.phone;
          if (!resolvedUpdates.driverBloodType && matchedUser.bloodType) resolvedUpdates.driverBloodType = matchedUser.bloodType;
          if (!resolvedUpdates.driverLicenseGrade && matchedUser.licenseGrade) resolvedUpdates.driverLicenseGrade = matchedUser.licenseGrade;
          if (!resolvedUpdates.driverEmergencyContact && matchedUser.emergencyContactName) resolvedUpdates.driverEmergencyContact = matchedUser.emergencyContactName;
          if (!resolvedUpdates.driverEmergencyPhone && matchedUser.emergencyContactPhone) resolvedUpdates.driverEmergencyPhone = matchedUser.emergencyContactPhone;
          if (!resolvedUpdates.driverCity && matchedUser.city) resolvedUpdates.driverCity = matchedUser.city;
        }
      }
    }

    const updated = vehicles.map(v => v.id === id ? { ...v, ...resolvedUpdates } : v);
    await persistVehicles(updated);

    try {
      const dbUpdates: any = {};
      if (resolvedUpdates.name !== undefined) dbUpdates.name = resolvedUpdates.name || null;
      if (resolvedUpdates.brand !== undefined) dbUpdates.brand = resolvedUpdates.brand;
      if (resolvedUpdates.model !== undefined) dbUpdates.model = resolvedUpdates.model;
      if (resolvedUpdates.year !== undefined) dbUpdates.year = Number(resolvedUpdates.year) || 2024;
      if (resolvedUpdates.plate !== undefined) dbUpdates.plate = resolvedUpdates.plate || null;
      if (resolvedUpdates.vehicleType !== undefined) dbUpdates.vehicle_type = resolvedUpdates.vehicleType;
      if (resolvedUpdates.category !== undefined) dbUpdates.category = resolvedUpdates.category || null;
      if (resolvedUpdates.currentOdometer !== undefined) dbUpdates.current_odometer = Number(resolvedUpdates.currentOdometer) || 0;
      if (resolvedUpdates.status !== undefined) dbUpdates.status = resolvedUpdates.status;
      if (resolvedUpdates.companyId !== undefined) dbUpdates.company_id = resolvedUpdates.companyId || null;
      if (resolvedUpdates.companyName !== undefined) dbUpdates.company_name = resolvedUpdates.companyName || null;
      if (resolvedUpdates.departmentId !== undefined) dbUpdates.department_id = resolvedUpdates.departmentId || null;
      if (resolvedUpdates.departmentName !== undefined) dbUpdates.department_name = resolvedUpdates.departmentName || null;
      if ('assignedUserId' in resolvedUpdates) dbUpdates.assigned_user_id = resolvedUpdates.assignedUserId || null;
      if ('assignedUserName' in resolvedUpdates) dbUpdates.assigned_user_name = resolvedUpdates.assignedUserName || null;
      if ('assignedUserEmail' in resolvedUpdates) dbUpdates.assigned_user_email = resolvedUpdates.assignedUserEmail || null;
      if (resolvedUpdates.driverDni !== undefined) dbUpdates.driver_dni = resolvedUpdates.driverDni || null;
      if (resolvedUpdates.driverPhone !== undefined) dbUpdates.driver_phone = resolvedUpdates.driverPhone || null;
      if (resolvedUpdates.driverBloodType !== undefined) dbUpdates.driver_blood_type = resolvedUpdates.driverBloodType || null;
      if (resolvedUpdates.driverLicenseGrade !== undefined) dbUpdates.driver_license_grade = resolvedUpdates.driverLicenseGrade || null;
      if (resolvedUpdates.driverEmergencyContact !== undefined) dbUpdates.driver_emergency_contact = resolvedUpdates.driverEmergencyContact || null;
      if (resolvedUpdates.driverEmergencyPhone !== undefined) dbUpdates.driver_emergency_phone = resolvedUpdates.driverEmergencyPhone || null;
      if (resolvedUpdates.driverCity !== undefined) dbUpdates.driver_city = resolvedUpdates.driverCity || null;
      if (resolvedUpdates.imageUrl !== undefined || resolvedUpdates.customImageUri !== undefined) {
        const img = resolvedUpdates.customImageUri || resolvedUpdates.imageUrl || null;
        dbUpdates.image_url = img;
        dbUpdates.custom_image_uri = resolvedUpdates.customImageUri || null;
      }
      if (resolvedUpdates.catalogId !== undefined) dbUpdates.catalog_id = resolvedUpdates.catalogId || null;
      if (resolvedUpdates.notes !== undefined) dbUpdates.notes = resolvedUpdates.notes || null;
      if (resolvedUpdates.isFromAgency !== undefined) dbUpdates.is_from_agency = Boolean(resolvedUpdates.isFromAgency);

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('vehicles').update(dbUpdates).eq('id', id);
        handleDbMutationResult(res, 'updateVehicle');
      }
    } catch (err) {
      console.warn('Error updating vehicle in database:', err);
    }
  };

  const deleteVehicle = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const updated = vehicles.filter(v => v.id !== id);
    await persistVehicles(updated);
    const updatedServices = vehicleServices.filter(s => s.vehicleId !== id);
    await persistVehicleServices(updatedServices);
    const updatedOdos = vehicleOdometerLogs.filter(o => o.vehicleId !== id);
    await persistVehicleOdometers(updatedOdos);
    const updatedDocs = vehicleDocuments.filter(d => d.vehicleId !== id);
    await persistVehicleDocuments(updatedDocs);

    try {
      await Promise.allSettled([
        supabase.from('vehicle_services').delete().eq('vehicle_id', id),
        supabase.from('vehicle_odometer_logs').delete().eq('vehicle_id', id),
        supabase.from('vehicle_documents').delete().eq('vehicle_id', id),
      ]);
      const delRes = await supabase.from('vehicles').delete().eq('id', id);
      handleDbMutationResult(delRes, 'deleteVehicle');
    } catch (err) {
      console.warn('Error deleting vehicle in database:', err);
    }
    return { success: true };
  };

  const saveVehicleDocument = async (doc: VehicleDocument) => {
    const exists = vehicleDocuments.some(d => d.id === doc.id);
    const updated = exists
      ? vehicleDocuments.map(d => d.id === doc.id ? doc : d)
      : [doc, ...vehicleDocuments];
    await persistVehicleDocuments(updated);

    try {
      const res = await supabase.from('vehicle_documents').upsert([{
        id: doc.id,
        vehicle_id: doc.vehicleId,
        user_id: doc.userId || currentUser.id || null,
        driver_name: doc.driverName || currentUser.fullName || null,
        doc_category: doc.docCategory || 'vehicle',
        title: doc.title,
        doc_number: doc.docNumber,
        issue_date: doc.issueDate || null,
        expiry_date: doc.expiryDate,
        is_permanent: Boolean(doc.isPermanent),
        image_url: doc.imageUrl || null,
        notes: doc.notes || null,
      }]);
      handleDbMutationResult(res, 'saveVehicleDocument');
    } catch (err) {
      console.warn('Error saving vehicle_document in database:', err);
    }
  };

  const updateVehicleDocument = async (id: string, updates: Partial<VehicleDocument>) => {
    const updated = vehicleDocuments.map(d => d.id === id ? { ...d, ...updates } : d);
    await persistVehicleDocuments(updated);

    try {
      const dbUpdates: any = {};
      if (updates.title !== undefined) dbUpdates.title = updates.title;
      if (updates.docCategory !== undefined) dbUpdates.doc_category = updates.docCategory;
      if (updates.docNumber !== undefined) dbUpdates.doc_number = updates.docNumber;
      if (updates.issueDate !== undefined) dbUpdates.issue_date = updates.issueDate || null;
      if (updates.expiryDate !== undefined) dbUpdates.expiry_date = updates.expiryDate;
      if (updates.isPermanent !== undefined) dbUpdates.is_permanent = Boolean(updates.isPermanent);
      if (updates.imageUrl !== undefined) dbUpdates.image_url = updates.imageUrl || null;
      if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;
      if (updates.driverName !== undefined) dbUpdates.driver_name = updates.driverName || null;

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('vehicle_documents').update(dbUpdates).eq('id', id);
        handleDbMutationResult(res, 'updateVehicleDocument');
      }
    } catch (err) {
      console.warn('Error updating vehicle_document in database:', err);
    }
  };

  const deleteVehicleDocument = async (id: string) => {
    const updated = vehicleDocuments.filter(d => d.id !== id);
    await persistVehicleDocuments(updated);
    try {
      const res = await supabase.from('vehicle_documents').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteVehicleDocument');
    } catch (err) {
      console.warn('Error deleting vehicle_document in database:', err);
    }
  };

  const addVehicleService = async (serviceData: Omit<VehicleServiceRecord, 'id' | 'createdAt'>) => {
    const nowIso = new Date().toISOString();
    const newService: VehicleServiceRecord = {
      ...serviceData,
      userId: serviceData.userId || currentUser.id,
      userEmail: serviceData.userEmail || currentUser.email,
      id: `vserv-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      createdAt: nowIso,
    };

    const updated = [newService, ...vehicleServices];
    await persistVehicleServices(updated);

    const targetVeh = vehicles.find(v => v.id === serviceData.vehicleId);
    if (targetVeh && serviceData.odometer > targetVeh.currentOdometer) {
      await updateVehicle(targetVeh.id, { currentOdometer: serviceData.odometer });
    }

    try {
      const res = await supabase.from('vehicle_services').insert([{
        id: newService.id,
        vehicle_id: newService.vehicleId,
        user_id: newService.userId || null,
        user_email: newService.userEmail || null,
        type: newService.type,
        date: newService.date,
        odometer: Number(newService.odometer) || 0,
        cost_usd: Number(newService.costUSD) || 0,
        liters: newService.liters !== undefined ? Number(newService.liters) : 0,
        notes: newService.notes || null,
        performed_by: newService.performedBy || null,
        is_agency: Boolean(newService.isAgency),
      }]);
      handleDbMutationResult(res, 'addVehicleService');
    } catch (err) {
      console.warn('Error saving vehicle service in database:', err);
    }
  };

  const deleteVehicleService = async (id: string) => {
    const updated = vehicleServices.filter(s => s.id !== id);
    await persistVehicleServices(updated);
    try {
      const res = await supabase.from('vehicle_services').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteVehicleService');
    } catch (err) {
      console.warn('Error deleting vehicle service in database:', err);
    }
  };

  const addVehicleOdometer = async (odoData: Omit<VehicleOdometerRecord, 'id' | 'createdAt'>) => {
    const targetVeh = vehicles.find(v => v.id === odoData.vehicleId);
    const prevOdo = targetVeh ? targetVeh.currentOdometer : 0;
    const delta = Math.max(0, odoData.odometer - prevOdo);
    const nowIso = new Date().toISOString();

    const newRecord: VehicleOdometerRecord = {
      ...odoData,
      userId: odoData.userId || currentUser.id,
      userEmail: odoData.userEmail || `${currentUser.fullName} <${currentUser.email}>`,
      id: `vodo-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      deltaKm: delta,
      createdAt: nowIso,
    };

    const updated = [newRecord, ...vehicleOdometerLogs];
    await persistVehicleOdometers(updated);

    if (targetVeh) {
      await updateVehicle(targetVeh.id, { currentOdometer: odoData.odometer });
    }

    try {
      const res = await supabase.from('vehicle_odometer_logs').insert([{
        id: newRecord.id,
        vehicle_id: newRecord.vehicleId,
        user_id: newRecord.userId || null,
        user_email: newRecord.userEmail || null,
        odometer: Number(newRecord.odometer) || 0,
        delta_km: Number(newRecord.deltaKm) || 0,
        date: newRecord.date,
        notes: newRecord.notes || null,
      }]);
      handleDbMutationResult(res, 'addVehicleOdometer');
    } catch (err) {
      console.warn('Error saving vehicle odometer log in database:', err);
    }

    return { success: true, delta };
  };

  // =========================================================================
  // 8. INVERSORES MUST & BATERÍAS RECARGABLES LiFePO4 LP1600 (PANEL WEB)
  // =========================================================================
  const persistInverters = async (newList: InverterSystem[]) => {
    setInverters(newList);
    try {
      await AsyncStorage.setItem('@edv_inverters', JSON.stringify(newList));
    } catch {}
  };

  const persistBatteryReports = async (newList: BatteryPercentageReport[]) => {
    setBatteryReports(newList);
    try {
      await AsyncStorage.setItem('@edv_battery_reports', JSON.stringify(newList));
    } catch {}
  };

  const saveInverter = async (inverter: InverterSystem) => {
    const exists = inverters.some(i => i.id === inverter.id);
    const updated = exists
      ? inverters.map(i => (i.id === inverter.id ? inverter : i))
      : [...inverters, inverter];
    await persistInverters(updated);

    try {
      const res = await supabase.from('inverter_systems').upsert([
        {
          id: inverter.id,
          name: inverter.name,
          brand: inverter.brand || 'MUST',
          inverter_model: inverter.inverterModel,
          inverter_capacity_kw: Number(inverter.inverterCapacityKw) || 5.5,
          serial_number: inverter.serialNumber || null,
          battery_brand: inverter.batteryBrand || 'MUST',
          battery_model: inverter.batteryModel,
          system_voltage: Number(inverter.systemVoltage) === 24 ? 24 : 48,
          nominal_voltage_v: Number(inverter.nominalVoltageV) || 51.2,
          battery_count: Number(inverter.batteryCount) || 1,
          unit_capacity_ah: Number(inverter.unitCapacityAh) || 200,
          total_capacity_kwh: Number(inverter.totalCapacityKwh) || 10.24,
          low_battery_threshold_pct: Number(inverter.lowBatteryThresholdPct) || 25,
          critical_battery_threshold_pct: Number(inverter.criticalBatteryThresholdPct) || 15,
          rated_cycle_life: Number(inverter.ratedCycleLife) || 6000,
          status: inverter.status || 'online',
          current_soc_pct: Number(inverter.currentSocPct) ?? 100,
          current_voltage_v: inverter.currentVoltageV !== undefined ? Number(inverter.currentVoltageV) : null,
          current_cycles: inverter.currentCycles !== undefined ? Number(inverter.currentCycles) : null,
          last_report_at: inverter.lastReportAt || null,
          company_id: inverter.companyId || null,
          company_name: inverter.companyName || null,
          department_id: inverter.departmentId || null,
          department_name: inverter.departmentName || null,
          location: inverter.location || null,
          custom_image_uri: inverter.customImageUri || null,
          notes: inverter.notes || null,
        },
      ]);
      handleDbMutationResult(res, 'saveInverter');
    } catch (err) {
      console.warn('Error saving inverter_system in database:', err);
    }
  };

  const updateInverter = async (id: string, updates: Partial<InverterSystem>) => {
    const updated = inverters.map(i => (i.id === id ? { ...i, ...updates } : i));
    await persistInverters(updated);

    try {
      const dbUpdates: any = {};
      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.brand !== undefined) dbUpdates.brand = updates.brand;
      if (updates.inverterModel !== undefined) dbUpdates.inverter_model = updates.inverterModel;
      if (updates.inverterCapacityKw !== undefined) dbUpdates.inverter_capacity_kw = Number(updates.inverterCapacityKw);
      if (updates.serialNumber !== undefined) dbUpdates.serial_number = updates.serialNumber || null;
      if (updates.batteryBrand !== undefined) dbUpdates.battery_brand = updates.batteryBrand;
      if (updates.batteryModel !== undefined) dbUpdates.battery_model = updates.batteryModel;
      if (updates.systemVoltage !== undefined) dbUpdates.system_voltage = Number(updates.systemVoltage);
      if (updates.nominalVoltageV !== undefined) dbUpdates.nominal_voltage_v = Number(updates.nominalVoltageV);
      if (updates.batteryCount !== undefined) dbUpdates.battery_count = Number(updates.batteryCount);
      if (updates.unitCapacityAh !== undefined) dbUpdates.unit_capacity_ah = Number(updates.unitCapacityAh);
      if (updates.totalCapacityKwh !== undefined) dbUpdates.total_capacity_kwh = Number(updates.totalCapacityKwh);
      if (updates.lowBatteryThresholdPct !== undefined) dbUpdates.low_battery_threshold_pct = Number(updates.lowBatteryThresholdPct);
      if (updates.criticalBatteryThresholdPct !== undefined) dbUpdates.critical_battery_threshold_pct = Number(updates.criticalBatteryThresholdPct);
      if (updates.ratedCycleLife !== undefined) dbUpdates.rated_cycle_life = Number(updates.ratedCycleLife);
      if (updates.status !== undefined) dbUpdates.status = updates.status;
      if (updates.currentSocPct !== undefined) dbUpdates.current_soc_pct = Number(updates.currentSocPct);
      if (updates.currentVoltageV !== undefined) dbUpdates.current_voltage_v = updates.currentVoltageV ?? null;
      if (updates.currentCycles !== undefined) dbUpdates.current_cycles = updates.currentCycles ?? null;
      if (updates.lastReportAt !== undefined) dbUpdates.last_report_at = updates.lastReportAt || null;
      if (updates.companyId !== undefined) dbUpdates.company_id = updates.companyId || null;
      if (updates.companyName !== undefined) dbUpdates.company_name = updates.companyName || null;
      if (updates.departmentId !== undefined) dbUpdates.department_id = updates.departmentId || null;
      if (updates.departmentName !== undefined) dbUpdates.department_name = updates.departmentName || null;
      if (updates.location !== undefined) dbUpdates.location = updates.location || null;
      if (updates.customImageUri !== undefined) dbUpdates.custom_image_uri = updates.customImageUri || null;
      if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('inverter_systems').update(dbUpdates).eq('id', id);
        handleDbMutationResult(res, 'updateInverter');
      }
    } catch (err) {
      console.warn('Error updating inverter_system in database:', err);
    }
  };

  const deleteInverter = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const updatedInvs = inverters.filter(i => i.id !== id);
    await persistInverters(updatedInvs);
    const updatedReps = batteryReports.filter(r => r.inverterId !== id);
    await persistBatteryReports(updatedReps);

    try {
      await supabase.from('battery_percentage_reports').delete().eq('inverter_id', id);
      const delRes = await supabase.from('inverter_systems').delete().eq('id', id);
      handleDbMutationResult(delRes, 'deleteInverter');
    } catch (err: any) {
      console.warn('Error deleting inverter_system in database:', err);
      return { success: true, error: err?.message };
    }
    return { success: true };
  };

  const syncInverterSnapshotFromReports = async (inverterId: string, reportsList: BatteryPercentageReport[]) => {
    const matching = reportsList
      .filter(r => r.inverterId === inverterId)
      .sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime());

    const latest = matching[0];
    if (!latest) {
      await updateInverter(inverterId, {
        lastReportAt: undefined,
        currentVoltageV: undefined,
        currentCycles: undefined,
      });
      return;
    }

    const latestWithCycles = matching.find(r => r.cyclesCount !== undefined);
    const mappedStatus = CHARGE_MODE_META[latest.chargeMode]?.inverterStatus || 'online';
    await updateInverter(inverterId, {
      currentSocPct: Number(latest.socPct),
      currentVoltageV: latest.voltageV,
      currentCycles: latestWithCycles?.cyclesCount,
      lastReportAt: latest.reportedAt,
      status: mappedStatus,
    });
  };

  const addBatteryReport = async (
    reportData: Omit<BatteryPercentageReport, 'id' | 'createdAt'>
  ): Promise<BatteryPercentageReport> => {
    const nowIso = new Date().toISOString();
    const targetInv = inverters.find(i => i.id === reportData.inverterId);
    const clampedSoc = Math.max(0, Math.min(100, Math.round(Number(reportData.socPct) * 10) / 10));

    const newReport: BatteryPercentageReport = {
      ...reportData,
      id: `batrep-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      inverterName: reportData.inverterName || targetInv?.name,
      companyId: reportData.companyId || targetInv?.companyId,
      companyName: reportData.companyName || targetInv?.companyName,
      departmentId: reportData.departmentId || targetInv?.departmentId,
      departmentName: reportData.departmentName || targetInv?.departmentName,
      socPct: clampedSoc,
      reportedByUserId: reportData.reportedByUserId || currentUser.id,
      reportedByName: reportData.reportedByName || currentUser.fullName,
      reportedByEmail: reportData.reportedByEmail || currentUser.email,
      createdAt: nowIso,
    };

    const updatedReports = [newReport, ...batteryReports].sort(
      (a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime()
    );
    await persistBatteryReports(updatedReports);
    await syncInverterSnapshotFromReports(newReport.inverterId, updatedReports);

    try {
      const res = await supabase.from('battery_percentage_reports').insert([
        {
          id: newReport.id,
          inverter_id: newReport.inverterId,
          inverter_name: newReport.inverterName || null,
          company_id: newReport.companyId || null,
          company_name: newReport.companyName || null,
          department_id: newReport.departmentId || null,
          department_name: newReport.departmentName || null,
          report_date: newReport.reportDate,
          reported_at: newReport.reportedAt,
          soc_pct: newReport.socPct,
          cycles_count: newReport.cyclesCount !== undefined ? Number(newReport.cyclesCount) : null,
          voltage_v: newReport.voltageV !== undefined ? Number(newReport.voltageV) : null,
          charge_mode: newReport.chargeMode,
          load_pct: newReport.loadPct !== undefined ? Number(newReport.loadPct) : null,
          power_watts: newReport.powerWatts !== undefined ? Number(newReport.powerWatts) : null,
          temperature_c: newReport.temperatureC !== undefined ? Number(newReport.temperatureC) : null,
          module_readings: newReport.moduleReadings || [],
          evidence_image_url: newReport.evidenceImageUrl || null,
          reported_by_user_id: newReport.reportedByUserId || null,
          reported_by_name: newReport.reportedByName || null,
          reported_by_email: newReport.reportedByEmail || null,
          notes: newReport.notes || null,
        },
      ]);
      handleDbMutationResult(res, 'addBatteryReport');
    } catch (err) {
      console.warn('Error inserting battery_percentage_report in database:', err);
    }

    return newReport;
  };

  const updateBatteryReport = async (id: string, updates: Partial<BatteryPercentageReport>) => {
    const existing = batteryReports.find(r => r.id === id);
    const updatedReports = batteryReports
      .map(r => (r.id === id ? { ...r, ...updates } : r))
      .sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime());
    await persistBatteryReports(updatedReports);

    const targetInverterId = updates.inverterId || existing?.inverterId;
    if (targetInverterId) {
      await syncInverterSnapshotFromReports(targetInverterId, updatedReports);
    }

    try {
      const dbUpdates: any = {};
      if (updates.inverterId !== undefined) dbUpdates.inverter_id = updates.inverterId;
      if (updates.inverterName !== undefined) dbUpdates.inverter_name = updates.inverterName || null;
      if (updates.reportDate !== undefined) dbUpdates.report_date = updates.reportDate;
      if (updates.reportedAt !== undefined) dbUpdates.reported_at = updates.reportedAt;
      if (updates.socPct !== undefined) dbUpdates.soc_pct = Number(updates.socPct);
      if (updates.cyclesCount !== undefined) dbUpdates.cycles_count = updates.cyclesCount ?? null;
      if (updates.voltageV !== undefined) dbUpdates.voltage_v = updates.voltageV ?? null;
      if (updates.chargeMode !== undefined) dbUpdates.charge_mode = updates.chargeMode;
      if (updates.loadPct !== undefined) dbUpdates.load_pct = updates.loadPct ?? null;
      if (updates.powerWatts !== undefined) dbUpdates.power_watts = updates.powerWatts ?? null;
      if (updates.temperatureC !== undefined) dbUpdates.temperature_c = updates.temperatureC ?? null;
      if (updates.moduleReadings !== undefined) dbUpdates.module_readings = updates.moduleReadings || [];
      if (updates.evidenceImageUrl !== undefined) dbUpdates.evidence_image_url = updates.evidenceImageUrl || null;
      if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('battery_percentage_reports').update(dbUpdates).eq('id', id);
        handleDbMutationResult(res, 'updateBatteryReport');
      }
    } catch (err) {
      console.warn('Error updating battery_percentage_report in database:', err);
    }
  };

  const deleteBatteryReport = async (id: string) => {
    const existing = batteryReports.find(r => r.id === id);
    const updatedReports = batteryReports.filter(r => r.id !== id);
    await persistBatteryReports(updatedReports);

    if (existing?.inverterId) {
      await syncInverterSnapshotFromReports(existing.inverterId, updatedReports);
    }

    try {
      const res = await supabase.from('battery_percentage_reports').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteBatteryReport');
    } catch (err) {
      console.warn('Error deleting battery_percentage_report in database:', err);
    }
  };

  // =========================================================================
  // 9. ASISTENCIA Y RECEPCIÓN (INVITADOS, PRENSA RADIO AMÉRICA Y VISITANTES)
  // =========================================================================
  const persistRadioPrograms = async (newList: RadioProgram[]) => {
    setRadioPrograms(newList);
    try {
      await AsyncStorage.setItem('@edv_radio_programs', JSON.stringify(newList));
    } catch {}
  };

  const persistReceptionEntries = async (newList: ReceptionEntry[]) => {
    setReceptionEntries(newList);
    try {
      await AsyncStorage.setItem('@edv_reception_entries', JSON.stringify(newList));
    } catch {}
  };

  const saveRadioProgram = async (program: RadioProgram) => {
    const cleanName = (program.name || '').trim();
    if (!cleanName) return;
    const computedSchedule =
      program.scheduleLabel?.trim() ||
      (program.startTime && program.endTime
        ? `${program.startTime.trim()} - ${program.endTime.trim()}`
        : program.startTime?.trim() || undefined);

    const normalized: RadioProgram = {
      ...program,
      id: program.id || `prog-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      companyId: program.companyId?.trim() || undefined,
      companyName: program.companyName?.trim() || undefined,
      departmentId: program.departmentId?.trim() || undefined,
      departmentName: program.departmentName?.trim() || undefined,
      name: cleanName,
      startTime: program.startTime?.trim() || undefined,
      endTime: program.endTime?.trim() || undefined,
      daysLabel: program.daysLabel?.trim() || undefined,
      scheduleLabel: computedSchedule,
      hostName: program.hostName?.trim() || undefined,
      stationName: program.stationName?.trim() || program.companyName?.trim() || undefined,
      isActive: program.isActive !== false,
      createdAt: program.createdAt || new Date().toISOString(),
    };

    const exists = radioPrograms.some(p => p.id === normalized.id);
    const updated = exists
      ? radioPrograms.map(p => (p.id === normalized.id ? normalized : p))
      : [...radioPrograms, normalized];
    await persistRadioPrograms(updated);

    try {
      const res = await supabase.from('radio_programs').upsert([
        {
          id: normalized.id,
          company_id: normalized.companyId || null,
          company_name: normalized.companyName || null,
          department_id: normalized.departmentId || null,
          department_name: normalized.departmentName || null,
          name: normalized.name,
          start_time: normalized.startTime || null,
          end_time: normalized.endTime || null,
          days_label: normalized.daysLabel || null,
          schedule_label: normalized.scheduleLabel || null,
          host_name: normalized.hostName || null,
          station_name: normalized.stationName || null,
          is_active: normalized.isActive,
          created_at: normalized.createdAt,
        },
      ]);
      handleDbMutationResult(res, 'saveRadioProgram');
    } catch (err) {
      console.warn('Error saving radio_program in database:', err);
    }
  };

  const deleteRadioProgram = async (id: string) => {
    const updated = radioPrograms.filter(p => p.id !== id);
    await persistRadioPrograms(updated);
    try {
      const res = await supabase.from('radio_programs').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteRadioProgram');
    } catch (err) {
      console.warn('Error deleting radio_program in database:', err);
    }
  };

  const addReceptionEntry = async (
    entryData: Omit<ReceptionEntry, 'id' | 'createdAt'>
  ): Promise<ReceptionEntry> => {
    const nowIso = new Date().toISOString();
    const cleanedGuests = Array.isArray(entryData.programGuests)
      ? entryData.programGuests
          .filter(g => g && g.fullName && g.fullName.trim().length > 0)
          .map(g => ({
            ...g,
            fullName: g.fullName.trim(),
            dni: g.dni?.trim() || undefined,
            phone: g.phone?.trim() || undefined,
            roleOrTopic: g.roleOrTopic?.trim() || undefined,
          }))
      : [];

    const headcount =
      entryData.visitCategory === 'invitado_programa'
        ? Math.max(1, cleanedGuests.length, Number(entryData.guestCount) || 1)
        : Math.max(1, Number(entryData.guestCount) || 1);

    const status: AttendanceStatus = entryData.attendanceStatus || (entryData.attended ? 'atendido' : 'en_espera');
    const isAttended = status === 'atendido';
    const entryAtIso = entryData.entryAt || nowIso;

    const newEntry: ReceptionEntry = {
      ...entryData,
      id: `rec-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      visitorFullName:
        entryData.visitorFullName.trim() || cleanedGuests[0]?.fullName || 'Visitante Externo',
      visitorDni: entryData.visitorDni?.trim() || undefined,
      visitorPhone: entryData.visitorPhone?.trim() || undefined,
      guestCount: headcount,
      programGuests: cleanedGuests.length > 0 ? cleanedGuests : undefined,
      entryDate: entryData.entryDate || getLocalDateKey(entryAtIso),
      entryAt: entryAtIso,
      attendanceStatus: status,
      attended: isAttended,
      attendedAt: isAttended ? entryData.attendedAt || nowIso : undefined,
      attendedBy: isAttended ? entryData.attendedBy || currentUser.fullName : undefined,
      recordedByUserId: entryData.recordedByUserId || currentUser.id,
      recordedByName: entryData.recordedByName || currentUser.fullName,
      recordedByEmail: entryData.recordedByEmail || currentUser.email,
      createdAt: nowIso,
    };

    const updated = [newEntry, ...receptionEntries].sort(
      (a, b) => new Date(b.entryAt).getTime() - new Date(a.entryAt).getTime()
    );
    await persistReceptionEntries(updated);

    try {
      const res = await supabase.from('reception_entries').insert([
        {
          id: newEntry.id,
          visit_category: newEntry.visitCategory,
          visitor_full_name: newEntry.visitorFullName,
          visitor_dni: newEntry.visitorDni || null,
          visitor_phone: newEntry.visitorPhone || null,
          program_id: newEntry.programId || null,
          program_name: newEntry.programName || null,
          guest_count: newEntry.guestCount,
          program_guests: newEntry.programGuests || [],
          visit_reason_detail: newEntry.visitReasonDetail || null,
          target_department_id: newEntry.targetDepartmentId || null,
          target_department_name: newEntry.targetDepartmentName || null,
          host_person: newEntry.hostPerson || null,
          entry_date: newEntry.entryDate,
          entry_at: newEntry.entryAt,
          exit_at: newEntry.exitAt || null,
          attendance_status: newEntry.attendanceStatus,
          attended: newEntry.attended,
          attended_at: newEntry.attendedAt || null,
          attended_by: newEntry.attendedBy || null,
          evidence_image_url: newEntry.evidenceImageUrl || null,
          recorded_by_user_id: newEntry.recordedByUserId || null,
          recorded_by_name: newEntry.recordedByName || null,
          recorded_by_email: newEntry.recordedByEmail || null,
          notes: newEntry.notes || null,
          created_at: newEntry.createdAt,
        },
      ]);
      handleDbMutationResult(res, 'addReceptionEntry');
    } catch (err) {
      console.warn('Error inserting reception_entry in database:', err);
    }

    return newEntry;
  };

  const updateReceptionEntry = async (id: string, updates: Partial<ReceptionEntry>) => {
    const existing = receptionEntries.find(r => r.id === id);
    if (!existing) return;

    const nextStatus: AttendanceStatus =
      updates.attendanceStatus !== undefined
        ? updates.attendanceStatus
        : updates.attended !== undefined
          ? updates.attended
            ? 'atendido'
            : 'en_espera'
          : existing.attendanceStatus;
    const nextAttended = nextStatus === 'atendido';
    const nextAttendedAt =
      nextAttended && !existing.attended
        ? updates.attendedAt || new Date().toISOString()
        : nextAttended
          ? updates.attendedAt || existing.attendedAt
          : undefined;
    const nextAttendedBy = nextAttended
      ? updates.attendedBy || existing.attendedBy || currentUser.fullName
      : undefined;

    const merged: ReceptionEntry = {
      ...existing,
      ...updates,
      attendanceStatus: nextStatus,
      attended: nextAttended,
      attendedAt: nextAttendedAt,
      attendedBy: nextAttendedBy,
    };

    const updatedList = receptionEntries
      .map(r => (r.id === id ? merged : r))
      .sort((a, b) => new Date(b.entryAt).getTime() - new Date(a.entryAt).getTime());
    await persistReceptionEntries(updatedList);

    try {
      const dbUpdates: any = {};
      if (updates.visitCategory !== undefined) dbUpdates.visit_category = updates.visitCategory;
      if (updates.visitorFullName !== undefined) dbUpdates.visitor_full_name = updates.visitorFullName;
      if (updates.visitorDni !== undefined) dbUpdates.visitor_dni = updates.visitorDni || null;
      if (updates.visitorPhone !== undefined) dbUpdates.visitor_phone = updates.visitorPhone || null;
      if (updates.programId !== undefined) dbUpdates.program_id = updates.programId || null;
      if (updates.programName !== undefined) dbUpdates.program_name = updates.programName || null;
      if (updates.guestCount !== undefined) dbUpdates.guest_count = Number(updates.guestCount) || 1;
      if (updates.programGuests !== undefined) dbUpdates.program_guests = updates.programGuests || [];
      if (updates.visitReasonDetail !== undefined) dbUpdates.visit_reason_detail = updates.visitReasonDetail || null;
      if (updates.targetDepartmentId !== undefined) dbUpdates.target_department_id = updates.targetDepartmentId || null;
      if (updates.targetDepartmentName !== undefined) dbUpdates.target_department_name = updates.targetDepartmentName || null;
      if (updates.hostPerson !== undefined) dbUpdates.host_person = updates.hostPerson || null;
      if (updates.entryDate !== undefined) dbUpdates.entry_date = updates.entryDate;
      if (updates.entryAt !== undefined) dbUpdates.entry_at = updates.entryAt;
      if (updates.exitAt !== undefined) dbUpdates.exit_at = updates.exitAt || null;
      if (updates.attendanceStatus !== undefined || updates.attended !== undefined) {
        dbUpdates.attendance_status = nextStatus;
        dbUpdates.attended = nextAttended;
        dbUpdates.attended_at = nextAttendedAt || null;
        dbUpdates.attended_by = nextAttendedBy || null;
      }
      if (updates.evidenceImageUrl !== undefined) dbUpdates.evidence_image_url = updates.evidenceImageUrl || null;
      if (updates.notes !== undefined) dbUpdates.notes = updates.notes || null;

      if (Object.keys(dbUpdates).length > 0) {
        const res = await supabase.from('reception_entries').update(dbUpdates).eq('id', id);
        handleDbMutationResult(res, 'updateReceptionEntry');
      }
    } catch (err) {
      console.warn('Error updating reception_entry in database:', err);
    }
  };

  const deleteReceptionEntry = async (id: string) => {
    const updatedList = receptionEntries.filter(r => r.id !== id);
    await persistReceptionEntries(updatedList);
    try {
      const res = await supabase.from('reception_entries').delete().eq('id', id);
      handleDbMutationResult(res, 'deleteReceptionEntry');
    } catch (err) {
      console.warn('Error deleting reception_entry in database:', err);
    }
  };

  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Supabase signOut error:', err);
    }
    try {
      await AsyncStorage.removeItem('@edv_auth_session');
    } catch {}
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key && (key.includes('sb-') || key.includes('supabase') || key.includes('@edv_auth'))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(k => window.localStorage.removeItem(k));
      } catch {}
    }
    setSessionUser(null);
  };

  return (
    <GeneratorContext.Provider
      value={{
        generators,
        activeGenerator,
        myMoto: activeGenerator,
        motos: generators,
        isLoaded,
        isAddingMoto,
        setIsAddingMoto,

        horometerLogs,
        outages,
        services,
        records: services,
        activeOutage,

        appUsers,
        currentUser,
        userGenerators,
        isSuperUser,
        isReceptionUser,
        isAuthenticated: Boolean(sessionUser),
        hasSyncedOnce,
        syncNow: syncFromSupabase,

        selectGenerator,
        selectMoto: selectGenerator,
        saveGenerator,
        saveMoto: saveGenerator,
        updateGenerator,
        updateMoto: updateGenerator,
        deleteGenerator,
        deleteMoto: deleteGenerator,

        updateHorometer,
        startOutage,
        endOutage,
        addOutage,
        updateOutage,
        deleteOutage,

        addService,
        addRecord: addService,
        deleteService,
        deleteRecord: deleteService,

        companies,
        departments,
        saveCompany,
        deleteCompany,
        saveDepartment,
        deleteDepartment,

        createAppUser,
        updateAppUser,
        deleteAppUser,
        unassignGeneratorFromUser,
        logout,
        loginDirectly,

        // Flota de Vehículos (Garage Corporativo EDV)
        vehicles,
        userVehicles,
        hasAssignedVehicles,
        activeVehicle,
        selectVehicle,
        vehicleServices,
        vehicleOdometerLogs,
        vehicleDocuments,
        saveVehicle,
        updateVehicle,
        deleteVehicle,
        addVehicleService,
        deleteVehicleService,
        addVehicleOdometer,
        saveVehicleDocument,
        updateVehicleDocument,
        deleteVehicleDocument,

        // Inversores Must & Baterías LP1600 LiFePO4 (Panel Web)
        inverters,
        batteryReports,
        saveInverter,
        updateInverter,
        deleteInverter,
        addBatteryReport,
        updateBatteryReport,
        deleteBatteryReport,

        // Asistencia y Recepción (Panel Web Recepción / Superadmin)
        radioPrograms,
        receptionEntries,
        saveRadioProgram,
        deleteRadioProgram,
        addReceptionEntry,
        updateReceptionEntry,
        deleteReceptionEntry,
      }}
    >
      {children}
    </GeneratorContext.Provider>
  );
};

export const useMyMoto = () => {
  const context = useContext(GeneratorContext);
  if (!context) {
    throw new Error('useMyMoto / useGenerator must be used within a MotoProvider');
  }
  return context;
};

export const useGenerator = useMyMoto;
// Sincronización limpia de contexto EDV Monitor

