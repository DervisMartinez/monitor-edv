import React, { useMemo, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { formatProgramScheduleLabel } from '../../../constants/reception';
import {
  Company,
  Department,
  Generator,
  isRadioCompany,
} from '../../../domain/entities/Generator';
import { InverterSystem } from '../../../domain/entities/InverterBattery';
import { RadioProgram } from '../../../domain/entities/Reception';
import { Vehicle } from '../../../domain/entities/Vehicle';
import { resolveMediaUri } from '../../../services/localMediaService';
import { getResponsiveColumns, getWebGridStyle, tableColStyle } from '../../utils/webLayout';
import { ResponsiveTableScroll } from './ResponsiveTableScroll';
import { SafeMediaImage } from './SafeMediaImage';

interface CompanySubDashboardProps {
  company: Company;
  departments: Department[];
  radioPrograms: RadioProgram[];
  generators: Generator[];
  vehicles: Vehicle[];
  inverters: InverterSystem[];
  onBack: () => void;
  onEditCompany: (company: Company) => void;
  onSaveCompany: (company: Company) => Promise<void>;
  onAddDepartment: (companyId: string) => void;
  onEditDepartment: (dept: Department) => void;
  onDeleteDepartment: (dept: Department) => void;
  onSaveProgram: (program: RadioProgram) => Promise<void>;
  onDeleteProgram: (id: string) => Promise<void>;
  isDark: boolean;
  colors: {
    primary: string;
    onSurface: string;
    onSurfaceVariant: string;
    surface: string;
  };
  onNotify: (title: string, msg: string) => void;
}

const F = {
  regular: 'Montserrat_400Regular',
  medium: 'Montserrat_500Medium',
  semibold: 'Montserrat_600SemiBold',
  bold: 'Montserrat_700Bold',
  extrabold: 'Montserrat_800ExtraBold',
};

const DAYS_PRESETS = ['Lun a Vie', 'Lun a Dom', 'Sábados', 'Domingos'];

export const CompanySubDashboard: React.FC<CompanySubDashboardProps> = ({
  company,
  departments,
  radioPrograms,
  generators,
  vehicles,
  inverters,
  onBack,
  onEditCompany,
  onSaveCompany,
  onAddDepartment,
  onEditDepartment,
  onDeleteDepartment,
  onSaveProgram,
  onDeleteProgram,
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

  const isRadio = isRadioCompany(company);

  const compDepts = useMemo(
    () => departments.filter((d) => d.companyId === company.id),
    [departments, company.id]
  );

  const compGens = useMemo(
    () => generators.filter((g) => g.companyId === company.id),
    [generators, company.id]
  );

  const compVehs = useMemo(
    () => vehicles.filter((v) => v.companyId === company.id),
    [vehicles, company.id]
  );

  const compInvs = useMemo(
    () => inverters.filter((i) => i.companyId === company.id),
    [inverters, company.id]
  );

  const compPrograms = useMemo(() => {
    const compNameLower = (company.name || '').trim().toLowerCase();
    return radioPrograms
      .filter((p) => {
        if (p.companyId) return p.companyId === company.id;
        if (p.companyName) return p.companyName.trim().toLowerCase() === compNameLower;
        return isRadio;
      })
      .sort((a, b) => (a.startTime || a.scheduleLabel || '').localeCompare(b.startTime || b.scheduleLabel || ''));
  }, [radioPrograms, company.id, company.name, isRadio]);

  const [deptFilterId, setDeptFilterId] = useState<string>('all');
  const [editingProgramId, setEditingProgramId] = useState<string | null>(null);
  const [progName, setProgName] = useState('');
  const [progDeptId, setProgDeptId] = useState<string>(compDepts[0]?.id || '');
  const [progStartTime, setProgStartTime] = useState('07:00');
  const [progEndTime, setProgEndTime] = useState('09:00');
  const [progDays, setProgDays] = useState('Lun a Vie');
  const [progHost, setProgHost] = useState('');
  const [progActive, setProgActive] = useState(true);
  const [isSavingProg, setIsSavingProg] = useState(false);

  const visiblePrograms = useMemo(() => {
    if (deptFilterId === 'all') return compPrograms;
    return compPrograms.filter((p) => p.departmentId === deptFilterId);
  }, [compPrograms, deptFilterId]);

  const activeProgramsCount = useMemo(
    () => compPrograms.filter((p) => p.isActive !== false).length,
    [compPrograms]
  );

  const kpiCols = getResponsiveColumns(windowWidth, {
    mobile: 1,
    tablet: 2,
    desktop: 4,
    tabletBreakpoint: 680,
    desktopBreakpoint: 1180,
  });

  const fieldCols = getResponsiveColumns(windowWidth, {
    mobile: 1,
    tablet: 2,
    desktop: 3,
    tabletBreakpoint: 720,
    desktopBreakpoint: 1200,
  });

  const deptCols = getResponsiveColumns(windowWidth, {
    mobile: 1,
    tablet: 2,
    desktop: 3,
    desktopBreakpoint: 1240,
    itemCount: Math.max(1, compDepts.length),
  });

  const resetProgramForm = () => {
    setEditingProgramId(null);
    setProgName('');
    setProgDeptId(compDepts[0]?.id || '');
    setProgStartTime('07:00');
    setProgEndTime('09:00');
    setProgDays('Lun a Vie');
    setProgHost('');
    setProgActive(true);
  };

  const handleToggleCompanyRadioType = async () => {
    const nextType = isRadio ? 'general' : 'radio';
    await onSaveCompany({
      ...company,
      companyType: nextType,
    });
    onNotify(
      'Clasificación Actualizada',
      nextType === 'radio'
        ? `"${company.name}" catalogada como Emisora de Radio. Parrilla habilitada.`
        : `"${company.name}" cambiada a Empresa General.`
    );
  };

  const handleSaveProgramSubmit = async () => {
    const cleanName = progName.trim();
    if (cleanName.length < 2) {
      onNotify('Nombre Requerido', 'Ingresa el nombre del programa radial.');
      return;
    }
    const cleanStart = progStartTime.trim();
    const cleanEnd = progEndTime.trim();
    if (!cleanStart || !cleanEnd) {
      onNotify('Horario Requerido', 'Especifica la hora de inicio y fin del programa.');
      return;
    }

    const effectiveDeptId = progDeptId || compDepts[0]?.id || '';
    const deptObj = compDepts.find((d) => d.id === effectiveDeptId);
    const scheduleStr = progDays.trim()
      ? `${progDays.trim()} · ${cleanStart} - ${cleanEnd}`
      : `${cleanStart} - ${cleanEnd}`;

    setIsSavingProg(true);
    try {
      await onSaveProgram({
        id:
          editingProgramId ||
          `prog-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        companyId: company.id,
        companyName: company.name,
        departmentId: deptObj?.id || undefined,
        departmentName: deptObj?.name || 'Programación General',
        name: cleanName,
        startTime: cleanStart,
        endTime: cleanEnd,
        daysLabel: progDays.trim() || undefined,
        scheduleLabel: scheduleStr,
        hostName: progHost.trim() || undefined,
        stationName: company.name,
        isActive: progActive,
      });

      onNotify(
        editingProgramId ? 'Programa Actualizado' : 'Programa Anexado a Parrilla',
        `"${cleanName}" (${cleanStart} - ${cleanEnd}) ya está visible en Recepción.`
      );
      resetProgramForm();
    } finally {
      setIsSavingProg(false);
    }
  };

  const handleConfirmDeleteProgram = (prog: RadioProgram) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (!window.confirm(`¿Eliminar el programa "${prog.name}" de la parrilla?`)) return;
    }
    onDeleteProgram(prog.id).catch(() => {});
  };

  return (
    <View style={{ gap: 18, width: '100%' }}>
      {/* BARRA SUPERIOR DE NAVEGACIÓN */}
      <View
        style={{
          flexDirection: windowWidth < 960 ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: windowWidth < 960 ? 'flex-start' : 'center',
          gap: 12,
        }}
      >
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: cardBg, borderColor: borderCol }]}
          onPress={onBack}
          activeOpacity={0.8}
        >
          <MaterialIcons name="arrow-back" size={18} color={colors.primary} />
          <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }}>
            Volver a Empresas & Dptos
          </Text>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <TouchableOpacity
            style={[
              styles.actionBtn,
              {
                backgroundColor: isRadio ? 'rgba(13,148,136,0.14)' : inputBg,
                borderColor: isRadio ? '#0D9488' : borderCol,
                borderWidth: 1,
              },
            ]}
            onPress={handleToggleCompanyRadioType}
          >
            <MaterialIcons
              name={isRadio ? 'radio' : 'business'}
              size={16}
              color={isRadio ? '#0D9488' : textSecondary}
            />
            <Text
              style={{
                fontFamily: F.bold,
                fontSize: 12,
                color: isRadio ? '#0D9488' : textPrimary,
              }}
            >
              {isRadio ? 'Catalogada: Emisora de Radio' : 'Marcar como Emisora de Radio'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: inputBg, borderColor: borderCol, borderWidth: 1 }]}
            onPress={() => onEditCompany(company)}
          >
            <MaterialIcons name="edit" size={15} color={textPrimary} />
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
              Editar Empresa
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.primary }]}
            onPress={() => onAddDepartment(company.id)}
          >
            <MaterialIcons name="add" size={16} color={primaryTextOnBtn} />
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: primaryTextOnBtn }}>
              Nuevo Departamento
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* HERO DE EMPRESA */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: cardBg, borderColor: isRadio ? 'rgba(13,148,136,0.35)' : borderCol },
        ]}
      >
        <View
          style={{
            flexDirection: isMobile ? 'column' : 'row',
            alignItems: isMobile ? 'flex-start' : 'center',
            gap: 16,
          }}
        >
          <View
            style={[
              styles.logoBox,
              { backgroundColor: isDark ? '#18181D' : '#F8FAFC', borderColor: borderCol },
            ]}
          >
            {company.imageUrl ? (
              <SafeMediaImage
                uri={resolveMediaUri(company.imageUrl)}
                style={{ width: '100%', height: '100%' }}
                resizeMode="contain"
                fallback={<MaterialIcons name={isRadio ? 'radio' : 'business'} size={34} color={colors.primary} />}
              />
            ) : (
              <MaterialIcons name={isRadio ? 'radio' : 'business'} size={34} color={colors.primary} />
            )}
          </View>

          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontFamily: F.extrabold, fontSize: isMobile ? 20 : 24, color: textPrimary }}>
                {company.name}
              </Text>
              <View
                style={[
                  styles.typeTag,
                  {
                    backgroundColor: isRadio
                      ? 'rgba(13, 148, 136, 0.14)'
                      : 'rgba(37, 99, 235, 0.12)',
                  },
                ]}
              >
                <MaterialIcons
                  name={isRadio ? 'radio' : 'apartment'}
                  size={13}
                  color={isRadio ? '#0D9488' : colors.primary}
                />
                <Text
                  style={{
                    fontFamily: F.bold,
                    fontSize: 10.5,
                    color: isRadio ? '#0D9488' : colors.primary,
                  }}
                >
                  {isRadio ? 'EMISORA DE RADIO · PARRILLA ACTIVA' : 'EMPRESA / SEDE CORPORATIVA'}
                </Text>
              </View>
            </View>

            <Text style={{ fontFamily: F.medium, fontSize: 13, color: textSecondary }}>
              {company.description || 'Sub-panel corporativo de departamentos, activos operativos y operación.'}
            </Text>
          </View>
        </View>
      </View>

      {/* KPIS DE EMPRESA */}
      <View style={getWebGridStyle(kpiCols, 12)}>
        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
          <View style={styles.kpiHead}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>DEPARTAMENTOS</Text>
            <MaterialIcons name="domain" size={18} color="#00ae78" />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>{compDepts.length}</Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>Áreas adscritas a la empresa</Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
          <View style={styles.kpiHead}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>PLANTAS ELÉCTRICAS</Text>
            <MaterialCommunityIcons name="engine" size={18} color={colors.primary} />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>{compGens.length}</Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>
            {compGens.reduce((s, g) => s + (g.capacityKva || 0), 0)} kVA totales
          </Text>
        </View>

        <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
          <View style={styles.kpiHead}>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>FLOTA VEHICULAR</Text>
            <MaterialIcons name="directions-car" size={18} color="#8B5CF6" />
          </View>
          <Text style={[styles.kpiValue, { color: textPrimary }]}>{compVehs.length}</Text>
          <Text style={[styles.kpiSub, { color: textSecondary }]}>Motos y vehículos asignados</Text>
        </View>

        {isRadio ? (
          <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: '#0D9488', width: '100%' }]}>
            <View style={styles.kpiHead}>
              <Text style={[styles.kpiLabel, { color: '#0D9488' }]}>PARRILLA DE RADIO</Text>
              <MaterialIcons name="radio" size={18} color="#0D9488" />
            </View>
            <Text style={[styles.kpiValue, { color: textPrimary }]}>{compPrograms.length}</Text>
            <Text style={[styles.kpiSub, { color: textSecondary }]}>
              {activeProgramsCount} programas visibles en Recepción
            </Text>
          </View>
        ) : (
          <View style={[styles.kpiCard, { backgroundColor: cardBg, borderColor: borderCol, width: '100%' }]}>
            <View style={styles.kpiHead}>
              <Text style={[styles.kpiLabel, { color: textSecondary }]}>INVERSORES MUST</Text>
              <MaterialIcons name="battery-charging-full" size={18} color="#0EA5E9" />
            </View>
            <Text style={[styles.kpiValue, { color: textPrimary }]}>{compInvs.length}</Text>
            <Text style={[styles.kpiSub, { color: textSecondary }]}>Bancos de respaldo energético</Text>
          </View>
        )}
      </View>

      {/* ============================================================ */}
      {/* MÓDULO DE PARRILLA DE PROGRAMACIÓN RADIAL (SOLO SI ES RADIO) */}
      {/* ============================================================ */}
      {isRadio && (
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
          <View
            style={{
              flexDirection: isMobile ? 'column' : 'row',
              justifyContent: 'space-between',
              alignItems: isMobile ? 'flex-start' : 'center',
              gap: 10,
              marginBottom: 12,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialIcons name="queue-music" size={20} color="#0D9488" />
                <Text style={{ fontFamily: F.extrabold, fontSize: 16, color: textPrimary }}>
                  Parrilla de Programación — {company.name}
                </Text>
              </View>
              <Text style={{ fontFamily: F.medium, fontSize: 12, color: textSecondary, marginTop: 2 }}>
                Anexa los programas oficiales y su horario dentro del departamento correspondiente. Se reflejan en tiempo real en Recepción.
              </Text>
            </View>
          </View>

          {compDepts.length === 0 && (
            <View style={styles.infoBanner}>
              <MaterialIcons name="info-outline" size={16} color="#F59E0B" />
              <Text style={{ fontFamily: F.medium, fontSize: 12, color: textPrimary, flex: 1 }}>
                Esta emisora aún no tiene departamentos propios (ej. Prensa o Cabina). Crea uno con el botón Nuevo Departamento para vincular cada programa al departamento correspondiente.
              </Text>
            </View>
          )}

          {/* Formulario de Alta / Edición de Programa en Parrilla */}
          <View style={[styles.subFormBox, { backgroundColor: inputBg, borderColor: borderCol }]}>
            <Text style={{ fontFamily: F.bold, fontSize: 13, color: textPrimary, marginBottom: 10 }}>
              {editingProgramId ? 'Editar Programa en Parrilla' : 'Anexar Programa a la Parrilla'}
            </Text>

            {compDepts.length > 0 && (
              <View style={{ marginBottom: 12 }}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>
                  Departamento Correspondiente *
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {compDepts.map((dept) => {
                    const selected = (progDeptId || compDepts[0]?.id) === dept.id;
                    return (
                      <TouchableOpacity
                        key={dept.id}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: selected ? colors.primary : cardBg,
                            borderColor: selected ? colors.primary : borderCol,
                          },
                        ]}
                        onPress={() => setProgDeptId(dept.id)}
                      >
                        <Text
                          style={{
                            fontFamily: selected ? F.bold : F.semibold,
                            fontSize: 12,
                            color: selected ? primaryTextOnBtn : textPrimary,
                          }}
                        >
                          {dept.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={getWebGridStyle(fieldCols, 12)}>
              <View style={{ width: '100%', minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>Nombre del Programa *</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                  value={progName}
                  onChangeText={setProgName}
                  placeholder="Ej: Noticiero Central"
                  placeholderTextColor={textSecondary}
                />
              </View>

              <View style={{ width: '100%', minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>Hora Inicio (HH:mm) *</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol, fontVariant: ['tabular-nums'] }]}
                  value={progStartTime}
                  onChangeText={setProgStartTime}
                  placeholder="07:00"
                  placeholderTextColor={textSecondary}
                />
              </View>

              <View style={{ width: '100%', minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>Hora Fin (HH:mm) *</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol, fontVariant: ['tabular-nums'] }]}
                  value={progEndTime}
                  onChangeText={setProgEndTime}
                  placeholder="09:00"
                  placeholderTextColor={textSecondary}
                />
              </View>

              <View style={{ width: '100%', minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>Días de Transmisión</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                  value={progDays}
                  onChangeText={setProgDays}
                  placeholder="Lun a Vie"
                  placeholderTextColor={textSecondary}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                  {DAYS_PRESETS.map((preset) => (
                    <TouchableOpacity
                      key={preset}
                      style={[
                        styles.miniPresetChip,
                        {
                          backgroundColor: progDays === preset ? 'rgba(13,148,136,0.16)' : cardBg,
                          borderColor: progDays === preset ? '#0D9488' : borderCol,
                        },
                      ]}
                      onPress={() => setProgDays(preset)}
                    >
                      <Text
                        style={{
                          fontFamily: progDays === preset ? F.bold : F.medium,
                          fontSize: 10,
                          color: progDays === preset ? '#0D9488' : textSecondary,
                        }}
                      >
                        {preset}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={{ width: '100%', minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: textSecondary }]}>Conductor / Moderador</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: cardBg, color: textPrimary, borderColor: borderCol }]}
                  value={progHost}
                  onChangeText={setProgHost}
                  placeholder="Ej: Redacción / Periodista"
                  placeholderTextColor={textSecondary}
                />
              </View>

              <View style={{ width: '100%', minWidth: 0, justifyContent: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
                  <Switch value={progActive} onValueChange={setProgActive} />
                  <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textPrimary }}>
                    Visible en Recepción
                  </Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              {editingProgramId && (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: cardBg, borderColor: borderCol, borderWidth: 1 }]}
                  onPress={resetProgramForm}
                >
                  <Text style={{ fontFamily: F.semibold, fontSize: 12, color: textPrimary }}>
                    Cancelar
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#0D9488' }]}
                onPress={handleSaveProgramSubmit}
                disabled={isSavingProg}
              >
                <MaterialIcons name="add-circle-outline" size={16} color="#FFFFFF" />
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: '#FFFFFF' }}>
                  {isSavingProg
                    ? 'Guardando...'
                    : editingProgramId
                      ? 'Actualizar en Parrilla'
                      : 'Agregar Programa a Parrilla'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Filtro por Departamento dentro de la Parrilla */}
          {compDepts.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14, marginBottom: 10 }}>
              <TouchableOpacity
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: deptFilterId === 'all' ? colors.primary : inputBg,
                    borderColor: deptFilterId === 'all' ? colors.primary : borderCol,
                  },
                ]}
                onPress={() => setDeptFilterId('all')}
              >
                <Text style={{ fontFamily: deptFilterId === 'all' ? F.bold : F.medium, fontSize: 11, color: deptFilterId === 'all' ? primaryTextOnBtn : textPrimary }}>
                  Todos los Dptos ({compPrograms.length})
                </Text>
              </TouchableOpacity>
              {compDepts.map((dept) => {
                const cnt = compPrograms.filter((p) => p.departmentId === dept.id).length;
                const active = deptFilterId === dept.id;
                return (
                  <TouchableOpacity
                    key={dept.id}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active ? colors.primary : inputBg,
                        borderColor: active ? colors.primary : borderCol,
                      },
                    ]}
                    onPress={() => setDeptFilterId(dept.id)}
                  >
                    <Text style={{ fontFamily: active ? F.bold : F.medium, fontSize: 11, color: active ? primaryTextOnBtn : textPrimary }}>
                      {dept.name} ({cnt})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Tabla de Parrilla de Programación */}
          <View style={[styles.tableBox, { borderColor: borderCol, marginTop: 8 }]}>
            <ResponsiveTableScroll>
              <View style={{ minWidth: 700, width: '100%' }}>
                <View style={[styles.thRow, { backgroundColor: inputBg, borderBottomColor: borderCol }]}>
                  <Text style={[styles.th, tableColStyle(1.4), { color: textSecondary }]}>HORARIO</Text>
                  <Text style={[styles.th, tableColStyle(2.0), { color: textSecondary }]}>PROGRAMA</Text>
                  <Text style={[styles.th, tableColStyle(1.5), { color: textSecondary }]}>DEPARTAMENTO</Text>
                  <Text style={[styles.th, tableColStyle(1.4), { color: textSecondary }]}>CONDUCTOR</Text>
                  <Text style={[styles.th, tableColStyle(0.9), { color: textSecondary }]}>ESTADO</Text>
                  <Text style={[styles.th, { width: 100, color: textSecondary, textAlign: 'right' }]}>ACCIONES</Text>
                </View>

                {visiblePrograms.length === 0 ? (
                  <View style={{ padding: 26, alignItems: 'center', gap: 6 }}>
                    <MaterialIcons name="radio" size={28} color={textSecondary} />
                    <Text style={{ fontFamily: F.bold, fontSize: 13.5, color: textPrimary }}>
                      Parrilla sin programas cargados
                    </Text>
                    <Text style={{ fontFamily: F.medium, fontSize: 12, color: textSecondary, textAlign: 'center' }}>
                      Agrega programas arriba para que aparezcan automáticamente en el selector de Recepción.
                    </Text>
                  </View>
                ) : (
                  visiblePrograms.map((prog) => (
                    <View key={prog.id} style={[styles.tr, { borderBottomColor: borderCol }]}>
                      <View style={tableColStyle(1.4)}>
                        <Text style={{ fontFamily: F.extrabold, fontSize: 12.5, color: colors.primary, fontVariant: ['tabular-nums'] }}>
                          {prog.startTime && prog.endTime
                            ? `${prog.startTime} - ${prog.endTime}`
                            : prog.scheduleLabel || '--:--'}
                        </Text>
                        <Text style={{ fontFamily: F.medium, fontSize: 10.5, color: textSecondary }}>
                          {prog.daysLabel || formatProgramScheduleLabel(prog)}
                        </Text>
                      </View>

                      <Text style={[tableColStyle(2.0), { fontFamily: F.bold, fontSize: 12.5, color: textPrimary }]}>
                        {prog.name}
                      </Text>

                      <Text style={[tableColStyle(1.5), { fontFamily: F.semibold, fontSize: 12, color: textPrimary }]}>
                        {prog.departmentName || 'General'}
                      </Text>

                      <Text style={[tableColStyle(1.4), { fontFamily: F.medium, fontSize: 12, color: textSecondary }]}>
                        {prog.hostName || 'Por definir'}
                      </Text>

                      <View style={tableColStyle(0.9)}>
                        <View
                          style={[
                            styles.statusPill,
                            {
                              backgroundColor: prog.isActive
                                ? 'rgba(16,185,129,0.14)'
                                : 'rgba(100,116,139,0.16)',
                              alignSelf: 'flex-start',
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontFamily: F.bold,
                              fontSize: 10,
                              color: prog.isActive ? '#10B981' : textSecondary,
                            }}
                          >
                            {prog.isActive ? 'ACTIVO' : 'PAUSADO'}
                          </Text>
                        </View>
                      </View>

                      <View style={{ width: 100, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>
                        <TouchableOpacity
                          style={[styles.iconBtn, { backgroundColor: inputBg }]}
                          onPress={() => {
                            setEditingProgramId(prog.id);
                            setProgName(prog.name);
                            setProgDeptId(prog.departmentId || compDepts[0]?.id || '');
                            setProgStartTime(prog.startTime || '07:00');
                            setProgEndTime(prog.endTime || '09:00');
                            setProgDays(prog.daysLabel || 'Lun a Vie');
                            setProgHost(prog.hostName || '');
                            setProgActive(prog.isActive !== false);
                          }}
                          accessibilityLabel="Editar programa"
                        >
                          <MaterialIcons name="edit" size={15} color={textPrimary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.iconBtn, { backgroundColor: 'rgba(239,68,68,0.12)' }]}
                          onPress={() => handleConfirmDeleteProgram(prog)}
                          accessibilityLabel="Eliminar programa"
                        >
                          <MaterialIcons name="delete-outline" size={15} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </ResponsiveTableScroll>
          </View>
        </View>
      )}

      {/* ============================================================ */}
      {/* SECCIÓN: DEPARTAMENTOS DE LA EMPRESA */}
      {/* ============================================================ */}
      <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <View>
            <Text style={{ fontFamily: F.extrabold, fontSize: 16, color: textPrimary }}>
              Departamentos de {company.name} ({compDepts.length})
            </Text>
            <Text style={{ fontFamily: F.medium, fontSize: 12, color: textSecondary, marginTop: 2 }}>
              Áreas operativas y administrativas vinculadas directamente a esta empresa.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: inputBg, borderColor: borderCol, borderWidth: 1 }]}
            onPress={() => onAddDepartment(company.id)}
          >
            <MaterialIcons name="add" size={15} color={colors.primary} />
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: colors.primary }}>
              Agregar Dpto aquí
            </Text>
          </TouchableOpacity>
        </View>

        {compDepts.length === 0 ? (
          <View style={{ padding: 24, alignItems: 'center', gap: 6 }}>
            <MaterialIcons name="domain-disabled" size={28} color={textSecondary} />
            <Text style={{ fontFamily: F.bold, fontSize: 13.5, color: textPrimary }}>
              Sin departamentos asignados
            </Text>
          </View>
        ) : (
          <View style={getWebGridStyle(deptCols, 12)}>
            {compDepts.map((dept) => {
              const deptGens = compGens.filter((g) => g.departmentId === dept.id);
              const deptProgs = compPrograms.filter((p) => p.departmentId === dept.id);
              return (
                <View
                  key={dept.id}
                  style={[styles.deptCard, { backgroundColor: inputBg, borderColor: borderCol, width: '100%' }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: F.bold, fontSize: 14.5, color: textPrimary }}>
                        {dept.name}
                      </Text>
                      <Text style={{ fontFamily: F.medium, fontSize: 11.5, color: textSecondary, marginTop: 3 }} numberOfLines={2}>
                        {dept.description || 'Área operativa.'}
                      </Text>
                    </View>
                    <MaterialIcons name="domain" size={20} color="#00ae78" />
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    <View style={[styles.microBadge, { backgroundColor: cardBg }]}>
                      <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: colors.primary }}>
                        {deptGens.length} Plantas
                      </Text>
                    </View>
                    {isRadio && (
                      <View style={[styles.microBadge, { backgroundColor: cardBg }]}>
                        <Text style={{ fontFamily: F.bold, fontSize: 10.5, color: '#0D9488' }}>
                          {deptProgs.length} Programas
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <TouchableOpacity
                      style={[styles.iconActionBarBtn, { backgroundColor: cardBg, borderColor: borderCol, flex: 1 }]}
                      onPress={() => onEditDepartment(dept)}
                    >
                      <MaterialIcons name="edit" size={14} color={colors.primary} />
                      <Text style={{ fontFamily: F.bold, fontSize: 11, color: colors.primary }}>Editar</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.iconActionBarBtn, { backgroundColor: 'rgba(239,68,68,0.1)', borderColor: 'transparent', width: 38 }]}
                      onPress={() => onDeleteDepartment(dept)}
                    >
                      <MaterialIcons name="delete-outline" size={15} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* ============================================================ */}
      {/* SECCIÓN: PLANTAS Y VEHÍCULOS ADSCRITOS */}
      {/* ============================================================ */}
      {(compGens.length > 0 || compVehs.length > 0) && (
        <View style={[styles.sectionCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
          <Text style={{ fontFamily: F.extrabold, fontSize: 15, color: textPrimary, marginBottom: 10 }}>
            Activos Operativos de {company.name}
          </Text>
          <View style={getWebGridStyle(deptCols, 12)}>
            {compGens.map((gen) => (
              <View
                key={gen.id}
                style={[styles.assetPillCard, { backgroundColor: inputBg, borderColor: borderCol, width: '100%' }]}
              >
                <MaterialCommunityIcons name="engine" size={18} color={colors.primary} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }} numberOfLines={1}>
                    {gen.name}
                  </Text>
                  <Text style={{ fontFamily: F.medium, fontSize: 11, color: textSecondary }}>
                    {gen.brand} {gen.model} · {gen.capacityKva} kVA · {gen.departmentName || 'Sin Dpto'}
                  </Text>
                </View>
              </View>
            ))}

            {compVehs.map((veh) => (
              <View
                key={veh.id}
                style={[styles.assetPillCard, { backgroundColor: inputBg, borderColor: borderCol, width: '100%' }]}
              >
                <MaterialIcons name={veh.vehicleType === 'car' ? 'directions-car' : 'two-wheeler'} size={18} color="#8B5CF6" />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 12.5, color: textPrimary }} numberOfLines={1}>
                    {veh.brand} {veh.model} {veh.plate ? `(${veh.plate})` : ''}
                  </Text>
                  <Text style={{ fontFamily: F.medium, fontSize: 11, color: textSecondary }}>
                    {veh.assignedUserName || 'Sin piloto asignado'} · {veh.currentOdometer.toLocaleString()} km
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
  },
  logoBox: {
    width: 78,
    height: 78,
    borderRadius: 14,
    borderWidth: 1,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  typeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  kpiCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  kpiHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiLabel: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  kpiValue: {
    fontFamily: F.extrabold,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: {
    fontFamily: F.medium,
    fontSize: 11,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  subFormBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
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
  chipBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  miniPresetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  tableBox: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  thRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  th: {
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: 10,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deptCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  microBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  iconActionBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  assetPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
});
